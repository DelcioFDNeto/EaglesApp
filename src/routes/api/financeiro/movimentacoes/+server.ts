import { json } from '@sveltejs/kit';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { db } from '$server/db';
import {
	event as eventTable,
	financeAccount,
	financeCategory,
	financeTransaction,
	group as groupTable,
	person as personTable
} from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { calcularResumoFinanceiro } from '$server/financeiro/calculos';
import { naoEhMaster } from '$server/lideranca/regras';
import { lancamentoSchema, registrarLancamento } from '$server/financeiro/lancamento';
import {
	condicaoDeEscopo,
	escopoFinanceiro,
	permissoesFinanceiro,
	podeVerMovimentacao,
	semAcessoAoFinanceiro
} from '$server/financeiro/visibilidade';

const SOMENTE_DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDataInicio(valor: string | null): Date | null {
	if (!valor) return null;
	const alvo = SOMENTE_DATA_RE.test(valor) ? `${valor}T00:00:00.000-03:00` : valor;
	const ts = Date.parse(alvo);
	return Number.isNaN(ts) ? null : new Date(ts);
}

function parseDataFim(valor: string | null): Date | null {
	if (!valor) return null;
	const alvo = SOMENTE_DATA_RE.test(valor) ? `${valor}T23:59:59.999-03:00` : valor;
	const ts = Date.parse(alvo);
	return Number.isNaN(ts) ? null : new Date(ts);
}

/**
 * Lista movimentações financeiras e calcula o painel Arrecadado → Despesas → Saldo (RF-08.4 / RF-08.5).
 * Aplica rigorosamente a visibilidade por nível (RN-24), já na consulta (`visibilidade.ts`):
 *   - Líder (`finance.view_all`): tudo
 *   - Conselheiro (`finance.view_group`): grupos autorizados + próprias contribuições
 *   - Membro (`finance.view_own`): apenas próprias contribuições
 *   - Visitante: 403 (zero acesso financeiro)
 *
 * A lista traz até 200 linhas; o `resumo` soma tudo o que passa pelos filtros, no banco.
 */
