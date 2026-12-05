import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { montarPainel } from '$server/financeiro/painel';

/** O painel do financeiro; cada parte só para quem pode ver (RN-24). */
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
	return json(await montarPainel(banco, actor));
};
