import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '$server/db';
import { event as eventTable, eventoMidia } from '$server/db/schema';
import { isUuid } from '$lib/server/auth/middleware';
import { loadActor } from '$server/policy/actor';
import { can } from '$server/policy/policy';
import { podeVerEvento } from '$server/eventos/publico';
import {
	clienteMidias,
	MENSAGEM_NAO_CONFIGURADO,
	MidiasForaDoAr,
	mensagemForaDoAr
} from '$server/midias/cliente';
import { configMidias } from '$server/midias/config';
import { verificarLink } from '$server/midias/link';
import { CONTENT_TYPE_DA_VARIANTE, variantesDe, type VarianteMidia } from '$shared/midias';

const EXTENSAO: Record<VarianteMidia, string> = {
	grande: 'jpg',
	miniatura: 'webp',
	video: 'mp4',
	capa: 'webp'
};

function semAcesso(): Response {
	return json({ erro: 'Link inválido ou vencido.' }, { status: 403 });
}

function naoEncontrada(): Response {
	return json({ erro: 'Foto ou vídeo não encontrado.' }, { status: 404 });
}

/**
 * Entrega uma versão limpa da foto ou do vídeo. `<img>` e `<video>` não mandam
 * o login, então quem pede se identifica pelo link assinado (`?t=`, 30 minutos),
 * que a lista entrega só a quem vê o evento; a permissão é conferida de novo
 * aqui. Repassa `Range` ao serviço; `?baixar=1` pede como download.
 */
export const GET = async ({ request, params, url }) => {
	const cfg = configMidias();
	if (!cfg) {
		return json({ erro: MENSAGEM_NAO_CONFIGURADO }, { status: 503 });
	}
	const dados = verificarLink(url.searchParams.get('t') ?? '', cfg.segredoLink);
	if (
		!dados ||
		!isUuid(params.id) ||
		dados.midiaId !== params.id ||
		dados.variante !== params.variante
	) {
		return semAcesso();
	}

	const banco = db();
	const actor = await loadActor(banco, dados.personId);
	if (!actor) return semAcesso();

	const [linha] = await banco
		.select({
			id: eventoMidia.id,
			tipo: eventoMidia.tipo,
			situacao: eventoMidia.situacao,
			eventoId: eventTable.id,
			groupId: eventTable.groupId,
			responsiblePersonId: eventTable.responsiblePersonId,
			audienceScope: eventTable.audienceScope
		})
		.from(eventoMidia)
		.innerJoin(eventTable, eq(eventTable.id, eventoMidia.eventId))
		.where(and(eq(eventoMidia.id, dados.midiaId), eq(eventoMidia.teamId, actor.teamId)))
		.limit(1);
	if (!linha) return naoEncontrada();

	const evento = {
		id: linha.eventoId,
		groupId: linha.groupId,
		responsiblePersonId: linha.responsiblePersonId,
		audienceScope: linha.audienceScope
	};
	const pode =
		can(actor, 'event.manage', { groupId: evento.groupId }) ||
		(await podeVerEvento(banco, actor, evento));
	if (!pode) return semAcesso();
	if (linha.situacao !== 'pronta' || !variantesDe(linha.tipo).includes(dados.variante)) {
		return naoEncontrada();
	}

	let res: Response;
	try {
		res = await clienteMidias(cfg).buscar(linha.id, dados.variante, request.headers.get('range'));
	} catch (e) {
		if (e instanceof MidiasForaDoAr) {
			console.error('[midias]', e.message, e.cause ?? '');
			return json({ erro: mensagemForaDoAr('o arquivo') }, { status: 503 });
		}
		throw e;
	}
	if (res.status !== 200 && res.status !== 206 && res.status !== 416) {
		await res.body?.cancel().catch(() => {});
		if (res.status === 404) return naoEncontrada();
		console.error(`[midias] arquivo ${linha.id} respondeu ${res.status}`);
		return json({ erro: mensagemForaDoAr('o arquivo') }, { status: 503 });
	}

	const headers = new Headers({
		'Content-Type': CONTENT_TYPE_DA_VARIANTE[dados.variante],
		'X-Content-Type-Options': 'nosniff',
		'Cache-Control': 'private, max-age=1800',
		'Accept-Ranges': 'bytes'
	});
	for (const nome of ['content-length', 'content-range']) {
		const valor = res.headers.get(nome);
		if (valor) headers.set(nome, valor);
	}
	if (url.searchParams.get('baixar') === '1') {
		headers.set(
			'Content-Disposition',
			`attachment; filename="momento-${linha.id.slice(0, 8)}.${EXTENSAO[dados.variante]}"`
		);
	}
	if (res.status === 416) {
		await res.body?.cancel().catch(() => {});
		return new Response(null, { status: 416, headers });
	}
	return new Response(res.body, { status: res.status, headers });
};
