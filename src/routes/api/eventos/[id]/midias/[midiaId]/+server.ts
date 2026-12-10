import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$server/db';
import { eventoMidia } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import {
	clienteMidias,
	MENSAGEM_NAO_CONFIGURADO,
	MidiasForaDoAr,
	MidiasNaoConfiguradas
} from '$server/midias/cliente';
import { eventoDasMidias, midiaDoEvento, semAcessoAoEvento } from '$server/midias/momentos';
import { podeRemoverMidia } from '$server/midias/regras';

/**
 * Remove uma foto ou um vídeo (ou descarta uma recusada): quem enviou remove a
 * sua; quem gerencia o evento remove qualquer uma. O arquivo sai do serviço de
 * mídias antes da linha do banco, para não sobrar foto sem dono no disco.
 */
export const DELETE = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}
	const { actor } = auth;
	const evento = await eventoDasMidias(banco, actor, params.id);
	if (evento instanceof Response) return evento;
	const gerencia = can(actor, 'event.manage', { groupId: evento.groupId });
	const negado = await semAcessoAoEvento(banco, actor, evento, gerencia);
	if (negado) return negado;

	const midia = await midiaDoEvento(banco, evento.id, params.midiaId);
	if (midia instanceof Response) return midia;
	if (
		!podeRemoverMidia({ gerencia, enviadoPor: midia.enviadoPorPersonId, personId: actor.personId })
	) {
		const qual = midia.tipo === 'foto' ? 'esta foto' : 'este vídeo';
		return json(
			{ erro: `Só quem enviou ou quem gerencia o evento pode remover ${qual}.` },
			{ status: 403 }
		);
	}

	try {
		await clienteMidias().remover(midia.id);
	} catch (e) {
		if (e instanceof MidiasNaoConfiguradas) {
			return json({ erro: MENSAGEM_NAO_CONFIGURADO }, { status: 503 });
		}
		if (e instanceof MidiasForaDoAr) {
			console.error('[midias]', e.message, e.cause ?? '');
			return json(
				{ erro: 'Não foi possível remover agora. Tente de novo em alguns minutos.' },
				{ status: 503 }
			);
		}
		throw e;
	}

	await banco.delete(eventoMidia).where(eq(eventoMidia.id, midia.id));
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'event.midia_removida',
		entity: 'evento_midia',
		entityId: midia.id,
		before: {
			eventId: evento.id,
			tipo: midia.tipo,
			situacao: midia.situacao,
			enviadoPorPersonId: midia.enviadoPorPersonId
		},
		userAgent: request.headers.get('user-agent')
	});
	return new Response(null, { status: 204 });
};
