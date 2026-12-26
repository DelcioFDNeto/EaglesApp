import { json } from '@sveltejs/kit';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import {
	announcement,
	auditLog,
	event as eventTable,
	group as groupTable,
	groupMember,
	person as personTable,
	personProfile,
	role as roleTable
} from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { notificarAnuncioPublicado } from '$server/notificacoes/motor';
import { enfileirarAvisoNoWhatsapp } from '$server/whatsapp/avisos';
import { anuncioVisivel } from '$server/comunicacao/publico';
import { PAPEL_MASTER } from '$server/policy/roles';
import { listarEstagios } from '$server/pessoas/jornada';

const criarAnuncioSchema = z.object({
	title: z.string().trim().min(1).max(160),
	body: z.string().trim().min(1).max(4000),
	audienceScope: z.enum(['all', 'group', 'status', 'role']).default('all'),
	groupId: z.string().uuid().optional().nullable(),
	// Estágio da jornada (configurável) ou valor legado (`conselheiro`, `lider`).
	targetStatus: z.string().trim().min(1).max(40).optional().nullable(),
	// Papel RBAC alvo quando audienceScope = 'role' (Onda 3).
	targetRoleKey: z.string().trim().min(1).max(60).optional().nullable(),
	eventId: z.string().uuid().optional().nullable(),
	publicarAgora: z.boolean().default(false),
	enviarWhatsapp: z.boolean().optional().default(false)
});

