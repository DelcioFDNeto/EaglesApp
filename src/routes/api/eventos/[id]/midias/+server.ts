import { json } from '@sveltejs/kit';
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { eventoMidia, person, team } from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { clienteMidias, MENSAGEM_NAO_CONFIGURADO } from '$server/midias/cliente';
import { configMidias, limitesMidias } from '$server/midias/config';
import {
	atualizarProcessando,
	espacoUsado,
	eventoDasMidias,
	paraMidiaApi,
	semAcessoAoEvento,
	type LinhaDaLista
} from '$server/midias/momentos';
import { participouDoEvento, podeAdicionarMidia } from '$server/midias/regras';
import { TAMANHO_PARTE, type ListaMidiasApi } from '$shared/midias';

const MB = 1024 * 1024;

/**
 * Os momentos do evento (fotos e vídeos), para quem vê o evento. Antes de
 * responder, pergunta ao serviço como estão as que ainda estão sendo preparadas.
 * Recusadas e envios pela metade aparecem só para quem enviou.
 */
export const GET = async ({ request, params, locals }) => {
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

	const minhaOuVisivel = or(
		inArray(eventoMidia.situacao, ['processando', 'pronta']),
		eq(eventoMidia.enviadoPorPersonId, actor.personId)
	);
	const linhas: LinhaDaLista[] = await banco
		.select({
			id: eventoMidia.id,
			tipo: eventoMidia.tipo,
			situacao: eventoMidia.situacao,
			motivoRecusa: eventoMidia.motivoRecusa,
			largura: eventoMidia.largura,
			altura: eventoMidia.altura,
			duracaoSegundos: eventoMidia.duracaoSegundos,
			enviadoPorPersonId: eventoMidia.enviadoPorPersonId,
			enviadoPorNome: person.fullName,
			updatedAt: eventoMidia.updatedAt
		})
		.from(eventoMidia)
		.leftJoin(person, and(eq(person.id, eventoMidia.enviadoPorPersonId), isNull(person.deletedAt)))
		.where(and(eq(eventoMidia.eventId, evento.id), minhaOuVisivel))
		.orderBy(desc(eventoMidia.createdAt), desc(eventoMidia.id));

	const cfg = configMidias();
	if (cfg) await atualizarProcessando(banco, clienteMidias(cfg), linhas);

	const prontas = linhas.filter((l) => l.situacao === 'pronta').map((l) => l.updatedAt.getTime());
	const participou = gerencia ? false : await participouDoEvento(banco, evento, actor.personId);
	const limites = limitesMidias();
	const corpo: ListaMidiasApi = {
		podeAdicionar: podeAdicionarMidia({
			gerencia,
			participou,
			cancelado: evento.status === 'cancelled'
		}),
		limites: {
			videoMaxSegundos: limites.videoMaxSegundos,
			videoMaxMb: Math.floor(limites.videoMaxBytes / MB)
		},
		ultimaEm: prontas.length > 0 ? new Date(Math.max(...prontas)).toISOString() : null,
		itens: linhas
			// Uma que acabou de ser recusada na consulta acima continua sendo só de quem enviou.
			.filter((l) => l.situacao !== 'recusada' || l.enviadoPorPersonId === actor.personId)
			.map((l) =>
				paraMidiaApi(l, {
					personId: actor.personId,
					gerencia,
					segredoLink: cfg?.segredoLink ?? null
				})
			)
	};
	return json(corpo);
};

const pedidoSchema = z.object({
	tipo: z.enum(['foto', 'video']),
	bytes: z.number().int().positive()
});

/**
 * Começa o envio de uma foto ou um vídeo: confere quem pode, os limites e o
 * espaço da equipe, e devolve em quantas partes o arquivo deve vir.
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

	if (evento.status === 'cancelled') {
		return json({ erro: 'Evento cancelado não recebe fotos e vídeos novos.' }, { status: 409 });
	}
	const participou = gerencia || (await participouDoEvento(banco, evento, actor.personId));
	if (!podeAdicionarMidia({ gerencia, participou, cancelado: false })) {
		return json(
			{ erro: 'Só quem participou do evento pode adicionar fotos e vídeos.' },
			{ status: 403 }
		);
	}

	const entrada = pedidoSchema.safeParse(await request.json().catch(() => null));
	if (!entrada.success) {
		return json(
			{ erro: 'Informe o tipo (foto ou vídeo) e o tamanho do arquivo.' },
			{ status: 400 }
		);
	}
	const { tipo, bytes } = entrada.data;

	if (!configMidias()) {
		return json({ erro: MENSAGEM_NAO_CONFIGURADO }, { status: 503 });
	}
	const limites = limitesMidias();
	if (tipo === 'foto' && bytes > limites.fotoMaxBytes) {
		return json({ erro: 'A foto passa de 25 MB.' }, { status: 413 });
	}
	if (tipo === 'video' && bytes > limites.videoMaxBytes) {
		return json(
			{ erro: `O vídeo passa de ${Math.floor(limites.videoMaxBytes / MB)} MB.` },
			{ status: 413 }
		);
	}
	const partes = Math.ceil(bytes / TAMANHO_PARTE);

	const criado = await banco.transaction(async (tx) => {
		// Um envio por vez por equipe na conta do espaço: dois ao mesmo tempo não passam juntos da cota.
		await tx.select({ id: team.id }).from(team).where(eq(team.id, actor.teamId)).for('update');
		if ((await espacoUsado(tx, actor.teamId)) + bytes > limites.cotaBytes) return null;
		const [linha] = await tx
			.insert(eventoMidia)
			.values({
				teamId: actor.teamId,
				eventId: evento.id,
				tipo,
				situacao: 'enviando',
				partesEsperadas: partes,
				bytesDeclarados: bytes,
				enviadoPorPersonId: actor.personId
			})
			.returning({ id: eventoMidia.id });
		return linha ?? null;
	});
	if (!criado) {
		return json(
			{ erro: 'O espaço para fotos e vídeos acabou. Fale com a liderança.' },
			{ status: 507 }
		);
	}

	return json({ id: criado.id, partes, tamanhoParte: TAMANHO_PARTE }, { status: 201 });
};
