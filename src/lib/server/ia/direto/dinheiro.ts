/** Financeiro: os números das telas (`financeiro/painel.ts`), nunca somados de outro jeito. */
import { and, eq, gte, isNull, lt } from 'drizzle-orm';
import { financeCategory, financeTransaction } from '$server/db/schema';
import { calcularResumoFinanceiro, formatarCentavos } from '$server/financeiro/calculos';
import { montarContribuicoes } from '$server/financeiro/contribuicoes';
import { montarPainel, resultadosPorEvento } from '$server/financeiro/painel';
import { escopoFinanceiro, semAcessoAoFinanceiro } from '$server/financeiro/visibilidade';
import { can } from '$server/policy/policy';
import { comMaiuscula } from '$shared/convite';
import { limitesDoMes, mesDe, rotuloMes } from '$shared/financeiro/meses';
import type { Periodo } from '../leitura';
import { palavrasDe } from '../leitura';
import { contar, enumerar, pessoasCitadas, quando, type Parte, type Pedido } from './comum';
import { comPalavras, daPagina, encontros } from './encontros';

const FINANCEIRO = { rotulo: 'Ver financeiro', href: '/financeiro' };
const CONTRIBUICOES = { rotulo: 'Ver contribuições', href: '/financeiro/contribuicoes' };
const APROVACOES = { rotulo: 'Ver aprovações', href: '/financeiro/aprovacoes' };

/** Os números da equipe seguem a regra da IA (RF-10.2): `ai.use_finance` e ver tudo. */
const veTudo = ({ actor }: Pedido) =>
	can(actor, 'ai.use_finance') && can(actor, 'finance.view_all');

export async function financeiro(p: Pedido): Promise<Parte | null> {
	const { l, actor } = p;
	// O que é da pessoa, ela vê com qualquer acesso ao financeiro (`podeVerMovimentacao`).
	const proprio = !semAcessoAoFinanceiro(escopoFinanceiro(actor));

	if (l.meuDinheiro) {
		if (p.palavras.length > 0) return null;
		if (proprio) return minhaContribuicao(p);
	}
	if (l.aprovar) return aprovacoes(p);
	if (!veTudo(p)) {
		const pessoas = await pessoasCitadas(p, p.palavras);
		return {
			texto: proprio
				? 'Você não tem permissão para ver o financeiro da equipe, só a sua contribuição.'
				: 'Você não tem permissão para ver o financeiro.',
			semPermissao: true,
			usou: l.contribuicao && pessoas.length > 0 ? p.palavras : l.tipos
		};
	}

	if (l.contribuicao) return contribuintes(p);
	// "Quem gastou mais?" não tem resposta pronta.
	if (l.quem) return null;
	if (p.palavras.length > 0 || l.daTela) return (await doEncontro(p)) ?? (await daCategoria(p));
	if (l.saldo || (!l.periodo && !l.movimento)) return saldo(p);
	return doPeriodo(p, l.periodo ?? esteMes(p));
}

function esteMes({ agora }: Pedido): Periodo {
	const { inicio, fim } = limitesDoMes(mesDe(agora));
	return { de: inicio, ate: fim, rotulo: 'neste mês' };
}

async function lancamentos(p: Pedido, periodo: Periodo) {
	return p.banco
		.select({
			kind: financeTransaction.kind,
			amountCents: financeTransaction.amountCents,
			status: financeTransaction.status,
			reversesTransactionId: financeTransaction.reversesTransactionId,
			systemKind: financeCategory.systemKind,
			categoriaId: financeCategory.id
		})
		.from(financeTransaction)
		.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
		.where(
			and(
				eq(financeTransaction.teamId, p.actor.teamId),
				eq(financeTransaction.status, 'confirmada'),
				gte(financeTransaction.occurredAt, periodo.de),
				lt(financeTransaction.occurredAt, periodo.ate),
				isNull(financeCategory.systemKind)
			)
		);
}

const movimento = (entradas: number, saidas: number, so: 'entrou' | 'saiu' | null) =>
	so === 'entrou'
		? `entraram ${formatarCentavos(entradas)}`
		: so === 'saiu'
			? `saíram ${formatarCentavos(saidas)}`
			: `entraram ${formatarCentavos(entradas)} e saíram ${formatarCentavos(saidas)}`;

