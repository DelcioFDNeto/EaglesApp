import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { escopoDoHall } from '$server/hall/acesso';
import { pessoasParaIndicar } from '$server/hall/premiacoes';

/** Quem pode ser indicado no Eagles Awards: só o id e o nome. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: 'Só líderes e conselheiros cuidam do Eagles Awards.' }, { status: 403 });
	}
	return json({ pessoas: await pessoasParaIndicar(banco, actor.teamId) });
};
