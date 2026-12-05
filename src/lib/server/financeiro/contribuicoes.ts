/**
 * Contribuição mensal (spec do painel, seção 3): a lista de contribuintes, o que cada
 * pessoa pagou por mês de referência e a situação de cada mês.
 *
 *   - A lista começa com quem é líder ou conselheiro (sem o Master); a liderança inclui
 *     e tira pessoas depois.
 *   - O mês conta pelo `reference_month` do lançamento, não pela data do pagamento.
 *   - O estorno (a saída na mesma categoria) desconta do mês: reabre o mês.
 */
import { and, eq, gt, gte, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	contributionRule,
	financeContributor,
	financeTransaction,
	person,
	personRole,
	role
} from '$server/db/schema';
import type { Actor } from '../policy/policy';
import { naoEhMaster } from '../lideranca/regras';
import { lerConfigContribuicao } from './config-contribuicao';
import { escopoFinanceiro, podeGerenciarFinanceiro, podeLancarNoFinanceiro } from './visibilidade';
import {
	minimoDaPessoa,
	regrasDoMes,
	resumoContribuinte,
	situacaoNoMes,
	type RegraMinimo
} from '$shared/financeiro/contribuicoes';
import { mesDe, mesesDoAno, mesesEntre, somarMeses } from '$shared/financeiro/meses';
import type {
	CelulaMes,
	ContribuicoesDoMes,
	LinhaContribuinte,
	Mes
} from '$shared/financeiro/tipos';

/** Papéis que entram na lista ao ligar a contribuição mensal. */
const PAPEIS_DA_LISTA = ['lider', 'conselheiro'];

/** Atribuições de papel que valem hoje (sem as vencidas), como o ator é montado. */
function papelVigente() {
	return or(isNull(personRole.expiresAt), gt(personRole.expiresAt, new Date()));
}

/** Líderes e conselheiros da equipe, sem o Master e sem quem foi removido. */
async function liderancaDaEquipe(
	banco: Database,
	teamId: string
): Promise<{ personId: string; nome: string }[]> {
	return banco
		.selectDistinct({ personId: person.id, nome: person.fullName })
		.from(personRole)
		.innerJoin(role, eq(role.id, personRole.roleId))
		.innerJoin(person, eq(person.id, personRole.personId))
		.where(
			and(
				eq(person.teamId, teamId),
				isNull(person.deletedAt),
				inArray(role.key, PAPEIS_DA_LISTA),
				papelVigente(),
				naoEhMaster(person.id)
			)
		);
}

/** Inclui líderes e conselheiros na lista; devolve quantos entraram. */
export async function semearContribuintes(
	banco: Database,
	teamId: string,
	categoriaId: string,
	inicio: Mes,
	porPersonId: string
): Promise<number> {
	const pessoas = await liderancaDaEquipe(banco, teamId);
	if (pessoas.length === 0) return 0;
	const incluidos = await banco
		.insert(financeContributor)
		.values(
			pessoas.map((p) => ({
				teamId,
				personId: p.personId,
				categoryId: categoriaId,
				startMonth: inicio,
				createdByPersonId: porPersonId
			}))
		)
		.onConflictDoNothing()
		.returning({ id: financeContributor.id });
	return incluidos.length;
}

/**
 * Quanto cada pessoa pagou em cada mês de referência, de `de` a `ate`: as linhas
 * confirmadas da categoria; entrada soma e saída (o estorno) subtrai.
 */
export async function pagoPorMes(
	banco: Database,
	teamId: string,
	categoriaId: string,
	personIds: string[],
	de: Mes,
	ate: Mes
): Promise<Map<string, Record<Mes, number>>> {
	const pago = new Map<string, Record<Mes, number>>();
	if (personIds.length === 0) return pago;
	const linhas = await banco
		.select({
			personId: financeTransaction.personId,
			referenceMonth: financeTransaction.referenceMonth,
			kind: financeTransaction.kind,
			amountCents: financeTransaction.amountCents
		})
		.from(financeTransaction)
		.where(
			and(
				eq(financeTransaction.teamId, teamId),
				eq(financeTransaction.categoryId, categoriaId),
				eq(financeTransaction.status, 'confirmada'),
				inArray(financeTransaction.personId, personIds),
				isNotNull(financeTransaction.referenceMonth),
				gte(financeTransaction.referenceMonth, de),
				lte(financeTransaction.referenceMonth, ate)
			)
		);
	for (const l of linhas) {
		if (!l.personId || !l.referenceMonth) continue;
		const porMes = pago.get(l.personId) ?? {};
		const valor = l.kind === 'saida' ? -l.amountCents : l.amountCents;
		porMes[l.referenceMonth] = (porMes[l.referenceMonth] ?? 0) + valor;
		pago.set(l.personId, porMes);
	}
	return pago;
}

const maiorMes = (a: Mes, b: Mes): Mes => (a > b ? a : b);

/**
 * A lista de contribuintes no mês pedido. Quem vê tudo recebe todas as linhas e a
 * sugestão "Fora da lista"; os demais, só a própria linha (ou nenhuma).
 */
