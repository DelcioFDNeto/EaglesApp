import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { escopoDoHall } from '$server/hall/acesso';
import { anosPublicados } from '$server/hall/premiacoes';

/** Os anos com resultados publicados do Eagles Awards, do mais recente ao mais antigo. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'))) {
		return json({ erro: 'Você não tem acesso ao Hall da Fama.' }, { status: 403 });
	}
	return json({ anos: await anosPublicados(banco, actor.teamId) });
};
