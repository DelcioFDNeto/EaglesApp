import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { listarTrofeus, salvarTrofeu } from '$server/hall/trofeus';
import { listarVisuaisTrofeus } from '$server/hall/visual';
import { trofeuEntrada } from '$shared/hall/esquemas';

/** A estante: os troféus da equipe, do ano mais recente ao mais antigo. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'))) {
		return json({ erro: 'Você não tem acesso ao Hall da Fama.' }, { status: 403 });
	}

	const [trofeus, visuaisPorAno] = await Promise.all([
		listarTrofeus(banco, actor),
		listarVisuaisTrofeus(banco, actor.teamId)
	]);

	return json({
		trofeus,
		visuaisPorAno,
		podeGerenciar: can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))
	});
};

/** Cadastra um troféu. */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: 'Só líderes e conselheiros cadastram troféus.' }, { status: 403 });
	}

	const lido = await lerCorpo(request, trofeuEntrada);
	if (!lido.ok) return lido.resposta;

	const salvo = await salvarTrofeu(banco, actor, lido.dados);
	if (!salvo.ok) return responderFalha(salvo);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.trofeu_criado',
		entity: 'trophy',
		entityId: salvo.valor.id,
		after: { nome: lido.dados.nome, ano: lido.dados.ano },
		userAgent: request.headers.get('user-agent')
	});
	return json({ id: salvo.valor.id }, { status: 201 });
};
