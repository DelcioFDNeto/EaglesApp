import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { lerCorpo } from '$server/hall/respostas';
import { lerVisualHall, salvarVisualHall } from '$server/hall/visual';
import { configVisualHallSchema } from '$shared/hall/visual';

/** Lê a configuração visual padrão do Hall da Fama / Eagles Awards da equipe. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.view', escopoDoHall(actor, 'hall.view'))) {
		return json({ erro: 'Você não tem acesso ao Hall da Fama.' }, { status: 403 });
	}

	const visual = await lerVisualHall(banco, actor.teamId);
	return json({
		visual,
		podeGerenciar: can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))
	});
};

/** Salva a configuração visual padrão para toda a equipe (líderes e conselheiros). */
export const PUT = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json(
			{ erro: 'Só líderes e conselheiros salvam o visual padrão para a equipe.' },
			{ status: 403 }
		);
	}

	const lido = await lerCorpo(request, configVisualHallSchema);
	if (!lido.ok) return lido.resposta;

	const visual = await salvarVisualHall(banco, actor.teamId, lido.dados, actor.personId);
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.visual_atualizado',
		entity: 'setting',
		entityId: actor.teamId,
		after: { preset: visual.preset, modo3d: visual.efeitos3d.modo },
		userAgent: request.headers.get('user-agent')
	});

	return json({ visual });
};
