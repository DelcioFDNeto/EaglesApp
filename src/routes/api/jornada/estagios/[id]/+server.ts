import { json } from '@sveltejs/kit';
import { and, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { journeyStage, person, personProfile } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { estagioParaApi, listarEstagios } from '$server/pessoas/jornada';

/**
 * Edita um estágio da jornada (`settings.manage`) — Onda 3.
 *
 * Estágio de sistema (visitante, recorrente, membro): muda só rótulo,
 * descrição, cor e ordem. A chave e o papel base dele sustentam o acesso.
 * Estágio criado pela liderança: também papel base e "só líderes" — o papel
 * base só enquanto ninguém estiver nele (senão o acesso dessas pessoas
 * ficaria fora de sincronia) — e pode ser arquivado se estiver vazio.
 */

const schema = z
	.object({
		label: z.string().trim().min(2).max(60).optional(),
		description: z
			.string()
			.trim()
			.max(300)
			.nullable()
			.optional()
			.transform((v) => (v === undefined ? undefined : v || null)),
		color: z
			.string()
			.trim()
			.regex(/^#[0-9A-Fa-f]{6}$/, 'Cor no formato #RRGGBB.')
			.optional(),
		position: z.number().int().min(0).max(10_000).optional(),
		baseRole: z.enum(['visitante', 'membro']).optional(),
		leaderOnly: z.boolean().optional(),
		arquivado: z.boolean().optional()
	})
	.strict();

export const PATCH = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'settings.manage')) {
		return json({ erro: 'Só a liderança configura os estágios da jornada.' }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const dados = parsed.data;

	const [atual] = await banco
		.select()
		.from(journeyStage)
		.where(and(eq(journeyStage.id, params.id), eq(journeyStage.teamId, actor.teamId)))
		.limit(1);
	if (!atual) return json({ erro: 'Estágio não encontrado.' }, { status: 404 });

	if (
		atual.isSystem &&
		(dados.baseRole !== undefined ||
			dados.leaderOnly !== undefined ||
			dados.arquivado !== undefined)
	) {
		return json(
			{
				erro: 'Estágios de sistema mudam só nome, descrição, cor e ordem — o acesso depende deles.'
			},
			{ status: 400 }
		);
	}

	const [ocupacao] = await banco
		.select({ total: count() })
		.from(personProfile)
		.innerJoin(person, eq(person.id, personProfile.personId))
		.where(and(eq(person.teamId, actor.teamId), eq(personProfile.status, atual.key)));
	const pessoasNoEstagio = Number(ocupacao?.total ?? 0);

	if (dados.baseRole !== undefined && dados.baseRole !== atual.baseRole && pessoasNoEstagio > 0) {
		return json(
			{
				erro: `Há ${pessoasNoEstagio} pessoa(s) neste estágio. Mova-as antes de mudar o acesso que ele dá.`
			},
			{ status: 409 }
		);
	}
	if (dados.arquivado === true && !atual.archivedAt && pessoasNoEstagio > 0) {
		return json(
			{
				erro: `Há ${pessoasNoEstagio} pessoa(s) neste estágio. Mova-as antes de arquivá-lo.`
			},
			{ status: 409 }
		);
	}

	const baseRole = dados.baseRole ?? atual.baseRole;
	const mudancas: Partial<typeof journeyStage.$inferInsert> = {
		...(dados.label !== undefined && { label: dados.label }),
		...(dados.description !== undefined && { description: dados.description }),
		...(dados.color !== undefined && { color: dados.color }),
		...(dados.position !== undefined && { position: dados.position }),
		...(dados.baseRole !== undefined && { baseRole: dados.baseRole }),
		...(dados.leaderOnly !== undefined && { leaderOnly: dados.leaderOnly }),
		...(dados.arquivado !== undefined && { archivedAt: dados.arquivado ? new Date() : null })
	};
	// Estágio que dá acesso de membro é sempre decisão dos líderes.
	if (!atual.isSystem && baseRole === 'membro') mudancas.leaderOnly = true;

	if (Object.keys(mudancas).length === 0) {
		return json({ ok: true, alterado: false });
	}

	await banco
		.update(journeyStage)
		.set({ ...mudancas, updatedAt: new Date() })
		.where(eq(journeyStage.id, atual.id));

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'journey_stage.atualizado',
		entity: 'journey_stage',
		entityId: atual.id,
		before: {
			label: atual.label,
			baseRole: atual.baseRole,
			leaderOnly: atual.leaderOnly,
			arquivado: atual.archivedAt !== null
		},
		after: { key: atual.key, campos: Object.keys(mudancas) },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	const [api] = (await listarEstagios(banco, actor.teamId))
		.filter((e) => e.id === atual.id)
		.map(estagioParaApi);
	return json({ ok: true, alterado: true, estagio: api });
};
