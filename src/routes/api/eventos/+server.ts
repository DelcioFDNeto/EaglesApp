import { json } from '@sveltejs/kit';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { event, eventSeries, eventType, group } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import {
	eventoEncerrado,
	opcoesRsvpSchema,
	ordemDeAgenda,
	validarPeriodo,
	validarReferencias
} from '$server/eventos/regras';
import {
	PUBLICO_PADRAO,
	filtroVisibilidadeEventos,
	normalizarPublico,
	publicoSchema,
	salvarPublico,
	validarPublico
} from '$server/eventos/publico';
import { FREQUENCIAS, MAX_DIAS_SERIE, dataLocal, estenderSerie } from '$server/eventos/recorrencia';
import { MAX_LOCAL_URL, validarUrlLocal } from '$shared/local-evento';

const locationUrlSchema = z
	.string()
	.trim()
	.max(MAX_LOCAL_URL)
	.refine((v) => v === '' || validarUrlLocal(v) !== null, 'Informe um link válido (https://…).');

const criarEventoSchema = z.object({
	eventTypeId: z.string().uuid(),
	title: z.string().trim().min(1).max(200),
	description: z.string().trim().max(2000).optional(),
	startsAt: z.string().datetime(),
	endsAt: z.string().datetime().optional(),
	location: z.string().trim().max(200).optional(),
	locationUrl: locationUrlSchema.nullable().optional(),
	responsiblePersonId: z.string().uuid().nullable().optional(),
	groupId: z.string().uuid().optional(),
	/** Público-alvo (RF-05.5). Sem o campo, o evento é para a equipe toda. */
	audience: publicoSchema.optional(),
	rsvpEnabled: z.boolean().default(true),
	rsvpOptions: opcoesRsvpSchema.optional(),
	/**
	 * Repetição (Onda 4). Sem `ate`, a série não tem fim: as ocorrências são
	 * criadas numa janela de 90 dias e a manutenção vai estendendo.
	 */
	recorrencia: z
		.object({
			frequencia: z.enum(FREQUENCIAS),
			ate: z
				.string()
				.regex(/^\d{4}-\d{2}-\d{2}$/, 'Data final no formato AAAA-MM-DD.')
				.nullable()
				.optional()
		})
		.optional()
		.nullable()
});

/**
 * Lista eventos da equipe da pessoa autenticada, em ordem de agenda: o próximo
 * encontro vem primeiro e os que já passaram ficam no fim.
 */
export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const podeVer =
		can(actor, 'event.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'event.view').length > 0;
	if (!podeVer) {
		return json({ erro: 'Sem permissão para ver eventos.' }, { status: 403 });
	}

	const tipo = url.searchParams.get('tipo');
	const grupoId = url.searchParams.get('grupo');

	const where = [eq(event.teamId, actor.teamId)];
	if (tipo && isUuid(tipo)) where.push(eq(event.eventTypeId, tipo));
	if (grupoId && isUuid(grupoId)) where.push(eq(event.groupId, grupoId));

	// Público-alvo (RF-05.5): quem não é do público não vê o evento na lista.
	const visibilidade = await filtroVisibilidadeEventos(banco, actor);
	if (visibilidade) where.push(visibilidade);

	const linhas = await banco
		.select({
			id: event.id,
			title: event.title,
			description: event.description,
			startsAt: event.startsAt,
			endsAt: event.endsAt,
			location: event.location,
			locationUrl: event.locationUrl,
			status: event.status,
			cancelReason: event.cancelReason,
			rsvpEnabled: event.rsvpEnabled,
			rsvpOptions: event.rsvpOptions,
			eventTypeId: event.eventTypeId,
			groupId: event.groupId,
			audienceScope: event.audienceScope,
			responsiblePersonId: event.responsiblePersonId,
			seriesId: event.seriesId,
			createdAt: event.createdAt
		})
		.from(event)
		.where(and(...where))
		.orderBy(asc(event.startsAt));
	const agora = new Date();
	const eventos = ordemDeAgenda(
		linhas.map((e) => ({ ...e, encerrado: eventoEncerrado(e, agora) }))
	);

	const [tiposRaw, gruposRaw] = await Promise.all([
		banco
			.select({
				id: eventType.id,
				name: eventType.name,
				slug: eventType.slug,
				color: eventType.color,
				active: eventType.active
			})
			.from(eventType)
			.where(eq(eventType.teamId, actor.teamId))
			.orderBy(asc(eventType.name)),
		banco
			.select({ id: group.id, name: group.name })
			.from(group)
			.where(eq(group.teamId, actor.teamId))
	]);

	const tipos = [...tiposRaw].sort((a, b) =>
		a.slug === 'pg' ? -1 : b.slug === 'pg' ? 1 : a.name.localeCompare(b.name, 'pt-BR')
	);
	const tiposMap = new Map(tipos.map((t) => [t.id, t]));
	const gruposMap = new Map(gruposRaw.map((g) => [g.id, g.name]));

	return json({
		podeCriar: can(actor, 'event.manage') || groupsWhere(actor, 'event.manage').length > 0,
		tipos: tipos.filter((t) => t.active || eventos.some((e) => e.eventTypeId === t.id)),
		eventos: eventos.map((e) => ({
			id: e.id,
			title: e.title,
			description: e.description,
			startsAt: e.startsAt,
			endsAt: e.endsAt,
			location: e.location,
			locationUrl: e.locationUrl,
			status: e.status,
			encerrado: e.encerrado,
			cancelReason: e.cancelReason,
			rsvpEnabled: e.rsvpEnabled,
			rsvpOptions: e.rsvpOptions,
			eventType: tiposMap.get(e.eventTypeId) ?? null,
			groupId: e.groupId,
			groupName: e.groupId ? (gruposMap.get(e.groupId) ?? null) : null,
			audienceScope: e.audienceScope,
			responsiblePersonId: e.responsiblePersonId,
			seriesId: e.seriesId,
			createdAt: e.createdAt
		}))
	});
};

