import { and, eq, inArray, or } from 'drizzle-orm';
import { announcement } from '../db/schema';
import { ehLider, ehMaster } from '../lideranca/regras';
import type { Actor } from '../policy/policy';

/**
 * Quem vê um anúncio (M08, §18): `anuncioVisivel` no feed de `/comunicacao` e `publicadoPara`,
 * que é a parte de quem recebe, no último aviso de `/inicio`.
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

/**
 * Em SQL, o publicado de que a pessoa é o público, sem o alcance de quem cria avisos ou lidera. No
 * banco, e não depois: cortar os mais novos antes de olhar o público some com os dela.
 */
export function publicadoPara(actor: Actor, meuGrupoId: string | null, meuStatus: string) {
	const para = (escopo: string) => eq(announcement.audienceScope, escopo);
	const papeis = actor.assignments.map((a) => a.roleKey);
	return and(
		eq(announcement.teamId, actor.teamId),
		eq(announcement.status, 'published'),
		or(
			para('all'),
			meuGrupoId ? and(para('group'), eq(announcement.groupId, meuGrupoId)) : undefined,
			and(para('status'), eq(announcement.targetStatus, meuStatus)),
			papeis.length ? and(para('role'), inArray(announcement.targetRoleKey, papeis)) : undefined
		)
	);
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
