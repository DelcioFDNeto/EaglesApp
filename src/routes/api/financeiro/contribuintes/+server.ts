import { json } from '@sveltejs/kit';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { auditLog, financeContributor, person } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { naoEhMaster } from '$server/lideranca/regras';
import { lerConfigContribuicao } from '$server/financeiro/config-contribuicao';
import { ehMes, mesDe } from '$shared/financeiro/meses';

const incluirSchema = z
	.object({
		personId: z.string().uuid(),
		inicio: z.string().refine(ehMes, 'Informe o mês no formato AAAA-MM.').optional()
	})
	.strict();

/**
 * Põe uma pessoa na lista de contribuintes, a partir de `inicio` (o padrão é o mês
 * atual). Quem tinha saído volta: a mesma linha, com o novo início e sem fim.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'finance.approve') && !can(actor, 'settings.manage')) {
		return json(
			{ erro: 'Só quem gerencia o financeiro mexe na lista de contribuintes.' },
			{ status: 403 }
		);
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}
	const resultado = incluirSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}
	const dados = resultado.data;

	const config = await lerConfigContribuicao(banco, actor.teamId);
	if (!config) {
		return json({ erro: 'Ligue a contribuição mensal nos Ajustes primeiro.' }, { status: 409 });
	}

	const [pessoa] = await banco
		.select({ id: person.id })
		.from(person)
		.where(
			and(
				eq(person.id, dados.personId),
				eq(person.teamId, actor.teamId),
				isNull(person.deletedAt),
				naoEhMaster(person.id)
			)
		)
		.limit(1);
	if (!pessoa) return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });

	const inicio = dados.inicio ?? mesDe(new Date());
	const [existente] = await banco
		.select()
		.from(financeContributor)
		.where(
			and(
				eq(financeContributor.teamId, actor.teamId),
				eq(financeContributor.personId, pessoa.id),
				eq(financeContributor.categoryId, config.categoriaId)
			)
		)
		.limit(1);
	if (existente && existente.endMonth === null) {
		return json({ erro: 'Esta pessoa já está na lista.' }, { status: 409 });
	}

	const [contribuinte] = existente
		? await banco
				.update(financeContributor)
				.set({ startMonth: inicio, endMonth: null, updatedAt: new Date() })
				.where(eq(financeContributor.id, existente.id))
				.returning()
		: await banco
				.insert(financeContributor)
				.values({
					teamId: actor.teamId,
					personId: pessoa.id,
					categoryId: config.categoriaId,
					startMonth: inicio,
					createdByPersonId: actor.personId
				})
				.returning();

	await banco.insert(auditLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'finance.contributor_added',
		entity: 'finance_contributor',
		entityId: contribuinte?.id ?? null,
		before: existente ? { startMonth: existente.startMonth, endMonth: existente.endMonth } : null,
		after: { personId: pessoa.id, startMonth: inicio }
	});

	return json({ ok: true, contribuinte }, { status: existente ? 200 : 201 });
};
