import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '$server/db';
import { auditLog, financeCategory, financeContributor } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import {
	configContribuicaoSchema,
	lerConfigContribuicao,
	salvarConfigContribuicao
} from '$server/financeiro/config-contribuicao';
import { semearContribuintes } from '$server/financeiro/contribuicoes';

/** A configuração da contribuição mensal (`null` enquanto não foi ligada). */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	const veAlgo =
		can(actor, 'finance.view_all') ||
		can(actor, 'finance.view_group') ||
		groupsWhere(actor, 'finance.view_group').length > 0 ||
		can(actor, 'finance.view_own', { personId: actor.personId });
	if (!veAlgo) {
		return json({ erro: 'Sem permissão para acessar dados financeiros.' }, { status: 403 });
	}
	return json({ config: await lerConfigContribuicao(banco, actor.teamId) });
};

/**
 * Liga (ou muda) a contribuição mensal: a categoria e o mês de início geral. Na
 * primeira vez de uma categoria, a lista começa com líderes e conselheiros.
 */
export const PUT = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'finance.approve') && !can(actor, 'settings.manage')) {
		return json(
			{ erro: 'Só quem gerencia o financeiro liga a contribuição mensal.' },
			{ status: 403 }
		);
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}
	const resultado = configContribuicaoSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}
	const config = resultado.data;

	const [categoria] = await banco
		.select()
		.from(financeCategory)
		.where(
			and(eq(financeCategory.id, config.categoriaId), eq(financeCategory.teamId, actor.teamId))
		)
		.limit(1);
	if (
		!categoria ||
		categoria.kind !== 'entrada' ||
		!categoria.active ||
		categoria.isDonation ||
		categoria.systemKind
	) {
		return json({ erro: 'Escolha uma categoria de entrada que não seja doação.' }, { status: 400 });
	}

	const anterior = await lerConfigContribuicao(banco, actor.teamId);
	const incluidos = await banco.transaction(async (tx) => {
		await salvarConfigContribuicao(tx, actor.teamId, config, actor.personId);
		const [algum] = await tx
			.select({ id: financeContributor.id })
			.from(financeContributor)
			.where(
				and(
					eq(financeContributor.teamId, actor.teamId),
					eq(financeContributor.categoryId, config.categoriaId)
				)
			)
			.limit(1);
		const novos = algum
			? 0
			: await semearContribuintes(
					tx,
					actor.teamId,
					config.categoriaId,
					config.inicio,
					actor.personId
				);
		await tx.insert(auditLog).values({
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'finance.contribution_config_updated',
			entity: 'setting',
			entityId: null,
			before: anterior,
			after: { ...config, incluidos: novos }
		});
		return novos;
	});

	return json({ ok: true, config, incluidos });
};