async function doPeriodo(p: Pedido, periodo: Periodo): Promise<Parte> {
	const r = calcularResumoFinanceiro(await lancamentos(p, periodo));
	return {
		texto: `${comMaiuscula(periodo.rotulo)} ${movimento(r.arrecadadoCents, r.despesasCents, p.l.movimento)}.`,
		atalhos: [FINANCEIRO]
	};
}

async function saldo(p: Pedido): Promise<Parte> {
	const painel = await montarPainel(p.banco, p.actor, p.agora);
	const contas = painel.saldo?.contas ?? [];
	const linhas = [
		`Saldo atual: ${formatarCentavos(painel.saldo?.totalCents ?? 0)}.`,
		...(contas.length > 1
			? contas.map((c) => `• ${p.escrito(c.nome)}: ${formatarCentavos(c.saldoCents)}`)
			: []),
		(await doPeriodo(p.com({ movimento: null }), p.l.periodo ?? esteMes(p))).texto
	];
	if (painel.aprovacoesPendentes) linhas.push(`${pendentes(painel.aprovacoesPendentes)}.`);
	return { texto: linhas.join('\n'), atalhos: [FINANCEIRO] };
}

const pendentes = (n: number) =>
	contar(n, 'despesa espera a sua aprovação', 'despesas esperam a sua aprovação');

async function aprovacoes(p: Pedido): Promise<Parte> {
	const { permissoes, aprovacoesPendentes: n } = await montarPainel(p.banco, p.actor, p.agora);
	if (!permissoes.aprovacaoDespesasAtiva) {
		return { texto: 'A aprovação de despesas está desligada.' };
	}
	if (n === null) return { texto: 'Você não aprova despesas.', semPermissao: true };
	return {
		texto: n > 0 ? `${pendentes(n)}.` : 'Nenhuma despesa espera a sua aprovação.',
		atalhos: [APROVACOES]
	};
}

/** "Quanto deu o bazar?" */
async function doEncontro(p: Pedido): Promise<Parte | null> {
	const aberto = daPagina(p.com({ este: true }));
	const achados = aberto
		? [aberto]
		: comPalavras(
				[...(await encontros(p, 'passados')), ...(await encontros(p, 'proximos'))],
				p.palavras
			);
	if (achados.length === 0) return null;
	const resultados = new Map(
		(await resultadosPorEvento(p.banco, p.actor.teamId)).map((r) => [r.eventoId, r])
	);
	const alvo = achados.find((e) => resultados.has(e.id)) ?? achados[0]!;
	const r = resultados.get(alvo.id);
	const titulo = `${p.escrito(alvo.titulo)} (${quando(alvo.inicio, p.agora)})`;
	return {
		texto: r
			? `${titulo}: ${movimento(r.entradasCents, r.saidasCents, null)}. Resultado: ${formatarCentavos(r.resultadoCents)}.`
			: `${titulo} não tem nada lançado no financeiro.`,
		atalhos: [{ rotulo: 'Ver por encontro', href: '/financeiro/eventos' }],
		usou: p.palavras
	};
}

/** "Quanto gastamos com lanche?" */
async function daCategoria(p: Pedido): Promise<Parte | null> {
	const categorias = await p.banco
		.select({ id: financeCategory.id, nome: financeCategory.name, kind: financeCategory.kind })
		.from(financeCategory)
		.where(and(eq(financeCategory.teamId, p.actor.teamId), isNull(financeCategory.systemKind)));
	const daQuestao = categorias.filter((c) => {
		const palavras = palavrasDe(c.nome);
		return p.palavras.every((w) => palavras.includes(w));
	});
	if (daQuestao.length === 0) return null;
	const periodo = p.l.periodo ?? esteMes(p);
	const todos = await lancamentos(p, periodo);
	const linhas = daQuestao.map((c) => {
		const deles = todos.filter((m) => m.categoriaId === c.id);
		const r = calcularResumoFinanceiro(deles);
		const valor = c.kind === 'saida' ? r.despesasCents : r.arrecadadoCents;
		return `${p.escrito(c.nome)} ${periodo.rotulo}: ${formatarCentavos(valor)} em ${contar(deles.length, 'lançamento', 'lançamentos')}.`;
	});
	return { texto: linhas.join('\n'), atalhos: [FINANCEIRO], usou: p.palavras };
}

// ---------------------------------------------------------------------------
// Contribuição mensal
// ---------------------------------------------------------------------------

