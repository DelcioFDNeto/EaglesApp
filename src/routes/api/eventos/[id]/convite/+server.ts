import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { event as eventTable } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { MAX_TEXTO_CONVITE, MENSAGEM_TEXTO_LONGO, tamanhoDoTexto } from '$shared/convite';

const corpoSchema = z.object({ texto: z.string().nullable() });

/**
 * Salva o texto próprio do convite (`{ texto }`). Vazio ou `null` volta ao
 * texto padrão, que a tela gera na hora com os dados do evento.
 */
export const PUT = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const eventoId = params.id;
	if (!isUuid(eventoId)) {
		return json({ erro: 'Identificador de evento inválido.' }, { status: 400 });
	}

	const [evento] = await banco
		.select({
			id: eventTable.id,
			groupId: eventTable.groupId,
			conviteTexto: eventTable.conviteTexto
		})
		.from(eventTable)
		.where(and(eq(eventTable.id, eventoId), eq(eventTable.teamId, actor.teamId)))
		.limit(1);
	if (!evento) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}
	if (!can(actor, 'event.manage', { groupId: evento.groupId })) {
		return json({ erro: 'Sem permissão para mudar o convite deste evento.' }, { status: 403 });
	}

	const corpo = corpoSchema.safeParse(await request.json().catch(() => null));
	if (!corpo.success) {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}
	const texto = corpo.data.texto?.trim() || null;
	if (texto && tamanhoDoTexto(texto) > MAX_TEXTO_CONVITE) {
		return json({ erro: MENSAGEM_TEXTO_LONGO }, { status: 400 });
	}

	if (texto !== evento.conviteTexto) {
		await banco.update(eventTable).set({ conviteTexto: texto }).where(eq(eventTable.id, evento.id));
		await audit(banco, {
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			action: 'event.convite_texto_alterado',
			entity: 'event',
			entityId: evento.id,
			before: { texto: evento.conviteTexto },
			after: { texto },
			userAgent: request.headers.get('user-agent')
		});
	}

	return json({ texto });
};
