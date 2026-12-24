import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { audit } from '$server/audit/log';
import { NAO_ENCONTRADO } from '$server/emblemas/catalogo';
import { retirarEmblema } from '$server/emblemas/entrega';
import { responderFalha } from '$server/hall/respostas';
import { carregarAlvo } from '$server/pessoas/alvo';
import { can } from '$server/policy/policy';

/** Tira de uma pessoa o emblema que a liderança entregou. */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	const alvo = isUuid(params.pessoaId)
		? await carregarAlvo(banco, actor.teamId, params.pessoaId)
		: null;
	if (!can(actor, 'emblem.manage', { groupId: alvo?.groupId, personId: alvo?.id })) {
		return json({ erro: 'Você não pode tirar emblemas desta pessoa.' }, { status: 403 });
	}
	if (!alvo || !isUuid(params.id)) return json({ erro: NAO_ENCONTRADO }, { status: 404 });

	const retirado = await retirarEmblema(banco, actor, params.id, alvo.id);
	if (!retirado.ok) return responderFalha(retirado);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'emblema.retirado',
		entity: 'emblema',
		entityId: params.id,
		before: { emblema: retirado.valor.nome, pessoas: [alvo.id] },
		userAgent: request.headers.get('user-agent')
	});
	return new Response(null, { status: 204 });
};
