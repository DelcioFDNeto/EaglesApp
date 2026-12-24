import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { escolherCarta, meusEmblemas } from '$server/emblemas/da-pessoa';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { contextoProprio } from '$server/pessoas/alvo';
import { can } from '$server/policy/policy';
import { cartaEntrada } from '$shared/emblemas-esquemas';

/** Os que a pessoa tem, o que fazer para ganhar os outros e os que estão na carta. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'person.view', await contextoProprio(banco, actor))) {
		return json({ erro: 'Sem permissão para ver este perfil.' }, { status: 403 });
	}
	return json(await meusEmblemas(banco, actor));
};

/** Escolhe os da carta, na ordem. Lista vazia: nenhum. */
export const PUT = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'person.view', await contextoProprio(banco, actor))) {
		return json({ erro: 'Sem permissão para editar este perfil.' }, { status: 403 });
	}
	const lido = await lerCorpo(request, cartaEntrada);
	if (!lido.ok) return lido.resposta;
	const salvo = await escolherCarta(banco, actor.personId, lido.dados.naCarta);
	return salvo.ok ? json(salvo.valor) : responderFalha(salvo);
};