/**
 * Lista anúncios visíveis para a pessoa autenticada (RF-09.2).
 * Membros veem apenas publicados direcionados a 'all', ao seu grupo, ao seu
 * status ou a um papel que tenham. Líderes e conselheiros também veem
 * rascunhos no seu escopo. Regra em `$server/comunicacao/publico`.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const podeLer =
		can(actor, 'event.view', { personId: actor.personId }) ||
		can(actor, 'person.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'announcement.create').length > 0;
	if (!podeLer) {
		return json({ erro: 'Sem permissão para ver avisos.' }, { status: 403 });
	}

	const podeCriarGlobal = can(actor, 'announcement.create');
	const gruposGerenciados = groupsWhere(actor, 'announcement.create');
	const podeCriar = podeCriarGlobal || gruposGerenciados.length > 0;
	const podePublicar =
		can(actor, 'announcement.send') || groupsWhere(actor, 'announcement.send').length > 0;

	const [vinculoGrupo] = await banco
		.select({ groupId: groupMember.groupId })
		.from(groupMember)
		.where(eq(groupMember.personId, actor.personId))
		.limit(1);

	const [perfil] = await banco
		.select({ status: personProfile.status })
		.from(personProfile)
		.where(eq(personProfile.personId, actor.personId))
		.limit(1);

	const meuGrupoId = vinculoGrupo?.groupId ?? null;
	const meuStatus = perfil?.status ?? 'visitante';

	// Primeiro o público, depois os 50 mais novos. Ao contrário, os avisos dos outros tomavam o
	// lugar dos da pessoa. O texto só é lido para os que vão aparecer.
	const maisNovos = [desc(announcement.publishedAt), desc(announcement.createdAt)];
	const publicos = await banco
		.select({
			id: announcement.id,
			status: announcement.status,
			audienceScope: announcement.audienceScope,
			groupId: announcement.groupId,
			targetStatus: announcement.targetStatus,
			targetRoleKey: announcement.targetRoleKey,
			authorPersonId: announcement.authorPersonId
		})
		.from(announcement)
		.where(eq(announcement.teamId, actor.teamId))
		.orderBy(...maisNovos);
	const leitor = { actor, meuGrupoId, meuStatus, podeCriarGlobal, gruposGerenciados };
	const visiveis = publicos.filter((a) => anuncioVisivel(a, leitor)).slice(0, 50);

	const anuncios = await banco
		.select({
			id: announcement.id,
			title: announcement.title,
			body: announcement.body,
			audienceScope: announcement.audienceScope,
			groupId: announcement.groupId,
			groupName: groupTable.name,
			targetStatus: announcement.targetStatus,
			targetRoleKey: announcement.targetRoleKey,
			eventId: announcement.eventId,
			eventTitle: eventTable.title,
			status: announcement.status,
			authorPersonId: announcement.authorPersonId,
			authorName: personTable.fullName,
			publishedAt: announcement.publishedAt,
			createdAt: announcement.createdAt
		})
		.from(announcement)
		.innerJoin(personTable, eq(personTable.id, announcement.authorPersonId))
		.leftJoin(groupTable, eq(groupTable.id, announcement.groupId))
		.leftJoin(eventTable, eq(eventTable.id, announcement.eventId))
		.where(
			inArray(
				announcement.id,
				visiveis.map((a) => a.id)
			)
		)
		.orderBy(...maisNovos);

	// Opções de público para quem cria: papéis (sem o Master) e estágios.
	const [papeis, estagios] = podeCriar
		? await Promise.all([
				banco
					.select({ key: roleTable.key, nome: roleTable.name })
					.from(roleTable)
					.where(eq(roleTable.teamId, actor.teamId))
					.orderBy(roleTable.name),
				listarEstagios(banco, actor.teamId)
			])
		: [[], []];

	return json({
		podeCriar,
		podePublicar,
		// Avisos por papel são globais: só quem cria avisos sem escopo de grupo.
		podeDirecionarPorPapel: podeCriarGlobal,
		papeisAlvo: papeis.filter((p) => p.key !== PAPEL_MASTER),
		estagiosAlvo: estagios.filter((e) => !e.archivedAt).map((e) => ({ key: e.key, nome: e.label })),
		anuncios
	});
};

/**
 * Cria um anúncio interno (rascunho ou já publicado).
 * Exige `announcement.create` (e `announcement.send` se `publicarAgora = true`).
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = criarAnuncioSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const dados = resultado.data;

	if (dados.audienceScope === 'group' && !dados.groupId) {
		return json({ erro: 'Selecione o subgrupo de destino para este aviso.' }, { status: 400 });
	}
	if (dados.audienceScope === 'status' && !dados.targetStatus) {
		return json({ erro: 'Selecione o status de destino para este aviso.' }, { status: 400 });
	}
	if (dados.audienceScope === 'role' && !dados.targetRoleKey) {
		return json({ erro: 'Selecione o papel de destino para este aviso.' }, { status: 400 });
	}

	const contextoEscopo = { groupId: dados.audienceScope === 'group' ? dados.groupId : null };

	if (!can(actor, 'announcement.create', contextoEscopo)) {
		return json(
			{ erro: 'Você não tem permissão para criar avisos para este público.' },
			{ status: 403 }
		);
	}

	if (dados.publicarAgora && !can(actor, 'announcement.send', contextoEscopo)) {
		return json(
			{ erro: 'Você não tem permissão para publicar avisos para este público.' },
			{ status: 403 }
		);
	}

	if (dados.groupId) {
		const [grupo] = await banco
			.select({ id: groupTable.id })
			.from(groupTable)
			.where(and(eq(groupTable.id, dados.groupId), eq(groupTable.teamId, actor.teamId)))
			.limit(1);
		if (!grupo) {
			return json({ erro: 'Subgrupo não encontrado.' }, { status: 404 });
		}
	}

	if (dados.audienceScope === 'role') {
		// Papel alvo precisa existir na equipe; o Master não é público de aviso.
		const [papel] = await banco
			.select({ id: roleTable.id })
			.from(roleTable)
			.where(and(eq(roleTable.teamId, actor.teamId), eq(roleTable.key, dados.targetRoleKey!)))
			.limit(1);
		if (!papel || dados.targetRoleKey === PAPEL_MASTER) {
			return json({ erro: 'Papel de destino não encontrado.' }, { status: 404 });
		}
	}

	if (dados.audienceScope === 'status') {
		const estagios = await listarEstagios(banco, actor.teamId);
		const legados = ['conselheiro', 'lider'];
		if (
			!estagios.some((e) => e.key === dados.targetStatus) &&
			!legados.includes(dados.targetStatus!)
		) {
			return json({ erro: 'Estágio de destino não encontrado.' }, { status: 404 });
		}
	}

	if (dados.eventId) {
		const [ev] = await banco
			.select({ id: eventTable.id })
			.from(eventTable)
			.where(and(eq(eventTable.id, dados.eventId), eq(eventTable.teamId, actor.teamId)))
			.limit(1);
		if (!ev) {
			return json({ erro: 'Evento não encontrado.' }, { status: 404 });
		}
	}

	const agora = new Date();
	const [criado] = await banco
		.insert(announcement)
		.values({
			teamId: actor.teamId,
			title: dados.title,
			body: dados.body,
			audienceScope: dados.audienceScope,
			groupId: dados.audienceScope === 'group' ? (dados.groupId ?? null) : null,
			targetStatus: dados.audienceScope === 'status' ? (dados.targetStatus ?? null) : null,
			targetRoleKey: dados.audienceScope === 'role' ? (dados.targetRoleKey ?? null) : null,
			eventId: dados.eventId ?? null,
			status: dados.publicarAgora ? 'published' : 'draft',
			authorPersonId: actor.personId,
			publishedAt: dados.publicarAgora ? agora : null
		})
		.returning();

	if (!criado) {
		return json({ erro: 'Não foi possível criar o aviso.' }, { status: 500 });
	}

	let whatsappResultado: Awaited<ReturnType<typeof enfileirarAvisoNoWhatsapp>> | null = null;

	if (dados.publicarAgora) {
		await banco.insert(auditLog).values({
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'announcement.published',
			entity: 'announcement',
			entityId: criado.id,
			after: { title: criado.title, audienceScope: criado.audienceScope }
		});

		try {
			await notificarAnuncioPublicado(banco, criado, agora);
		} catch {
			// Melhor esforço: falha de notificação nunca cancela o anúncio publicado.
		}

		if (dados.enviarWhatsapp) {
			try {
				whatsappResultado = await enfileirarAvisoNoWhatsapp(banco, {
					teamId: actor.teamId,
					anuncio: criado,
					actorPersonId: actor.personId
				});
			} catch {
				// Melhor esforço: falha no WhatsApp nunca cancela o anúncio publicado.
			}
		}
	}

	return json({ ok: true, anuncio: criado, whatsappResultado }, { status: 201 });
};
