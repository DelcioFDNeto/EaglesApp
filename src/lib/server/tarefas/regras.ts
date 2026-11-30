import { and, asc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '$server/db';
import { event, group, person, tarefa } from '$server/db/schema';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import { naoEhMaster } from '$server/lideranca/regras';

/**
 * Tarefas — itens de ação de reuniões (ESCOPO §20, Onda 4).
 *
 * Quem gerencia é quem gerencia responsabilidades (`responsibility.manage`):
 * o líder em tudo; o conselheiro nas tarefas do próprio PG. Tarefa sem PG é
 * da equipe toda, então só o alcance global mexe nela.
 *
 * Quem vê: quem gerencia (no mesmo alcance), quem criou e o responsável.
 * O responsável pode marcar a própria tarefa como concluída — e só isso.
 */

export const STATUS_TAREFA = ['aberta', 'concluida', 'cancelada'] as const;
export type StatusTarefa = (typeof STATUS_TAREFA)[number];

export type LinhaTarefa = typeof tarefa.$inferSelect;

export function podeGerenciarTarefa(actor: Actor, groupId: string | null): boolean {
	return can(actor, 'responsibility.manage', { groupId });
}

export function podeVerTarefa(actor: Actor, t: LinhaTarefa): boolean {
	return (
		podeGerenciarTarefa(actor, t.groupId) ||
		t.responsavelPersonId === actor.personId ||
		t.criadoPorPersonId === actor.personId
	);
}

/** Condição SQL com as tarefas que o ator pode ver (mesma regra de `podeVerTarefa`). */
export function filtroVisiveis(actor: Actor): SQL {
	const base = eq(tarefa.teamId, actor.teamId);
	if (can(actor, 'responsibility.manage')) return base;

	const grupos = groupsWhere(actor, 'responsibility.manage');
	const alcance = [
		eq(tarefa.responsavelPersonId, actor.personId),
		eq(tarefa.criadoPorPersonId, actor.personId),
		...(grupos.length > 0 ? [inArray(tarefa.groupId, grupos)] : [])
	];
	return and(base, or(...alcance))!;
}

/** Confere que responsável, encontro e PG existem nesta equipe. Devolve o erro, ou null. */
export async function validarReferenciasTarefa(
	banco: Database,
	teamId: string,
	refs: { responsavelId?: string | null; eventoId?: string | null; grupoId?: string | null }
): Promise<string | null> {
	if (refs.responsavelId) {
		const [p] = await banco
			.select({ id: person.id })
			.from(person)
			.where(
				and(
					eq(person.id, refs.responsavelId),
					eq(person.teamId, teamId),
					isNull(person.deletedAt),
					naoEhMaster(person.id)
				)
			)
			.limit(1);
		if (!p) return 'Responsável não encontrado.';
	}
	if (refs.eventoId) {
		const [e] = await banco
			.select({ id: event.id })
			.from(event)
			.where(and(eq(event.id, refs.eventoId), eq(event.teamId, teamId)))
			.limit(1);
		if (!e) return 'Encontro não encontrado.';
	}
	if (refs.grupoId) {
		const [g] = await banco
			.select({ id: group.id })
			.from(group)
			.where(and(eq(group.id, refs.grupoId), eq(group.teamId, teamId), isNull(group.archivedAt)))
			.limit(1);
		if (!g) return 'Subgrupo não encontrado ou arquivado.';
	}
	return null;
}

/** Lista para a tela, com nomes. Abertas primeiro, por prazo (sem prazo por último). */
export async function listarTarefas(
	banco: Database,
	actor: Actor,
	filtro: { status?: StatusTarefa | 'todas'; somenteMinhas?: boolean } = {}
) {
	const condicoes = [filtroVisiveis(actor)];
	if (filtro.status && filtro.status !== 'todas') condicoes.push(eq(tarefa.status, filtro.status));
	if (filtro.somenteMinhas) condicoes.push(eq(tarefa.responsavelPersonId, actor.personId));

	const linhas = await banco
		.select({
			t: tarefa,
			responsavelNome: person.fullName,
			eventoTitulo: event.title,
			grupoNome: group.name
		})
		.from(tarefa)
		.leftJoin(person, eq(person.id, tarefa.responsavelPersonId))
		.leftJoin(event, eq(event.id, tarefa.eventId))
		.leftJoin(group, eq(group.id, tarefa.groupId))
		.where(and(...condicoes))
		.orderBy(
			sql`case when ${tarefa.status} = 'aberta' then 0 else 1 end`,
			sql`${tarefa.prazo} asc nulls last`,
			asc(tarefa.createdAt)
		)
		.limit(300);

	return linhas.map(({ t, responsavelNome, eventoTitulo, grupoNome }) => ({
		id: t.id,
		titulo: t.titulo,
		descricao: t.descricao,
		status: t.status as StatusTarefa,
		origem: t.origem,
		prazo: t.prazo,
		responsavel: t.responsavelPersonId
			? { id: t.responsavelPersonId, nome: responsavelNome ?? 'Pessoa removida' }
			: null,
		evento: t.eventId ? { id: t.eventId, titulo: eventoTitulo } : null,
		grupo: t.groupId ? { id: t.groupId, nome: grupoNome } : null,
		concluidaEm: t.concluidaEm,
		criadaEm: t.createdAt,
		podeEditar: podeGerenciarTarefa(actor, t.groupId),
		podeConcluir: podeGerenciarTarefa(actor, t.groupId) || t.responsavelPersonId === actor.personId
	}));
}
