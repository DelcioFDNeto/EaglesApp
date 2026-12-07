import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { escopoDoHall } from '$server/hall/acesso';
import { carregarEdicao } from '$server/hall/premiacoes';
import { lerAnoDaRota } from '$server/hall/respostas';

/** Os resultados de um ano: só a premiação publicada sai daqui, nem a liderança vê rascunho. */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'))) {
		return json({ erro: 'Você não tem acesso ao Hall da Fama.' }, { status: 403 });
	}
	const ano = lerAnoDaRota(params.ano);
	if (ano === null) return json({ erro: 'Ano inválido.' }, { status: 400 });

	const edicao = await carregarEdicao(banco, actor, ano, { somentePublicada: true });
	if (!edicao) return json({ erro: 'Premiação não encontrada.' }, { status: 404 });
	return json(edicao);
};
