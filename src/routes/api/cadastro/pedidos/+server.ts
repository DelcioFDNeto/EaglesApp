import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { listarPedidos } from '$server/cadastro/pedidos';

/**
 * Pedidos de acesso feitos na tela de entrada, com quem já está no cadastro e a ficha que a
 * pessoa já mandou, se houver.
 *
 * Exige `person.create` (líderes e conselheiros), como a fila de fichas.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'person.create') && groupsWhere(actor, 'person.create').length === 0) {
		return json({ erro: 'Sem permissão para ver os pedidos de acesso.' }, { status: 403 });
	}

	return json({ pedidos: await listarPedidos(banco, actor.teamId) });
};
