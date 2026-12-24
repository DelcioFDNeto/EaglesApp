import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { audit } from '$server/audit/log';
import { NAO_ENCONTRADO } from '$server/emblemas/catalogo';
import { entregarEmblema, pessoasDaEntrega } from '$server/emblemas/entrega';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { can, groupsWhere } from '$server/policy/policy';
import { entregaEntrada } from '$shared/emblemas-esquemas';

/** Entrega o emblema à mão. Basta uma pessoa fora do alcance para não entregar a ninguém. */
export const POST = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'emblem.manage') && groupsWhere(actor, 'emblem.manage').length === 0) {
		return json({ erro: 'Só a liderança entrega emblemas.' }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: NAO_ENCONTRADO }, { status: 404 });

	const lido = await lerCorpo(request, entregaEntrada);
	if (!lido.ok) return lido.resposta;
	const encontradas = await pessoasDaEntrega(banco, actor.teamId, lido.dados.pessoas);
	if (!encontradas.every((p) => can(actor, 'emblem.manage', p))) {
		return json({ erro: 'Você entrega emblemas a quem é do seu subgrupo.' }, { status: 403 });
	}
	if (encontradas.length < lido.dados.pessoas.length) {
		return json({ erro: 'Alguém da lista não está mais na equipe.' }, { status: 404 });
	}

	const entregue = await entregarEmblema(banco, actor, params.id, lido.dados);
	if (!entregue.ok) return responderFalha(entregue);
	const { nome, novas } = entregue.valor;

	if (novas.length > 0) {
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'emblema.entregue',
			entity: 'emblema',
			entityId: params.id,
			after: { emblema: nome, pessoas: novas },
			userAgent: request.headers.get('user-agent')
		});
	}
	return json({ entregues: novas.length }, { status: 201 });
};
