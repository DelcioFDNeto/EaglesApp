import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { audit } from '$server/audit/log';
import {
	NAO_ENCONTRADO,
	abrirEmblema,
	apagarEmblema,
	salvarEmblema
} from '$server/emblemas/catalogo';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { can, groupsWhere } from '$server/policy/policy';
import { emblemaEntrada } from '$shared/emblemas-esquemas';

const SEM_PERMISSAO = 'Só quem cuida da equipe toda muda os emblemas.';

/** O emblema e quem tem. */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	const podeEditar = can(actor, 'emblem.manage');
	if (!podeEditar && groupsWhere(actor, 'emblem.manage').length === 0) {
		return json({ erro: 'Só a liderança cuida dos emblemas.' }, { status: 403 });
	}
	const aberto = isUuid(params.id) ? await abrirEmblema(banco, actor, params.id) : null;
	if (!aberto) return json({ erro: NAO_ENCONTRADO }, { status: 404 });
	return json({ ...aberto, podeEditar });
};

/** Muda o emblema. Quem já tem continua com ele, com o desenho novo. */
export const PUT = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'emblem.manage')) return json({ erro: SEM_PERMISSAO }, { status: 403 });
	if (!isUuid(params.id)) return json({ erro: NAO_ENCONTRADO }, { status: 404 });

	const lido = await lerCorpo(request, emblemaEntrada);
	if (!lido.ok) return lido.resposta;

	const salvo = await salvarEmblema(banco, actor, lido.dados, params.id);
	if (!salvo.ok) return responderFalha(salvo);

	const { nome, regra, meta, ativo } = lido.dados;
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'emblema.atualizado',
		entity: 'emblema',
		entityId: params.id,
		after: { nome, regra, meta, ativo },
		userAgent: request.headers.get('user-agent')
	});
	return json(salvo.valor);
};

/** Apaga o emblema, também de quem tem. */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'emblem.manage')) return json({ erro: SEM_PERMISSAO }, { status: 403 });
	if (!isUuid(params.id)) return json({ erro: NAO_ENCONTRADO }, { status: 404 });

	const apagado = await apagarEmblema(banco, actor, params.id);
	if (!apagado.ok) return responderFalha(apagado);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'emblema.apagado',
		entity: 'emblema',
		entityId: params.id,
		before: apagado.valor,
		userAgent: request.headers.get('user-agent')
	});
	return new Response(null, { status: 204 });
};
