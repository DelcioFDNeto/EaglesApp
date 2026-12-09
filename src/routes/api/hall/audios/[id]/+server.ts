import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { escopoDoHall } from '$server/hall/acesso';
import { apagarAudio, editarAudio } from '$server/hall/audios';
import { lerCorpo, responderFalha } from '$server/hall/respostas';
import { audioAwardEditarEntrada } from '$shared/hall/esquemas';

const SEM_PERMISSAO = 'Só líderes e conselheiros cuidam dos áudios do Eagles Awards.';

/** Atualiza nome, tipo ou slot padrão de um áudio personalizado. */
export const PATCH = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: 'Áudio inválido.' }, { status: 400 });

	const lido = await lerCorpo(request, audioAwardEditarEntrada);
	if (!lido.ok) return lido.resposta;

	const editado = await editarAudio(banco, actor, params.id, lido.dados);
	if (!editado.ok) return responderFalha(editado);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.audio_editado',
		entity: 'award_audio',
		entityId: editado.valor.depois.id,
		before: {
			nome: editado.valor.antes.nome,
			tipo: editado.valor.antes.tipo,
			padraoDe: editado.valor.antes.padraoDe
		},
		after: {
			nome: editado.valor.depois.nome,
			tipo: editado.valor.depois.tipo,
			padraoDe: editado.valor.depois.padraoDe
		},
		userAgent: request.headers.get('user-agent')
	});
	return json({ audio: editado.valor.depois });
};

/** Remove o áudio personalizado, limpa categorias vinculadas e apaga o arquivo. */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'hall.manage', escopoDoHall(actor, 'hall.manage'))) {
		return json({ erro: SEM_PERMISSAO }, { status: 403 });
	}
	if (!isUuid(params.id)) return json({ erro: 'Áudio inválido.' }, { status: 400 });

	const apagado = await apagarAudio(banco, actor, params.id);
	if (!apagado.ok) return responderFalha(apagado);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'hall.audio_apagado',
		entity: 'award_audio',
		entityId: apagado.valor.id,
		before: {
			nome: apagado.valor.nome,
			tipo: apagado.valor.tipo,
			padraoDe: apagado.valor.padraoDe
		},
		userAgent: request.headers.get('user-agent')
	});
	return json({ ok: true });
};
