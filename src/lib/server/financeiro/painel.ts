/**
 * O painel do financeiro (spec do painel, seção 1) e o resultado de cada evento.
 * Tudo somado no banco, sobre todos os lançamentos, nunca sobre uma página da lista.
 */
import { and, asc, count, desc, eq, gte, isNotNull, isNull, lt } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	event as eventTable,
	financeAccount,
	financeCategory,
	financeTransaction
} from '$server/db/schema';
import type { Actor } from '../policy/policy';
import { calcularResumoFinanceiro, saldosPorConta } from './calculos';
import { montarContribuicoes } from './contribuicoes';
import { condicaoDeEscopo, escopoFinanceiro, permissoesFinanceiro } from './visibilidade';
import { limitesDoMes, mesDe } from '$shared/financeiro/meses';
import type {
	ContribuicoesNoPainel,
	PainelFinanceiro,
	ResultadoEvento,
	SaldoConta
} from '$shared/financeiro/tipos';

/**
 * O resultado de cada evento com lançamentos (ou só de `eventoId`): as linhas
 * confirmadas, sem saldo inicial e entre contas. Do evento mais recente ao mais antigo.
 */
export async function resultadosPorEvento(
	banco: Database,
	teamId: string,
	eventoId?: string
): Promise<ResultadoEvento[]> {
	const filtros = [
		eq(financeTransaction.teamId, teamId),
		eq(financeTransaction.status, 'confirmada'),
		isNotNull(financeTransaction.eventId),
		isNull(financeCategory.systemKind)
	];
	if (eventoId) filtros.push(eq(financeTransaction.eventId, eventoId));

	const linhas = await banco
		.select({
			eventoId: eventTable.id,
			titulo: eventTable.title,
			inicio: eventTable.startsAt,
			kind: financeTransaction.kind,
			amountCents: financeTransaction.amountCents,
			status: financeTransaction.status,
			reversesTransactionId: financeTransaction.reversesTransactionId,
			systemKind: financeCategory.systemKind
		})
		.from(financeTransaction)
		.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
		.innerJoin(eventTable, eq(eventTable.id, financeTransaction.eventId))
		.where(and(...filtros))
		.orderBy(desc(eventTable.startsAt));

	const porEvento = new Map<string, { titulo: string; inicio: Date; movs: typeof linhas }>();
	for (const l of linhas) {
		const grupo = porEvento.get(l.eventoId) ?? { titulo: l.titulo, inicio: l.inicio, movs: [] };
		grupo.movs.push(l);
		porEvento.set(l.eventoId, grupo);
	}

	// O Map guarda a ordem de inserção: a da consulta, do mais recente ao mais antigo.
	return [...porEvento].map(([id, g]) => {
		const r = calcularResumoFinanceiro(g.movs);
		return {
			eventoId: id,
			titulo: g.titulo,
			inicio: g.inicio.toISOString(),
			entradasCents: r.arrecadadoCents,
			saidasCents: r.despesasCents,
			resultadoCents: r.arrecadadoCents - r.despesasCents
		};
	});
}

/** Saldo de cada conta e o total, sobre todas as linhas confirmadas da equipe. */
async function saldoDaEquipe(
	banco: Database,
	teamId: string
): Promise<{ totalCents: number; contas: SaldoConta[] }> {
	const movs = await banco
		.select({
			accountId: financeTransaction.accountId,
			kind: financeTransaction.kind,
			amountCents: financeTransaction.amountCents,
			status: financeTransaction.status
		})
		.from(financeTransaction)
		.where(and(eq(financeTransaction.teamId, teamId), eq(financeTransaction.status, 'confirmada')));
	const saldos = saldosPorConta(movs);

	const contas = await banco
		.select({ id: financeAccount.id, nome: financeAccount.name, active: financeAccount.active })
		.from(financeAccount)
		.where(eq(financeAccount.teamId, teamId))
		.orderBy(asc(financeAccount.name));

	// Ativas sempre, mesmo com 0; desativadas e "Sem conta" só com dinheiro, para a
	// lista fechar com o total.
	const linhas: SaldoConta[] = contas
		.filter((k) => k.active || (saldos.get(k.id) ?? 0) !== 0)
		.map((k) => ({ contaId: k.id, nome: k.nome, saldoCents: saldos.get(k.id) ?? 0 }))
		.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
	const semConta = saldos.get(null) ?? 0;
	if (semConta !== 0) linhas.push({ contaId: null, nome: 'Sem conta', saldoCents: semConta });

	let totalCents = 0;
	for (const valor of saldos.values()) totalCents += valor;
	return { totalCents, contas: linhas };
}

