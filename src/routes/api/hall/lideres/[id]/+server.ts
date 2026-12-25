import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { salvarLider, tirarLider } from '$server/hall/lideres';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { liderEntrada } from '$shared/hall/esquemas';

const SEM_PERMISSAO = 'Só líderes e conselheiros cuidam do mural.';
const NAO_ENCONTRADO = 'Retrato não encontrado.';

/** Muda um retrato. A foto trocada é apagada. */
export const PUT = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: NAO_ENCONTRADO }, { status: 404 });

	const lido = await lerCorpo(request, liderEntrada, { dizerQual: true });
	if (!lido.ok) return lido.resposta;

	const salvo = await salvarLider(banco, actor, lido.dados, params.id);
	if (!salvo.ok) return responderFalha(salvo);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.lider_atualizado',
		entity: 'lider_hall',
		entityId: salvo.valor.id,
		after: {
			doCadastro: lido.dados.pessoaId !== null,
			periodos: lido.dados.periodos.length,
			oculto: lido.dados.oculto
		},
		userAgent: request.headers.get('user-agent')
	});
	return json({ id: salvo.valor.id });
};

/** Tira um retrato do mural, com os períodos e a foto. */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: NAO_ENCONTRADO }, { status: 404 });

	const tirado = await tirarLider(banco, actor, params.id);
	if (!tirado.ok) return responderFalha(tirado);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.lider_tirado',
		entity: 'lider_hall',
		entityId: params.id,
		userAgent: request.headers.get('user-agent')
	});
	return json({ ok: true });
};
