import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { conferirQuemUsa, darPorMostrados } from '$server/emblemas/da-pessoa';
import { lerCorpo } from '$server/hall/respostas';
import { contextoProprio } from '$server/pessoas/alvo';
import { can } from '$server/policy/policy';
import { marcasEntrada, mostradosEntrada } from '$shared/emblemas-esquemas';

/**
 * Ao abrir o app, e depois de fazer algo que dá emblema: guarda o que só o aparelho sabe (o tour, o
 * app instalado) e devolve os emblemas que o app ainda não mostrou.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'person.view', await contextoProprio(banco, actor))) {
		return json({ erro: 'Sem permissão para guardar emblemas.' }, { status: 403 });
	}
	const lido = await lerCorpo(request, marcasEntrada);
	if (!lido.ok) return lido.resposta;
	return json({ novos: await conferirQuemUsa(banco, actor, lido.dados.marcas) });
};

/** O app mostrou estes: não voltam na próxima conferência. */
export const PATCH = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'person.view', await contextoProprio(banco, actor))) {
		return json({ erro: 'Sem permissão para guardar emblemas.' }, { status: 403 });
	}
	const lido = await lerCorpo(request, mostradosEntrada);
	if (!lido.ok) return lido.resposta;
	await darPorMostrados(banco, actor.personId, lido.dados.vistos);
	return new Response(null, { status: 204 });
};
