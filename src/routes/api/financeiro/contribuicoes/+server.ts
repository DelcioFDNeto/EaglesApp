import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { montarContribuicoes } from '$server/financeiro/contribuicoes';
import { ehMes, mesDe } from '$shared/financeiro/meses';

/**
 * A lista de contribuintes e a situação de cada um no mês (`?mes=AAAA-MM`; o padrão é
 * o atual). Quem vê tudo recebe todas as linhas; os demais, só a própria (RN-24).
 */
export const GET = async ({ request, url, locals }) => {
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

	const pedido = url.searchParams.get('mes');
	const mes = ehMes(pedido) ? pedido : mesDe(new Date());
	return json(await montarContribuicoes(banco, actor, mes));
};