async function minhaContribuicao(p: Pedido): Promise<Parte> {
	const mes = mesDe(p.agora);
	const { linhas } = await montarContribuicoes(p.banco, p.actor, mes, p.agora);
	const minha = linhas.find((x) => x.personId === p.actor.personId);
	const atalhos = [CONTRIBUICOES];
	if (!minha || (minha.situacao === 'fora' && minha.mesesEmAberto.length === 0)) {
		return { texto: 'Você não está na lista de contribuição mensal.', atalhos };
	}
	const atraso =
		minha.mesesEmAberto.length > 0
			? ` Em atraso: ${enumerar(minha.mesesEmAberto.map(rotuloMes))}.`
			: '';
	const pago = `${comMaiuscula(rotuloMes(mes))}: ${formatarCentavos(minha.pagoCents)} pagos.`;
	if (minha.situacao === 'fora') return { texto: atraso.trim(), atalhos };
	if (minha.situacao !== 'pago') {
		const falta = minha.faltaCents > 0 ? `: ${formatarCentavos(minha.faltaCents)}` : '';
		return { texto: `Falta a sua contribuição de ${rotuloMes(mes)}${falta}.${atraso}`, atalhos };
	}
	return { texto: atraso ? `${pago}${atraso}` : `Sua contribuição está em dia. ${pago}`, atalhos };
}

/** O mês pedido, quando o período é um mês inteiro. */
function mesPedido(p: Pedido): string | null {
	const { periodo } = p.l;
	if (!periodo) return mesDe(p.agora);
	const mes = mesDe(periodo.de);
	const { inicio, fim } = limitesDoMes(mes);
	return +inicio === +periodo.de && +fim === +periodo.ate ? mes : null;
}

/** "Quem contribuiu?", "quanto deu de contribuição em maio?", "o Fulano já contribuiu?" */
async function contribuintes(p: Pedido): Promise<Parte | null> {
	const mes = mesPedido(p);
	const pessoas = await pessoasCitadas(p, p.palavras);
	if (!mes || (p.palavras.length > 0 && pessoas.length === 0)) return null;
	const { config, linhas } = await montarContribuicoes(p.banco, p.actor, mes, p.agora);
	const atalhos = [CONTRIBUICOES];
	if (!config) {
		return { texto: 'A contribuição mensal não está ligada.', atalhos, usou: p.palavras };
	}
	if (pessoas.length > 0) {
		const textos = pessoas.map(({ id, nome }) => {
			const dela = linhas.find((x) => x.personId === id);
			const quem = p.nomeDe(id, nome);
			if (!dela || (dela.situacao === 'fora' && dela.mesesEmAberto.length === 0)) {
				return `${comMaiuscula(quem)} não está na lista de contribuição mensal.`;
			}
			const atraso =
				dela.mesesEmAberto.length > 0
					? `Em atraso: ${enumerar(dela.mesesEmAberto.map(rotuloMes))}.`
					: '';
			const doMes =
				dela.situacao === 'fora'
					? ''
					: dela.situacao === 'pago'
						? `${comMaiuscula(quem)} contribuiu em ${rotuloMes(mes)}.`
						: `Falta a contribuição de ${quem} em ${rotuloMes(mes)}.`;
			return [doMes, atraso].filter(Boolean).join(' ');
		});
		return { texto: textos.join('\n'), atalhos, usou: p.palavras };
	}
	const nomes = (l: typeof linhas) => enumerar(l.map((x) => p.nomeDe(x.personId, x.nome)));
	if (p.l.atrasadas) {
		const devem = linhas.filter((x) => x.mesesAtrasados > 0);
		return {
			texto:
				devem.length > 0
					? `Contribuição em atraso (${devem.length}): ${nomes(devem)}.`
					: 'Ninguém com contribuição em atraso.',
			atalhos
		};
	}
	const naLista = linhas.filter((x) => x.situacao !== 'fora');
	const pagaram = naLista.filter((x) => x.situacao === 'pago');
	if (!p.l.quem) {
		const total = naLista.reduce((soma, x) => soma + x.pagoCents, 0);
		return {
			texto: `Contribuições de ${rotuloMes(mes)}: ${formatarCentavos(total)}. Já contribuíram ${pagaram.length} de ${contar(naLista.length, 'pessoa', 'pessoas')}.`,
			atalhos
		};
	}
	return {
		texto:
			pagaram.length > 0
				? `Contribuíram em ${rotuloMes(mes)} (${pagaram.length} de ${naLista.length}): ${nomes(pagaram)}.`
				: `Ninguém contribuiu ainda em ${rotuloMes(mes)}.`,
		atalhos
	};
}
