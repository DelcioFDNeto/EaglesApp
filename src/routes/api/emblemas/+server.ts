import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { audit } from '$server/audit/log';
import { listarEmblemas, salvarEmblema } from '$server/emblemas/catalogo';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { can, groupsWhere } from '$server/policy/policy';
import { emblemaEntrada } from '$shared/emblemas-esquemas';

/** Todos os emblemas da equipe, para quem entrega a alguém. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	const podeEditar = can(actor, 'emblem.manage');
	if (!podeEditar && groupsWhere(actor, 'emblem.manage').length === 0) {
		return json({ erro: 'Só a liderança cuida dos emblemas.' }, { status: 403 });
	}
	return json({ emblemas: await listarEmblemas(banco, actor), podeEditar });
};

/** Cria um emblema. */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'emblem.manage')) {
		return json({ erro: 'Só quem cuida da equipe toda cria emblemas.' }, { status: 403 });
	}
	const lido = await lerCorpo(request, emblemaEntrada);
	if (!lido.ok) return lido.resposta;

	const salvo = await salvarEmblema(banco, actor, lido.dados);
	if (!salvo.ok) return responderFalha(salvo);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'emblema.criado',
		entity: 'emblema',
		entityId: salvo.valor.id,
		after: { nome: lido.dados.nome, regra: lido.dados.regra, meta: lido.dados.meta },
		userAgent: request.headers.get('user-agent')
	});
	return json(salvo.valor, { status: 201 });
};
