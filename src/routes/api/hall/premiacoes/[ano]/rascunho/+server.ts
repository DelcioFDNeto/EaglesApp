import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { escopoDoHall } from '$server/hall/acesso';
import { voltarParaRascunho } from '$server/hall/premiacoes';
import { lerAnoDaRota, responderFalha } from '$server/hall/respostas';

/** Volta a premiação para rascunho: os resultados saem da tela até publicar de novo. */
export const POST = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: 'Só líderes e conselheiros cuidam do Eagles Awards.' }, { status: 403 });
	}
	const ano = lerAnoDaRota(params.ano);
	if (ano === null) return json({ erro: 'Ano inválido.' }, { status: 400 });

	const resultado = await voltarParaRascunho(banco, actor, ano);
	if (!resultado.ok) return responderFalha(resultado);
	return json(resultado.valor);
};
