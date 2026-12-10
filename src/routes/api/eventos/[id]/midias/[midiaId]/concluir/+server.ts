import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '$server/db';
import { eventoMidia } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { clienteMidias } from '$server/midias/cliente';
import { respostaDeFalhaDasMidias } from '$server/midias/resposta';
import { eventoDasMidias, midiaDoEvento, semAcessoAoEvento } from '$server/midias/momentos';

/**
 * Todas as partes chegaram: o serviço junta o arquivo e o põe na fila de
 * preparo. Repetir depois disso só devolve a situação atual.
 */
export const POST = async ({ request, params, locals }) => {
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
	if (midia.enviadoPorPersonId !== actor.personId) {
		return json({ erro: 'Este envio é de outra pessoa.' }, { status: 403 });
	}
	if (midia.situacao !== 'enviando') {
		return json({ situacao: midia.situacao });
	}

	let resultado: 'ok' | 'falta_parte';
	try {
		resultado = await clienteMidias().concluir(midia.id, midia.tipo, midia.partesEsperadas);
	} catch (e) {
		const resposta = respostaDeFalhaDasMidias(e, 'o arquivo');
		if (resposta) return resposta;
		throw e;
	}
	if (resultado === 'falta_parte') {
		return json({ erro: 'Falta enviar parte do arquivo.' }, { status: 400 });
	}

	await banco
		.update(eventoMidia)
		.set({ situacao: 'processando', updatedAt: new Date() })
		.where(and(eq(eventoMidia.id, midia.id), eq(eventoMidia.situacao, 'enviando')));
	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'event.midia_adicionada',
		entity: 'evento_midia',
		entityId: midia.id,
		after: { eventId: evento.id, tipo: midia.tipo, bytes: midia.bytesDeclarados },
		userAgent: request.headers.get('user-agent')
	});
	return json({ situacao: 'processando' });
};
