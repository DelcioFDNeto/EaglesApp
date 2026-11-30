import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { journeyStage } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { chaveDoRotulo } from '$server/cadastro/campos';
import { estagioParaApi, listarEstagios } from '$server/pessoas/jornada';

/**
 * Estágios da jornada da equipe (ESCOPO §10) — Onda 3.
 *
 * GET  — qualquer pessoa da equipe com `person.view` (as telas mostram rótulo e cor).
 * POST — `settings.manage`: cria um estágio novo (ex.: "Participou do Outside").
 */

export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	const podeVer =
		can(actor, 'person.view') ||
		can(actor, 'person.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'person.view').length > 0;
	if (!podeVer) return json({ erro: 'Sem permissão.' }, { status: 403 });

	const estagios = await listarEstagios(banco, actor.teamId);
	return json({
		podeGerenciar: can(actor, 'settings.manage'),
		estagios: estagios.map(estagioParaApi)
	});
};

const cor = z
	.string()
	.trim()
	.regex(/^#[0-9A-Fa-f]{6}$/, 'Cor no formato #RRGGBB.');

const criarSchema = z
	.object({
		label: z.string().trim().min(2, 'Informe o nome do estágio.').max(60),
		description: z
			.string()
			.trim()
			.max(300)
			.nullable()
			.optional()
			.transform((v) => v || null),
		color: cor.default('#6B7280'),
		position: z.number().int().min(0).max(10_000).optional(),
		baseRole: z.enum(['visitante', 'membro']).default('visitante'),
		leaderOnly: z.boolean().default(false)
	})
	.strict();

export const POST = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'settings.manage')) {
		return json({ erro: 'Só a liderança configura os estágios da jornada.' }, { status: 403 });
	}

	const parsed = criarSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const dados = parsed.data;

	const existentes = await listarEstagios(banco, actor.teamId);
	const base = chaveDoRotulo(dados.label);
	let key = base;
	for (let i = 2; existentes.some((e) => e.key === key); i++) key = `${base.slice(0, 36)}_${i}`;

	const position = dados.position ?? Math.max(0, ...existentes.map((e) => e.position)) + 10;

	const [criado] = await banco
		.insert(journeyStage)
		.values({
			teamId: actor.teamId,
			key,
			label: dados.label,
			description: dados.description,
			color: dados.color,
			position,
			baseRole: dados.baseRole,
			// Estágio que dá acesso de membro é sempre decisão dos líderes.
			leaderOnly: dados.leaderOnly || dados.baseRole === 'membro',
			isSystem: false
		})
		.returning();
	if (!criado) return json({ erro: 'Não foi possível criar o estágio.' }, { status: 500 });

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'journey_stage.criado',
		entity: 'journey_stage',
		entityId: criado.id,
		after: { key, label: criado.label, baseRole: criado.baseRole, leaderOnly: criado.leaderOnly },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	const [api] = (await listarEstagios(banco, actor.teamId))
		.filter((e) => e.id === criado.id)
		.map(estagioParaApi);
	return json({ ok: true, estagio: api }, { status: 201 });
};
