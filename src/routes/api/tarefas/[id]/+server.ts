import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { tarefa } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { notificarPessoa } from '$server/notificacoes/motor';
import {
	STATUS_TAREFA,
	podeGerenciarTarefa,
	podeVerTarefa,
	validarReferenciasTarefa
} from '$server/tarefas/regras';

/**
 * Edita uma tarefa (Onda 4).
 *
 * Quem gerencia (`responsibility.manage` no PG da tarefa) muda tudo. O
 * responsável só muda o status entre aberta e concluída — é ele quem diz que
 * fez. Ninguém apaga: cancelar guarda o registro.
 */

const schema = z
	.object({
		status: z.enum(STATUS_TAREFA),
		titulo: z.string().trim().min(3).max(200),
		descricao: z
			.string()
			.trim()
			.max(2000)
			.nullable()
			.transform((v) => v || null),
		responsavelId: z.string().uuid().nullable(),
		prazo: z
			.string()
			.regex(/^\d{4}-\d{2}-\d{2}$/)
			.nullable(),
		eventoId: z.string().uuid().nullable(),
		grupoId: z.string().uuid().nullable()
	})
	.partial()
	.strict();

export const PATCH = async ({ request, params, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;
	if (!isUuid(params.id)) return json({ erro: 'Identificador inválido.' }, { status: 400 });

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return json({ erro: 'Dados inválidos.' }, { status: 400 });
	const dados = parsed.data;

	const [atual] = await banco
		.select()
		.from(tarefa)
		.where(and(eq(tarefa.id, params.id), eq(tarefa.teamId, actor.teamId)))
		.limit(1);
	if (!atual || !podeVerTarefa(actor, atual)) {
		return json({ erro: 'Tarefa não encontrada.' }, { status: 404 });
	}

	const gerencia = podeGerenciarTarefa(actor, atual.groupId);
	const ehResponsavel =
		atual.responsavelPersonId === actor.personId &&
		can(actor, 'responsibility.view', { personId: actor.personId });

	const soStatus = Object.keys(dados).every((k) => k === 'status');
	const statusDoResponsavel =
		dados.status === undefined || dados.status === 'aberta' || dados.status === 'concluida';
	if (!gerencia && !(ehResponsavel && soStatus && statusDoResponsavel)) {
		return json({ erro: 'Sem permissão para alterar esta tarefa.' }, { status: 403 });
	}

	const mudaGrupo = dados.grupoId !== undefined && dados.grupoId !== atual.groupId;
	if (mudaGrupo && !podeGerenciarTarefa(actor, dados.grupoId ?? null)) {
		return json({ erro: 'Você não pode mover a tarefa para este subgrupo.' }, { status: 403 });
	}
	const erroRef = await validarReferenciasTarefa(banco, actor.teamId, {
		responsavelId: dados.responsavelId,
		eventoId: dados.eventoId,
		grupoId: mudaGrupo ? dados.grupoId : undefined
	});
	if (erroRef) return json({ erro: erroRef }, { status: 404 });

	const agora = new Date();
	const mudancas: Partial<typeof tarefa.$inferInsert> = {
		...(dados.titulo !== undefined && { titulo: dados.titulo }),
		...(dados.descricao !== undefined && { descricao: dados.descricao }),
		...(dados.responsavelId !== undefined && { responsavelPersonId: dados.responsavelId }),
		...(dados.prazo !== undefined && { prazo: dados.prazo }),
		...(dados.eventoId !== undefined && { eventId: dados.eventoId }),
		...(dados.grupoId !== undefined && { groupId: dados.grupoId })
	};
	if (dados.status !== undefined && dados.status !== atual.status) {
		mudancas.status = dados.status;
		mudancas.concluidaEm = dados.status === 'concluida' ? agora : null;
		mudancas.concluidaPorPersonId = dados.status === 'concluida' ? actor.personId : null;
	}
	if (Object.keys(mudancas).length === 0) return json({ ok: true, alterado: false });

	const [salva] = await banco
		.update(tarefa)
		.set({ ...mudancas, updatedAt: agora })
		.where(eq(tarefa.id, atual.id))
		.returning();

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'tarefa.atualizada',
		entity: 'tarefa',
		entityId: atual.id,
		before: { status: atual.status, responsavelPersonId: atual.responsavelPersonId },
		after: { campos: Object.keys(mudancas), status: salva!.status },
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	const novoResponsavel =
		dados.responsavelId && dados.responsavelId !== atual.responsavelPersonId
			? dados.responsavelId
			: null;
	if (novoResponsavel && novoResponsavel !== actor.personId) {
		await notificarPessoa(banco, {
			teamId: actor.teamId,
			personId: novoResponsavel,
			kind: 'escala',
			title: 'Nova tarefa para você',
			body: salva!.titulo,
			href: '/tarefas',
			dedupeKey: `tarefa:${atual.id}:atribuida:${novoResponsavel}`
		});
	}

	return json({
		ok: true,
		alterado: true,
		mensagem:
			mudancas.status === 'concluida'
				? 'Tarefa concluída.'
				: mudancas.status === 'aberta'
					? 'Tarefa reaberta.'
					: mudancas.status === 'cancelada'
						? 'Tarefa cancelada.'
						: 'Tarefa atualizada.'
	});
};
