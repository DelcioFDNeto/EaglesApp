import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { listarRemovidas } from '$server/pessoas/remocao';

/**
 * Pessoas removidas do cadastro, para restaurar (ou excluir permanentemente, só Master).
 *
 * PERMISSÃO: `person.delete` global (a mesma de restaurar).
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'person.delete')) {
		return json({ erro: 'Sem permissão para ver pessoas removidas.' }, { status: 403 });
	}

	return json({
		removidas: await listarRemovidas(banco, actor.teamId),
		ehMaster: ehMaster(actor)
	});
};
