import { json } from '@sveltejs/kit';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { auditLog, financeAccount } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';

const editarContaSchema = z
	.object({
		name: z.string().trim().min(1).max(80).optional(),
		active: z.boolean().optional()
	})
	.strict()
	.refine((d) => d.name !== undefined || d.active !== undefined, {
		message: 'Informe o nome ou se a conta está ativa.'
	});

/**
 * Renomeia (quando escolherem o banco) ou desativa uma conta. Só quem gerencia o
 * financeiro. Desativar não apaga nada: os lançamentos dela continuam no livro-caixa.
 */
export const PUT = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'finance.approve') && !can(actor, 'settings.manage')) {
		return json({ erro: 'Só quem gerencia o financeiro edita contas.' }, { status: 403 });
	}
	if (!isUuid(params.id)) {
		return json({ erro: 'Identificador inválido.' }, { status: 400 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}
	const resultado = editarContaSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}
	const dados = resultado.data;

	const [atual] = await banco
		.select()
		.from(financeAccount)
		.where(and(eq(financeAccount.id, params.id), eq(financeAccount.teamId, actor.teamId)))
		.limit(1);
	if (!atual) return json({ erro: 'Conta não encontrada.' }, { status: 404 });

	if (dados.name !== undefined && dados.name !== atual.name) {
		const [mesmoNome] = await banco
			.select({ id: financeAccount.id })
			.from(financeAccount)
			.where(
				and(
					eq(financeAccount.teamId, actor.teamId),
					eq(financeAccount.name, dados.name),
					ne(financeAccount.id, atual.id)
				)
			)
			.limit(1);
		if (mesmoNome) {
			return json({ erro: 'Já existe uma conta com este nome.' }, { status: 400 });
		}
	}

	const [conta] = await banco
		.update(financeAccount)
		.set({
			...(dados.name !== undefined && { name: dados.name }),
			...(dados.active !== undefined && { active: dados.active }),
			updatedAt: new Date()
		})
		.where(eq(financeAccount.id, atual.id))
		.returning();

	await banco.insert(auditLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'finance.account_updated',
		entity: 'finance_account',
		entityId: atual.id,
		before: { name: atual.name, active: atual.active },
		after: { name: conta?.name, active: conta?.active }
	});

	return json({ ok: true, conta });
};
