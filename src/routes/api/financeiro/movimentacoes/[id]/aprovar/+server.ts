import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { financeAccount, financeApproval, financeTransaction } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { formatarCentavos } from '$server/financeiro/calculos';
import { notificarPessoa } from '$server/notificacoes/motor';
import { contaPorMetodo, contasDoMetodo } from '$shared/financeiro/contas';
import {
	ROTULO_NIVEL,
	ehParteDaDespesa,
	etapaAtual,
	etapasCobertas,
	lerPlano,
	podeDecidirEtapa
} from '$server/financeiro/aprovacao';

const aprovarSchema = z.object({
	decisao: z.enum(['aprovar', 'rejeitar']),
	motivo: z.string().trim().max(300).optional(),
	/** A conta que paga, quando o pedido chegou sem conta e mais de uma serve. */
	contaId: z.string().uuid().optional()
});

/**
 * Decide a etapa atual de uma despesa pendente (RN-23, Onda 4).
 *
 * Aprovar a última etapa confirma a despesa no saldo; rejeitar em qualquer
 * etapa encerra o pedido. As etapas intermediárias ficam só em
 * `finance_approval` — o livro-caixa imutável muda uma vez, no fim.
 */
export const POST = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const id = params.id;
	if (!isUuid(id)) {
		return json({ erro: 'Identificador inválido.' }, { status: 400 });
	}

	const resultado = aprovarSchema.safeParse(await request.json().catch(() => null));
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const [atual] = await banco
		.select()
		.from(financeTransaction)
		.where(and(eq(financeTransaction.id, id), eq(financeTransaction.teamId, actor.teamId)))
		.limit(1);

	if (!atual) {
		return json({ erro: 'Movimentação não encontrada.' }, { status: 404 });
	}

	const revisaOuAprova =
		can(actor, 'finance.approve', { groupId: atual.groupId }) ||
		can(actor, 'finance.review', { groupId: atual.groupId });
	if (!revisaOuAprova) {
		return json({ erro: 'Você não tem permissão para aprovar despesas.' }, { status: 403 });
	}

	if (atual.status !== 'pendente_aprovacao') {
		return json({ erro: 'Esta movimentação não está aguardando aprovação.' }, { status: 400 });
	}

	if (ehParteDaDespesa(actor, atual)) {
		return json(
			{ erro: 'Quem lançou ou vai receber o valor não decide sobre a própria despesa.' },
			{ status: 403 }
		);
	}

	const plano = lerPlano(atual.approvalLevels);
	const decisoes = await banco
		.select()
		.from(financeApproval)
		.where(eq(financeApproval.transactionId, atual.id));
	const etapa = etapaAtual(plano, decisoes);
	if (!etapa) {
		return json({ erro: 'Todas as etapas já foram decididas.' }, { status: 409 });
	}
	if (!podeDecidirEtapa(actor, etapa, atual.groupId)) {
		return json(
			{ erro: `Esta despesa aguarda: ${ROTULO_NIVEL[etapa]}. Você não decide esta etapa.` },
			{ status: 403 }
		);
	}

	const { decisao, motivo, contaId } = resultado.data;
	if (decisao === 'rejeitar' && (!motivo || motivo.length < 3)) {
		return json({ erro: 'Informe o motivo da rejeição.' }, { status: 400 });
	}

	const cobertas =
		decisao === 'aprovar' ? etapasCobertas(actor, plano, etapa, atual.groupId) : [etapa];
	const finaliza = decisao === 'rejeitar' || cobertas.at(-1) === plano.at(-1);
	const novoStatus = decisao === 'rejeitar' ? 'rejeitada' : finaliza ? 'confirmada' : atual.status;
	const agora = new Date();

	// O pedido de membro chega sem conta. Confirmado, ele sai da conta da forma de
	// pagamento (spec do painel, seção 4), como um lançamento: uma conta serve, vai
	// nela; mais de uma, quem aprova escolhe; nenhuma, fica sem conta.
	let contaFinal = atual.accountId;
	if (novoStatus === 'confirmada' && atual.accountId === null) {
		const contas = await banco
			.select({ id: financeAccount.id, kind: financeAccount.kind, active: financeAccount.active })
			.from(financeAccount)
			.where(eq(financeAccount.teamId, actor.teamId));
		if (contaId) {
			if (!contasDoMetodo(contas, atual.paymentMethod).some((c) => c.id === contaId)) {
				return json(
					{ erro: 'Escolha uma conta que receba essa forma de pagamento.' },
					{ status: 400 }
				);
			}
			contaFinal = contaId;
		} else {
			const achada = contaPorMetodo(contas, atual.paymentMethod);
			if ('erro' in achada) return json({ erro: 'Escolha a conta.' }, { status: 400 });
			contaFinal = achada.contaId;
		}
	}

	const CONFLITO = 'conflito_aprovacao';
	let atualizada: typeof financeTransaction.$inferSelect;
	try {
		atualizada = await banco.transaction(async (tx) => {
			await tx.insert(financeApproval).values(
				cobertas.map((nivel) => ({
					teamId: actor.teamId,
					transactionId: atual.id,
					level: nivel,
					decision: decisao === 'aprovar' ? 'aprovado' : 'rejeitado',
					decidedByPersonId: actor.personId,
					reason: motivo ?? null,
					decidedAt: agora
				}))
			);
			if (!finaliza) return atual;
			const [salva] = await tx
				.update(financeTransaction)
				.set({
					status: novoStatus,
					approvedByPersonId: actor.personId,
					approvedAt: agora,
					accountId: contaFinal,
					rejectionReason: decisao === 'rejeitar' ? (motivo ?? null) : null
				})
				.where(
					and(
						eq(financeTransaction.id, atual.id),
						eq(financeTransaction.status, 'pendente_aprovacao')
					)
				)
				.returning();
			if (!salva) throw new Error(CONFLITO);
			return salva;
		});
	} catch (erro) {
		const codigo =
			(erro as { code?: string; cause?: { code?: string } })?.code ??
			(erro as { cause?: { code?: string } })?.cause?.code;
		if (codigo === '23505' || (erro instanceof Error && erro.message === CONFLITO)) {
			return json({ erro: 'Esta etapa já foi decidida por outra pessoa.' }, { status: 409 });
		}
		throw erro;
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		// Decisão final mantém os nomes de antes da Onda 4; etapas intermediárias têm o seu.
		action: !finaliza
			? 'finance.etapa_decidida'
			: decisao === 'aprovar'
				? 'finance.transaction_approved'
				: 'finance.transaction_rejected',
		entity: 'finance_transaction',
		entityId: atual.id,
		before: { status: atual.status, etapa },
		after: { decisao, etapas: cobertas, status: novoStatus, motivo: motivo ?? null }
	});

	// Quem pediu/lançou fica sabendo da decisão final.
	const interessado = atual.personId ?? atual.responsiblePersonId;
	if (finaliza && interessado !== actor.personId) {
		try {
			await notificarPessoa(banco, {
				teamId: actor.teamId,
				personId: interessado,
				kind: 'financeiro',
				title: decisao === 'aprovar' ? 'Despesa aprovada' : 'Despesa não aprovada',
				body: `${atual.description} — ${formatarCentavos(atual.amountCents)}${
					decisao === 'rejeitar' && motivo ? `. Motivo: ${motivo}` : ''
				}`,
				href: '/financeiro',
				dedupeKey: `financeiro:decisao:${atual.id}`
			});
		} catch {
			// Melhor esforço: a decisão já foi registrada no livro-caixa.
		}
	}

	const proxima = finaliza
		? null
		: (plano.find((n) => !decisoes.some((d) => d.level === n) && !cobertas.includes(n)) ?? null);
	return json({
		ok: true,
		movimentacao: atualizada,
		etapasDecididas: cobertas,
		proximaEtapa: proxima,
		mensagem:
			decisao === 'rejeitar'
				? 'Despesa rejeitada.'
				: finaliza
					? 'Despesa aprovada e confirmada no saldo.'
					: `Etapa aprovada. Agora aguarda: ${ROTULO_NIVEL[proxima!]}.`
	});
};
