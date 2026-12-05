import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { uuidv7 } from '$server/db/id';
import { auditLog, financeTransaction } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { idCategoriaDeSistema } from '$server/financeiro/categorias-iniciais';
import { contaAtivaDaEquipe } from '$server/financeiro/contas';
import { ehNoFuturo, type FinanceTransactionRow } from '$server/financeiro/lancamento';

const transferenciaSchema = z.object({
	deContaId: z.string().uuid(),
	paraContaId: z.string().uuid(),
	amountCents: z.number().int().positive('O valor deve ser maior que zero.'),
	occurredAt: z.string().datetime().optional(),
	description: z.string().trim().max(400).optional()
});

/**
 * "Entre contas": dinheiro que muda de lugar (ex.: o dinheiro do bazar depositado na
 * conta). Não é arrecadação nem despesa; só muda quanto há em cada conta (spec do
 * painel, seção 8). Os dois lados nascem juntos, confirmados, com o mesmo
 * `transferId`; nunca passam pela aprovação de despesas.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'finance.create')) {
		return json({ erro: 'Você não tem permissão para lançar entre contas.' }, { status: 403 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}
	const resultado = transferenciaSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}
	const dados = resultado.data;
	if (dados.deContaId === dados.paraContaId) {
		return json({ erro: 'Escolha duas contas diferentes.' }, { status: 400 });
	}
	const ocorreuEm = dados.occurredAt ? new Date(dados.occurredAt) : new Date();
	if (ehNoFuturo(ocorreuEm)) {
		return json({ erro: 'A data não pode ser no futuro.' }, { status: 400 });
	}

	const de = await contaAtivaDaEquipe(banco, actor.teamId, dados.deContaId);
	const para = await contaAtivaDaEquipe(banco, actor.teamId, dados.paraContaId);
	if (!de || !para) return json({ erro: 'Conta não encontrada.' }, { status: 404 });

	const categoriaSaida = await idCategoriaDeSistema(banco, actor.teamId, 'entre-contas-saida');
	const categoriaEntrada = await idCategoriaDeSistema(banco, actor.teamId, 'entre-contas-entrada');
	const transferId = uuidv7();
	const comum = {
		teamId: actor.teamId,
		amountCents: dados.amountCents,
		occurredAt: ocorreuEm,
		paymentMethod: 'transferencia',
		description: dados.description || `Entre contas: ${de.name} → ${para.name}`,
		responsiblePersonId: actor.personId,
		status: 'confirmada',
		transferId
	};

	const movimentacoes = await banco.transaction(async (tx) => {
		const lados: FinanceTransactionRow[] = [];
		for (const lado of [
			{ kind: 'saida', accountId: de.id, categoryId: categoriaSaida },
			{ kind: 'entrada', accountId: para.id, categoryId: categoriaEntrada }
		]) {
			const [criado] = await tx
				.insert(financeTransaction)
				.values({ ...comum, ...lado })
				.returning();
			if (!criado) throw new Error('entre contas não gravado');
			lados.push(criado);
			await tx.insert(auditLog).values({
				teamId: actor.teamId,
				actorPersonId: actor.personId,
				action: 'finance.transfer_created',
				entity: 'finance_transaction',
				entityId: criado.id,
				after: {
					transferId,
					kind: criado.kind,
					accountId: criado.accountId,
					amountCents: criado.amountCents
				}
			});
		}
		return lados;
	});

	return json({ ok: true, movimentacoes, mensagem: 'Entre contas registrado.' }, { status: 201 });
};
