import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { permissoesFinanceiro } from '$server/financeiro/visibilidade';

/**
 * O que a pessoa pode fazer no financeiro, para as telas que não têm outra fonte.
 * Pede alguma permissão de ver o financeiro (RN-24); sem nenhuma, 403.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	const veAlgo =
		can(actor, 'finance.view_all') ||
		can(actor, 'finance.view_group') ||
		groupsWhere(actor, 'finance.view_group').length > 0 ||
		can(actor, 'finance.view_own', { personId: actor.personId });
	if (!veAlgo) {
		return json({ erro: 'Sem permissão para acessar dados financeiros.' }, { status: 403 });
	}
	return json({ permissoes: await permissoesFinanceiro(banco, actor) });
};
