import { ehLider, ehMaster } from '../lideranca/regras';
import type { Actor } from '../policy/policy';

/**
 * Quem vê um anúncio (M08, §18) — regra única para o feed de `/comunicacao`,
 * o último aviso de `/inicio` e a decisão de notificar.
 *
 * Escopo `role` (Onda 3): o aviso é só de quem tem o papel alvo. Nem quem
 * cria avisos globalmente o lê — um aviso só para líderes não pode vazar para
 * conselheiros. Exceções: o autor, e a liderança (líder/Master), que
 * administra a comunicação.
 */

export type AnuncioPublico = {
	status: string;
	audienceScope: string;
	groupId: string | null;
	targetStatus: string | null;
	targetRoleKey: string | null;
	authorPersonId: string;
};

export type ContextoLeitor = {
	actor: Actor;
	meuGrupoId: string | null;
	meuStatus: string;
	/** Tem `announcement.create` global. */
	podeCriarGlobal: boolean;
	/** Grupos onde tem `announcement.create` por escopo. */
	gruposGerenciados: readonly string[];
};

export function temPapel(actor: Actor, roleKey: string): boolean {
	return actor.assignments.some((a) => a.roleKey === roleKey);
}

export function anuncioVisivel(a: AnuncioPublico, ctx: ContextoLeitor): boolean {
	const { actor } = ctx;
	const autor = a.authorPersonId === actor.personId;

	if (a.audienceScope === 'role') {
		if (autor || ehLider(actor) || ehMaster(actor)) return true;
		return a.status === 'published' && a.targetRoleKey !== null && temPapel(actor, a.targetRoleKey);
	}

	if (a.status === 'archived') return ctx.podeCriarGlobal;
	if (a.status === 'draft') {
		if (ctx.podeCriarGlobal) return true;
		return autor || (a.groupId !== null && ctx.gruposGerenciados.includes(a.groupId));
	}

	// published
	if (ctx.podeCriarGlobal) return true;
	if (a.audienceScope === 'all') return true;
	if (a.audienceScope === 'group') {
		return (
			(ctx.meuGrupoId !== null && a.groupId === ctx.meuGrupoId) ||
			(a.groupId !== null && ctx.gruposGerenciados.includes(a.groupId))
		);
	}
	if (a.audienceScope === 'status') return a.targetStatus === ctx.meuStatus;
	return false;
}
