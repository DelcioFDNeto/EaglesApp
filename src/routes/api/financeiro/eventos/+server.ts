import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { resultadosPorEvento } from '$server/financeiro/painel';

/** O resultado de cada evento com lançamentos; só para quem vê todos os lançamentos. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'finance.view_all') && !can(actor, 'finance.view_group')) {
		return json({ erro: 'Sem permissão para ver o resultado dos eventos.' }, { status: 403 });
	}
	return json({ eventos: await resultadosPorEvento(banco, actor.teamId) });
};
