import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { apagarTrofeu, salvarTrofeu } from '$server/hall/trofeus';
import { trofeuEntrada } from '$shared/hall/esquemas';

const SEM_PERMISSAO = 'Só líderes e conselheiros cadastram troféus.';
const NAO_ENCONTRADO = 'Troféu não encontrado.';

/** Edita um troféu. A arte trocada e as fotos tiradas são apagadas. */
export const PUT = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: NAO_ENCONTRADO }, { status: 404 });

	const lido = await lerCorpo(request, trofeuEntrada);
	if (!lido.ok) return lido.resposta;

	const salvo = await salvarTrofeu(banco, actor, lido.dados, params.id);
	if (!salvo.ok) return responderFalha(salvo);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.trofeu_atualizado',
		entity: 'trophy',
		entityId: salvo.valor.id,
		after: { nome: lido.dados.nome, ano: lido.dados.ano },
		userAgent: request.headers.get('user-agent')
	});
	return json({ id: salvo.valor.id });
};

/** Apaga um troféu com a arte e as fotos dele. */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: NAO_ENCONTRADO }, { status: 404 });

	const apagado = await apagarTrofeu(banco, actor, params.id);
	if (!apagado.ok) return responderFalha(apagado);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.trofeu_apagado',
		entity: 'trophy',
		entityId: params.id,
		before: apagado.valor,
		userAgent: request.headers.get('user-agent')
	});
	return json({ ok: true });
};