export async function montarPainel(
	banco: Database,
	actor: Actor,
	agora = new Date()
): Promise<PainelFinanceiro> {
	const permissoes = await permissoesFinanceiro(banco, actor);
	const escopo = escopoFinanceiro(actor);
	const mesAtual = mesDe(agora);

	// O mês atual, no escopo de quem vê, sem saldo inicial e entre contas.
	const { inicio, fim } = limitesDoMes(mesAtual);
	const filtrosMes = [
		eq(financeTransaction.teamId, actor.teamId),
		eq(financeTransaction.status, 'confirmada'),
		gte(financeTransaction.occurredAt, inicio),
		lt(financeTransaction.occurredAt, fim),
		isNull(financeCategory.systemKind)
	];
	const condEscopo = condicaoDeEscopo(escopo, actor.personId);
	if (condEscopo) filtrosMes.push(condEscopo);
	const doMes = await banco
		.select({
			kind: financeTransaction.kind,
			amountCents: financeTransaction.amountCents,
			status: financeTransaction.status,
			reversesTransactionId: financeTransaction.reversesTransactionId,
			systemKind: financeCategory.systemKind
		})
		.from(financeTransaction)
		.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
		.where(and(...filtrosMes));
	const resumoMes = calcularResumoFinanceiro(doMes);

	const lista = await montarContribuicoes(banco, actor, mesAtual, agora);
	let contribuicoes: ContribuicoesNoPainel | null = null;
	if (lista.config && escopo.veTudo) {
		const naJanela = lista.linhas.filter((l) => l.situacao !== 'fora');
		contribuicoes = {
			tipo: 'equipe',
			mes: mesAtual,
			pagaram: naJanela.filter((l) => l.situacao === 'pago').length,
			total: naJanela.length,
			atrasados: naJanela.filter((l) => l.mesesAtrasados > 0).length
		};
	} else if (lista.config) {
		const minha = lista.linhas.find((l) => l.personId === actor.personId);
		if (minha && minha.situacao !== 'fora') {
			contribuicoes = {
				tipo: 'pessoal',
				mes: mesAtual,
				situacao: minha.situacao,
				faltaCents: minha.faltaCents,
				mesesAtrasados: minha.mesesAtrasados
			};
		}
	}

	let aprovacoesPendentes: number | null = null;
	if (permissoes.aprovacaoDespesasAtiva && (permissoes.podeRevisar || permissoes.podeAprovar)) {
		const [linha] = await banco
			.select({ n: count() })
			.from(financeTransaction)
			.where(
				and(
					eq(financeTransaction.teamId, actor.teamId),
					eq(financeTransaction.status, 'pendente_aprovacao')
				)
			);
		aprovacoesPendentes = Number(linha?.n ?? 0);
	}

	let primeiroUso = false;
	if (permissoes.podeGerenciar) {
		const [algum] = await banco
			.select({ id: financeTransaction.id })
			.from(financeTransaction)
			.where(eq(financeTransaction.teamId, actor.teamId))
			.limit(1);
		primeiroUso = !algum;
	}

	return {
		permissoes,
		saldo: escopo.veTudo ? await saldoDaEquipe(banco, actor.teamId) : null,
		mes: {
			mes: mesAtual,
			quantidade: resumoMes.totalMovimentacoes,
			entradasCents: resumoMes.arrecadadoCents,
			saidasCents: resumoMes.despesasCents
		},
		contribuicoes,
		ultimoEvento: escopo.veTudo
			? ((await resultadosPorEvento(banco, actor.teamId))[0] ?? null)
			: null,
		aprovacoesPendentes,
		primeiroUso
	};
}