/**
 * Cria um novo evento. Exige `event.manage` (global ou no escopo do grupo do evento).
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = criarEventoSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const { actor } = auth;
	const { groupId, eventTypeId, startsAt, endsAt } = resultado.data;

	if (!can(actor, 'event.manage', { groupId: groupId ?? null })) {
		return json(
			{ erro: 'Apenas líderes e conselheiros autorizados podem criar eventos.' },
			{ status: 403 }
		);
	}

	const inicio = new Date(startsAt);
	const fim = endsAt ? new Date(endsAt) : null;
	// Responsável geral é opcional em todos os tipos de evento (padrão: sem responsável).
	const responsavel = resultado.data.responsiblePersonId ?? null;
	/**
	 * Sem público explícito, evento com PG anfitrião vale para aquele PG —
	 * é o comportamento anterior à RF-05.5 e evita abrir um encontro de PG
	 * para a equipe inteira por acidente.
	 */
	const publico = normalizarPublico(
		resultado.data.audience ?? (groupId ? { scope: 'groups', groupIds: [groupId] } : PUBLICO_PADRAO)
	);
	const erroRegra =
		validarPeriodo(inicio, fim) ??
		(await validarReferencias(banco, actor.teamId, {
			eventTypeId,
			exigirTipoAtivo: true,
			groupId: groupId ?? null,
			responsiblePersonId: responsavel
		})) ??
		(await validarPublico(banco, actor.teamId, publico));
	if (erroRegra) {
		return json({ erro: erroRegra.erro }, { status: erroRegra.status });
	}

	const recorrencia = resultado.data.recorrencia ?? null;
	if (recorrencia?.ate) {
		const primeiroDia = dataLocal(inicio);
		const limite = dataLocal(new Date(inicio.getTime() + MAX_DIAS_SERIE * 86_400_000));
		if (recorrencia.ate < primeiroDia) {
			return json(
				{ erro: 'A data final da repetição deve ser depois do primeiro encontro.' },
				{ status: 400 }
			);
		}
		if (recorrencia.ate > limite) {
			return json({ erro: 'Uma série pode durar no máximo 2 anos.' }, { status: 400 });
		}
	}

	const [serie] = recorrencia
		? await banco
				.insert(eventSeries)
				.values({
					teamId: actor.teamId,
					frequency: recorrencia.frequencia,
					untilDate: recorrencia.ate ?? null,
					createdByPersonId: actor.personId
				})
				.returning({ id: eventSeries.id })
		: [];

	const novoEvento = await banco.transaction(async (tx) => {
		const [criado] = await tx
			.insert(event)
			.values({
				teamId: actor.teamId,
				eventTypeId,
				title: resultado.data.title,
				description: resultado.data.description || null,
				startsAt: inicio,
				endsAt: fim,
				location: resultado.data.location || null,
				locationUrl: validarUrlLocal(resultado.data.locationUrl) ?? null,
				responsiblePersonId: responsavel,
				groupId: groupId ?? null,
				audienceScope: publico.scope,
				rsvpEnabled: resultado.data.rsvpEnabled,
				...(resultado.data.rsvpOptions ? { rsvpOptions: resultado.data.rsvpOptions } : {}),
				...(serie ? { seriesId: serie.id, seriesIndex: 0 } : {})
			})
			.returning();

		if (criado) await salvarPublico(tx, criado.id, publico);
		return criado;
	});

	if (!novoEvento) {
		return json({ erro: 'Não foi possível criar o evento.' }, { status: 500 });
	}

	// As demais ocorrências nascem copiando a primeira.
	const ocorrencias = serie ? 1 + (await estenderSerie(banco, serie.id)) : 1;

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'event.criado',
		entity: 'event',
		entityId: novoEvento.id,
		after: {
			title: novoEvento.title,
			startsAt: novoEvento.startsAt,
			groupId: novoEvento.groupId,
			eventTypeId: novoEvento.eventTypeId,
			audienceScope: novoEvento.audienceScope,
			...(serie && {
				serie: { id: serie.id, frequencia: recorrencia!.frequencia, ate: recorrencia!.ate ?? null },
				ocorrencias
			})
		}
	});

	return json(
		{
			ok: true,
			evento: {
				id: novoEvento.id,
				title: novoEvento.title,
				startsAt: novoEvento.startsAt,
				endsAt: novoEvento.endsAt,
				location: novoEvento.location,
				locationUrl: novoEvento.locationUrl,
				status: novoEvento.status,
				rsvpEnabled: novoEvento.rsvpEnabled,
				rsvpOptions: novoEvento.rsvpOptions,
				audienceScope: novoEvento.audienceScope,
				seriesId: novoEvento.seriesId,
				createdAt: novoEvento.createdAt
			},
			serie: serie ? { id: serie.id, ocorrencias } : null,
			mensagem: serie
				? `Encontro criado com ${ocorrencias} ocorrência(s) na agenda.`
				: 'Encontro criado.'
		},
		{ status: 201 }
	);
};
