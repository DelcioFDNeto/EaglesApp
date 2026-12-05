import { json } from '@sveltejs/kit';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { uuidv7 } from '$server/db/id';
import { auditLog, financeTransaction } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';

const estornarSchema = z.object({
	motivo: z.string().trim().min(3, 'Informe o motivo do estorno.').max(300)
});

/**
 * Estorna uma movimentação confirmada (RN-21 / RF-08.10).
 * Nunca edita ou apaga a original: cria um lançamento inverso vinculado + auditoria.
 * Num "entre contas", estorna os dois lados juntos, numa transação só.
 */
export const POST = async ({ request, params, locals }) => {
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

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = estornarSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Informe o motivo do estorno.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const [original] = await banco
		.select()
		.from(financeTransaction)
		.where(and(eq(financeTransaction.id, id), eq(financeTransaction.teamId, actor.teamId)))
		.limit(1);

	if (!original) {
		return json({ erro: 'Movimentação não encontrada.' }, { status: 404 });
	}

	if (!can(actor, 'finance.reverse', { groupId: original.groupId })) {
		return json(
			{ erro: 'Apenas pessoas autorizadas podem estornar lançamentos.' },
			{ status: 403 }
		);
	}

	if (original.status !== 'confirmada') {
		return json(
			{ erro: 'Apenas movimentações confirmadas podem ser estornadas.' },
			{ status: 400 }
		);
	}

	if (original.reversesTransactionId) {
		return json({ erro: 'Não é possível estornar um estorno.' }, { status: 400 });
	}

	// Um "entre contas" se desfaz inteiro: estornar um lado estorna os dois.
	const lados = original.transferId
		? await banco
				.select()
				.from(financeTransaction)
				.where(
					and(
						eq(financeTransaction.teamId, actor.teamId),
						eq(financeTransaction.transferId, original.transferId),
						isNull(financeTransaction.reversesTransactionId)
					)
				)
				.orderBy(asc(financeTransaction.createdAt))
		: [original];

	const [jaEstornada] = await banco
		.select({ id: financeTransaction.id })
		.from(financeTransaction)
		.where(
			inArray(
				financeTransaction.reversesTransactionId,
				lados.map((l) => l.id)
			)
		)
		.limit(1);

	if (jaEstornada) {
		return json({ erro: 'Esta movimentação já foi estornada anteriormente.' }, { status: 400 });
	}

	const motivo = resultado.data.motivo;
	// Os estornos de um "entre contas" também ficam ligados entre si.
	const transferIdDoEstorno = original.transferId ? uuidv7() : null;

	const estornos = await banco.transaction(async (tx) => {
		const criados: (typeof financeTransaction.$inferSelect)[] = [];
		for (const lado of lados) {
			const [estorno] = await tx
				.insert(financeTransaction)
				.values({
					teamId: actor.teamId,
					accountId: lado.accountId,
					categoryId: lado.categoryId,
					kind: lado.kind === 'entrada' ? 'saida' : 'entrada',
					amountCents: lado.amountCents,
					occurredAt: new Date(),
					paymentMethod: lado.paymentMethod,
					description: `Estorno: ${lado.description} (${motivo})`,
					responsiblePersonId: actor.personId,
					personId: lado.personId,
					eventId: lado.eventId,
					groupId: lado.groupId,
					status: 'confirmada',
					reversesTransactionId: lado.id,
					// O estorno de uma contribuição volta o mês dela (reabre o mês).
					referenceMonth: lado.referenceMonth,
					transferId: transferIdDoEstorno
				})
				.returning();
			if (!estorno) throw new Error('estorno não gravado');
			criados.push(estorno);

			await tx.insert(auditLog).values({
				teamId: actor.teamId,
				actorPersonId: actor.personId,
				action: 'finance.transaction_reversed',
				entity: 'finance_transaction',
				entityId: estorno.id,
				before: { originalId: lado.id, amountCents: lado.amountCents, kind: lado.kind },
				after: { estornoId: estorno.id, motivo }
			});
		}
		return criados;
	});

	return json(
		{
			ok: true,
			estorno: estornos[0],
			estornos,
			mensagem:
				estornos.length > 1
					? 'Estorno registrado nos dois lados do entre contas. Todos os lançamentos continuam visíveis no livro-caixa.'
					: 'Estorno registrado. Ambos os lançamentos permanecem visíveis no livro-caixa.'
		},
		{ status: 201 }
	);
};
