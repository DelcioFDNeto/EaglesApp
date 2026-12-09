import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { criarAudio, listarAudios } from '$server/hall/audios';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { audioAwardCriarEntrada } from '$shared/hall/esquemas';

const SEM_PERMISSAO = 'Só líderes e conselheiros cuidam dos áudios do Eagles Awards.';

/** Lista os áudios personalizados da cerimônia da equipe. */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	return json({ audios: await listarAudios(banco, actor.teamId) });
};

/** Cadastra um áudio personalizado enviado previamente via `/api/arquivos` (`award_audio`). */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}

	const lido = await lerCorpo(request, audioAwardCriarEntrada);
	if (!lido.ok) return lido.resposta;

	const criado = await criarAudio(banco, actor, lido.dados);
	if (!criado.ok) return responderFalha(criado);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.audio_criado',
		entity: 'award_audio',
		entityId: criado.valor.id,
		after: {
			nome: criado.valor.nome,
			tipo: criado.valor.tipo,
			padraoDe: criado.valor.padraoDe
		},
		userAgent: request.headers.get('user-agent')
	});
	return json({ audio: criado.valor }, { status: 201 });
};