export async function montarContribuicoes(
	banco: Database,
	actor: Actor,
	mes: Mes,
	agora = new Date()
): Promise<ContribuicoesDoMes> {
	const mesAtual = mesDe(agora);
	const veTudo = escopoFinanceiro(actor).veTudo;
	const base = {
		mes,
		mesAtual,
		podeGerenciar: podeGerenciarFinanceiro(actor),
		podeLancar: podeLancarNoFinanceiro(actor)
	};

	const config = await lerConfigContribuicao(banco, actor.teamId);
	if (!config) return { ...base, config: null, linhas: [], foraDaLista: [] };

	const ano = Number(mes.slice(0, 4));
	const mesesDoAnoPedido = mesesDoAno(ano);
	const primeiroDoAno = mesesDoAnoPedido[0]!;
	const ultimoDoAno = mesesDoAnoPedido[11]!;

	const todos = await banco
		.select({
			id: financeContributor.id,
			personId: financeContributor.personId,
			startMonth: financeContributor.startMonth,
			endMonth: financeContributor.endMonth,
			nome: person.fullName
		})
		.from(financeContributor)
		.innerJoin(person, eq(person.id, financeContributor.personId))
		.where(
			and(
				eq(financeContributor.teamId, actor.teamId),
				eq(financeContributor.categoryId, config.categoriaId),
				isNull(person.deletedAt)
			)
		);

	const daLista = todos
		.filter((k) => veTudo || k.personId === actor.personId)
		.map((k) => ({ ...k, inicio: maiorMes(config.inicio, k.startMonth) }))
		// Quem tem janela no ano do mês pedido (e não saiu antes de começar).
		.filter(
			(k) =>
				k.inicio <= ultimoDoAno &&
				(k.endMonth === null || (k.endMonth >= primeiroDoAno && k.endMonth >= k.inicio))
		);

	const personIds = daLista.map((k) => k.personId);
	const papeis = new Map<string, string[]>();
	if (personIds.length > 0) {
		const atribuicoes = await banco
			.select({ personId: personRole.personId, key: role.key })
			.from(personRole)
			.innerJoin(role, eq(role.id, personRole.roleId))
			.where(and(inArray(personRole.personId, personIds), papelVigente()));
		for (const a of atribuicoes) papeis.set(a.personId, [...(papeis.get(a.personId) ?? []), a.key]);
	}

	// As regras ativas e as trocadas, que continuam valendo nos meses delas.
	const regras: RegraMinimo[] = await banco
		.select({
			roleKey: contributionRule.roleKey,
			minAmountCents: contributionRule.minAmountCents,
			deMes: contributionRule.fromMonth,
			ateMes: contributionRule.untilMonth
		})
		.from(contributionRule)
		.where(
			and(
				eq(contributionRule.teamId, actor.teamId),
				eq(contributionRule.categoryId, config.categoriaId),
				or(eq(contributionRule.active, true), isNotNull(contributionRule.untilMonth)),
				eq(contributionRule.period, 'mensal')
			)
		);

	const de = daLista.reduce((menor, k) => (k.inicio < menor ? k.inicio : menor), primeiroDoAno);
	const pagos = await pagoPorMes(
		banco,
		actor.teamId,
		config.categoriaId,
		personIds,
		de,
		maiorMes(ultimoDoAno, mesAtual)
	);

	const ultimoAcabado = somarMeses(mesAtual, -1);
	const linhas: LinhaContribuinte[] = daLista.map((k) => {
		// Cada mês pelo mínimo que valia nele; o da linha é o de agora (o da folha).
		const papeisDaPessoa = papeis.get(k.personId) ?? [];
		const minimoNoMes = (m: Mes) => minimoDaPessoa(regrasDoMes(regras, m), papeisDaPessoa);
		const minimoCents = minimoNoMes(mesAtual);
		const pagoNoMes = pagos.get(k.personId) ?? {};
		const fim = k.endMonth;
		const ateOnde = fim !== null && fim < ultimoAcabado ? fim : ultimoAcabado;
		const meses: Record<Mes, CelulaMes> = {};
		for (const m of mesesDoAnoPedido) {
			const pagoCents = pagoNoMes[m] ?? 0;
			const fora = m < k.inicio || (fim !== null && m > fim);
			meses[m] = {
				pagoCents,
				situacao: fora ? 'fora' : situacaoNoMes(pagoCents, minimoNoMes(m))
			};
		}
		return {
			contribuinteId: k.id,
			personId: k.personId,
			nome: k.nome,
			inicio: k.inicio,
			fim,
			minimoCents,
			...resumoContribuinte({
				inicio: k.inicio,
				fim,
				minimoNoMes,
				pagoPorMes: pagoNoMes,
				mes,
				mesAtual
			}),
			mesesEmAberto: mesesEntre(k.inicio, ateOnde).filter(
				(m) => situacaoNoMes(pagoNoMes[m] ?? 0, minimoNoMes(m)) !== 'pago'
			),
			meses
		};
	});
	linhas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

	let foraDaLista: { personId: string; nome: string }[] = [];
	if (veTudo) {
		const naLista = new Set(todos.map((k) => k.personId));
		foraDaLista = (await liderancaDaEquipe(banco, actor.teamId))
			.filter((p) => !naLista.has(p.personId))
			.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
	}

	return { ...base, config, linhas, foraDaLista };
}
