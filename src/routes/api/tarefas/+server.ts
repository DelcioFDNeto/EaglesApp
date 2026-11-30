import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { tarefa } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { notificarPessoa } from '$server/notificacoes/motor';
import {
	STATUS_TAREFA,
	listarTarefas,
	podeGerenciarTarefa,
	validarReferenciasTarefa
} from '$server/tarefas/regras';

/**
 * Tarefas (itens de ação de reuniões) — Onda 4.
 *
 * GET  — tarefas visíveis: as que a pessoa gerencia, criou ou é responsável.
 *        `?status=aberta|concluida|cancelada|todas` e `?minhas=1`.
 * POST — cria uma tarefa, ou várias de uma vez (`tarefas: [...]`), como as
 *        extraídas de uma ata pelo assistente. `responsibility.manage` no PG
 *        da tarefa (sem PG, só o alcance global).
 */

export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	const podeVer =
		can(actor, 'responsibility.view', { personId: actor.personId }) ||
		can(actor, 'responsibility.view') ||
		groupsWhere(actor, 'responsibility.view').length > 0;
	if (!podeVer) return json({ erro: 'Sem permissão para ver tarefas.' }, { status: 403 });

	const statusParam = url.searchParams.get('status') ?? 'aberta';
	const status = (STATUS_TAREFA as readonly string[]).includes(statusParam)
		? (statusParam as (typeof STATUS_TAREFA)[number])
		: 'todas';

	const tarefas = await listarTarefas(banco, actor, {
		status,
		somenteMinhas: url.searchParams.get('minhas') === '1'
	});

	const global = can(actor, 'responsibility.manage');
	return json({
		podeCriar: global || groupsWhere(actor, 'responsibility.manage').length > 0,
		criaSemGrupo: global,
		gruposGerenciaveis: global ? null : groupsWhere(actor, 'responsibility.manage'),
		tarefas
	});
};

const dataSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Prazo no formato AAAA-MM-DD.')
	.nullable()
	.optional();

const itemSchema = z
	.object({
		titulo: z.string().trim().min(3, 'Descreva a tarefa.').max(200),
		descricao: z
			.string()
			.trim()
			.max(2000)
			.nullable()
			.optional()
			.transform((v) => v || null),
		responsavelId: z.string().uuid().nullable().optional(),
		prazo: dataSchema,
		eventoId: z.string().uuid().nullable().optional(),
		grupoId: z.string().uuid().nullable().optional()
	})
	.strict();

const postSchema = z.union([
	itemSchema.extend({ origem: z.enum(['ata', 'manual']).default('manual') }).strict(),
	z
		.object({
			origem: z.enum(['ata', 'manual']).default('ata'),
			tarefas: z.array(itemSchema).min(1).max(30)
		})
		.strict()
]);

export const POST = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	const parsed = postSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Dados inválidos.', campo: issue?.path.join('.') ?? null },
			{ status: 400 }
		);
	}
	const origem = parsed.data.origem;
	const itens = 'tarefas' in parsed.data ? parsed.data.tarefas : [parsed.data];

	for (const item of itens) {
		if (!podeGerenciarTarefa(actor, item.grupoId ?? null)) {
			return json(
				{
					erro: item.grupoId
						? 'Você não pode criar tarefas neste subgrupo.'
						: 'Escolha o subgrupo da tarefa.'
				},
				{ status: 403 }
			);
		}
		const erro = await validarReferenciasTarefa(banco, actor.teamId, {
			responsavelId: item.responsavelId,
			eventoId: item.eventoId,
			grupoId: item.grupoId
		});
		if (erro) return json({ erro }, { status: 404 });
	}

	const criadas = await banco
		.insert(tarefa)
		.values(
			itens.map((i) => ({
				teamId: actor.teamId,
				titulo: i.titulo,
				descricao: i.descricao ?? null,
				responsavelPersonId: i.responsavelId ?? null,
				prazo: i.prazo ?? null,
				eventId: i.eventoId ?? null,
				groupId: i.grupoId ?? null,
				origem,
				criadoPorPersonId: actor.personId
			}))
		)
		.returning();

	for (const t of criadas) {
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'tarefa.criada',
			entity: 'tarefa',
			entityId: t.id,
			after: {
				titulo: t.titulo,
				origem: t.origem,
				responsavelPersonId: t.responsavelPersonId,
				prazo: t.prazo,
				groupId: t.groupId
			},
			ip: getClientAddress(),
			userAgent: request.headers.get('user-agent')
		});
		// Quem recebe a tarefa fica sabendo (melhor esforço; respeita preferências).
		if (t.responsavelPersonId && t.responsavelPersonId !== actor.personId) {
			await notificarPessoa(banco, {
				teamId: actor.teamId,
				personId: t.responsavelPersonId,
				kind: 'escala',
				title: 'Nova tarefa para você',
				body: t.prazo ? `${t.titulo} — prazo ${t.prazo.split('-').reverse().join('/')}` : t.titulo,
				href: '/tarefas',
				dedupeKey: `tarefa:${t.id}:atribuida`
			});
		}
	}

	return json(
		{
			ok: true,
			tarefas: criadas.map((t) => ({ id: t.id, titulo: t.titulo })),
			mensagem: criadas.length === 1 ? 'Tarefa criada.' : `${criadas.length} tarefas criadas.`
		},
		{ status: 201 }
	);
};
