import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { auditLog, financeAccount, financeTransaction } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { idCategoriaDeSistema } from '$server/financeiro/categorias-iniciais';
import { saldosIniciaisVigentes } from '$server/financeiro/contas';
import { ehNoFuturo } from '$server/financeiro/lancamento';

const saldoInicialSchema = z.object({
	accountId: z.string().uuid(),
	amountCents: z.number().int().positive('O valor deve ser maior que zero.'),
	occurredAt: z.string().datetime().optional()
});

/**
 * Saldo inicial de uma conta: quanto havia nela quando o app começou (spec do painel,
 * seção 7). Só quem gerencia o financeiro; um por conta (para corrigir, estorna e
 * lança de novo); nunca passa pela aprovação de despesas.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'finance.approve') && !can(actor, 'settings.manage')) {
		return json({ erro: 'Só quem gerencia o financeiro lança o saldo inicial.' }, { status: 403 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}
	const resultado = saldoInicialSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}
	const dados = resultado.data;
	const ocorreuEm = dados.occurredAt ? new Date(dados.occurredAt) : new Date();
	if (ehNoFuturo(ocorreuEm)) {
		return json({ erro: 'A data não pode ser no futuro.' }, { status: 400 });
	}

	const categoryId = await idCategoriaDeSistema(banco, actor.teamId, 'saldo-inicial');

	const resposta = await banco.transaction(async (tx) => {
		// Trava a conta: dois saldos iniciais ao mesmo tempo não passam juntos.
		const [conta] = await tx
			.select()
			.from(financeAccount)
			.where(
				and(
					eq(financeAccount.id, dados.accountId),
					eq(financeAccount.teamId, actor.teamId),
					eq(financeAccount.active, true)
				)
			)
			.for('update');
		if (!conta) return { status: 404 as const, erro: 'Conta não encontrada.' };

		const vigentes = await saldosIniciaisVigentes(tx, actor.teamId);
		if (vigentes.has(conta.id)) {
			return {
				status: 409 as const,
				erro: 'Esta conta já tem saldo inicial. Para corrigir, estorne o lançamento e lance de novo.'
			};
		}

		const [movimentacao] = await tx
			.insert(financeTransaction)
			.values({
				teamId: actor.teamId,
				accountId: conta.id,
				categoryId,
				kind: 'entrada',
				amountCents: dados.amountCents,
				occurredAt: ocorreuEm,
				paymentMethod: 'outro',
				description: `Saldo inicial: ${conta.name}`,
				responsiblePersonId: actor.personId,
				status: 'confirmada'
			})
			.returning();
		if (!movimentacao) throw new Error('saldo inicial não gravado');

		await tx.insert(auditLog).values({
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'finance.opening_balance',
			entity: 'finance_transaction',
			entityId: movimentacao.id,
			after: { accountId: conta.id, amountCents: movimentacao.amountCents }
		});
		return { status: 201 as const, movimentacao };
	});

	if (resposta.status !== 201) {
		return json({ erro: resposta.erro }, { status: resposta.status });
	}
	return json({ ok: true, movimentacao: resposta.movimentacao }, { status: 201 });
};