export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const escopo = escopoFinanceiro(actor);
	if (semAcessoAoFinanceiro(escopo)) {
		return json({ erro: 'Sem permissão para acessar dados financeiros.' }, { status: 403 });
	}

	const escopoVisibilidade = can(actor, 'finance.view_all')
		? 'all'
		: escopo.veTudo || escopo.grupos.length > 0
			? 'group'
			: 'own';

	const condEscopo = condicaoDeEscopo(escopo, actor.personId);
	const filtros = [eq(financeTransaction.teamId, actor.teamId)];
	if (condEscopo) filtros.push(condEscopo);

	const dataDe = parseDataInicio(url.searchParams.get('de'));
	const dataAte = parseDataFim(url.searchParams.get('ate'));
	const categoriaId = url.searchParams.get('categoriaId');
	const responsavelId = url.searchParams.get('responsavelId');
	const eventoId = url.searchParams.get('eventoId');
	const grupoId = url.searchParams.get('grupoId');
	const tipo = url.searchParams.get('tipo');

	if (dataDe) {
		filtros.push(gte(financeTransaction.occurredAt, dataDe));
	}
	if (dataAte) {
		filtros.push(lte(financeTransaction.occurredAt, dataAte));
	}
	if (categoriaId && isUuid(categoriaId)) {
		filtros.push(eq(financeTransaction.categoryId, categoriaId));
	}
	if (responsavelId && isUuid(responsavelId)) {
		filtros.push(eq(financeTransaction.responsiblePersonId, responsavelId));
	}
	if (eventoId && isUuid(eventoId)) {
		filtros.push(eq(financeTransaction.eventId, eventoId));
	}
	if (grupoId && isUuid(grupoId)) {
		filtros.push(eq(financeTransaction.groupId, grupoId));
	}
	if (tipo === 'entrada' || tipo === 'saida') {
		filtros.push(eq(financeTransaction.kind, tipo));
	}

	const linhas = await banco
		.select({
			id: financeTransaction.id,
			kind: financeTransaction.kind,
			amountCents: financeTransaction.amountCents,
			occurredAt: financeTransaction.occurredAt,
			paymentMethod: financeTransaction.paymentMethod,
			description: financeTransaction.description,
			status: financeTransaction.status,
			receiptUrl: financeTransaction.receiptUrl,
			reversesTransactionId: financeTransaction.reversesTransactionId,
			rejectionReason: financeTransaction.rejectionReason,
			categoryId: financeTransaction.categoryId,
			categoryName: financeCategory.name,
			accountId: financeTransaction.accountId,
			accountName: financeAccount.name,
			responsiblePersonId: financeTransaction.responsiblePersonId,
			responsibleName: personTable.fullName,
			personId: financeTransaction.personId,
			eventId: financeTransaction.eventId,
			eventTitle: eventTable.title,
			groupId: financeTransaction.groupId,
			groupName: groupTable.name,
			createdAt: financeTransaction.createdAt,
			systemKind: financeCategory.systemKind,
			referenceMonth: financeTransaction.referenceMonth,
			transferId: financeTransaction.transferId
		})
		.from(financeTransaction)
		.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
		.innerJoin(personTable, eq(personTable.id, financeTransaction.responsiblePersonId))
		.leftJoin(financeAccount, eq(financeAccount.id, financeTransaction.accountId))
		.leftJoin(eventTable, eq(eventTable.id, financeTransaction.eventId))
		.leftJoin(groupTable, eq(groupTable.id, financeTransaction.groupId))
		.where(and(...filtros))
		.orderBy(desc(financeTransaction.occurredAt), desc(financeTransaction.createdAt))
		.limit(200);

	// O escopo já veio na consulta; a mesma regra outra vez, de guarda.
	const visiveis = linhas.filter((m) => podeVerMovimentacao(escopo, m, actor.personId));

	// O estorno pode ser de outro mês, fora dos filtros: pergunta ao banco.
	const idsVisiveis = visiveis.map((m) => m.id);
	const estornadasSet = new Set<string>();
	if (idsVisiveis.length > 0) {
		const estornos = await banco
			.select({ original: financeTransaction.reversesTransactionId })
			.from(financeTransaction)
			.where(
				and(
					eq(financeTransaction.teamId, actor.teamId),
					inArray(financeTransaction.reversesTransactionId, idsVisiveis)
				)
			);
		for (const e of estornos) if (e.original) estornadasSet.add(e.original);
	}

	// Carrega nomes dos contribuintes quando houver
	const contribIds = [
		...new Set(visiveis.map((m) => m.personId).filter((id): id is string => Boolean(id)))
	];
	const nomesContrib = new Map<string, string>();
	if (contribIds.length > 0) {
		const pessoas = await banco
			.select({ id: personTable.id, nome: personTable.fullName })
			.from(personTable)
			.where(inArray(personTable.id, contribIds));
		for (const p of pessoas) nomesContrib.set(p.id, p.nome);
	}

	// Responsáveis distintos no escopo visível do usuário (RN-24), sem Master (§14)
	const filtrosResponsaveis = [
		eq(financeTransaction.teamId, actor.teamId),
		naoEhMaster(personTable.id)
	];
	if (condEscopo) filtrosResponsaveis.push(condEscopo);

	const responsaveisBrutos = await banco
		.selectDistinct({
			id: personTable.id,
			nome: personTable.fullName
		})
		.from(financeTransaction)
		.innerJoin(personTable, eq(personTable.id, financeTransaction.responsiblePersonId))
		.where(and(...filtrosResponsaveis));

	const responsaveis = responsaveisBrutos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

	// Totais sobre tudo o que passa pelos filtros, não só sobre a página (spec, seção 8).
	const paraSomar = await banco
		.select({
			kind: financeTransaction.kind,
			amountCents: financeTransaction.amountCents,
			status: financeTransaction.status,
			reversesTransactionId: financeTransaction.reversesTransactionId,
			systemKind: financeCategory.systemKind
		})
		.from(financeTransaction)
		.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
		.where(and(...filtros));
	const resumo = calcularResumoFinanceiro(paraSomar);
	const permissoes = await permissoesFinanceiro(banco, actor);

	return json({
		escopoVisibilidade,
		// `podeGerenciarCategorias` segue até a tela antiga sair (Task 13 do plano).
		permissoesFinanceiro: { ...permissoes, podeGerenciarCategorias: permissoes.podeGerenciar },
		resumo,
		responsaveis,
		movimentacoes: visiveis.map((m) => ({
			...m,
			contributorName: m.personId ? (nomesContrib.get(m.personId) ?? null) : null,
			jaEstornada: estornadasSet.has(m.id)
		}))
	});
};

/**
 * Lança no livro-caixa (RN-20, RN-22, RN-23, RN-25, RN-28). As regras moram em
 * `financeiro/lancamento.ts`; aqui só a entrada e a saída HTTP.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = lancamentoSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const r = await registrarLancamento(banco, auth.actor, resultado.data);
	if (!r.ok) return json({ erro: r.erro }, { status: r.status });

	return json(
		{
			ok: true,
			// `movimentacao` continua para quem já lia o lançamento único.
			movimentacao: r.movimentacoes[0],
			movimentacoes: r.movimentacoes,
			mensagem: r.mensagem
		},
		{ status: 201 }
	);
};
