import { json } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '$server/db';
import { event as eventTable, eventoMidia } from '$server/db/schema';
import { isUuid } from '$lib/server/auth/middleware';
import type { Actor } from '$server/policy/policy';
import { podeVerEvento } from '$server/eventos/publico';
import { variantesDe, type MidiaApi, type SituacaoMidia, type TipoMidia } from '$shared/midias';
import { clienteMidias, MidiasForaDoAr, type ClienteMidias } from './cliente';
import { configMidias } from './config';
import { urlDaMidia } from './link';
import { podeRemoverMidia } from './regras';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Motivo quando o serviço não conhece mais a mídia (volume trocado, arquivo perdido). */
export const MOTIVO_DESCONHECIDA = 'Não foi possível preparar este arquivo.';

export const SEM_PERMISSAO_VER = 'Sem permissão para ver este evento.';

export type EventoDasMidias = {
	id: string;
	groupId: string | null;
	responsiblePersonId: string | null;
	audienceScope: string;
	status: string;
	rsvpOptions: unknown;
};

/** O evento da equipe de quem pede, ou a resposta de erro (400 ou 404). */
export async function eventoDasMidias(
	banco: Database,
	actor: Actor,
	eventoId: string | undefined
): Promise<EventoDasMidias | Response> {
	if (!eventoId || !isUuid(eventoId)) {
		return json({ erro: 'Identificador de evento inválido.' }, { status: 400 });
	}
	const [evento] = await banco
		.select({
			id: eventTable.id,
			groupId: eventTable.groupId,
			responsiblePersonId: eventTable.responsiblePersonId,
			audienceScope: eventTable.audienceScope,
			status: eventTable.status,
			rsvpOptions: eventTable.rsvpOptions
		})
		.from(eventTable)
		.where(and(eq(eventTable.id, eventoId), eq(eventTable.teamId, actor.teamId)))
		.limit(1);
	if (!evento) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}
	return evento;
}

/** 403 se quem pede não gerencia nem vê o evento; senão `null`. */
export async function semAcessoAoEvento(
	banco: Database,
	actor: Actor,
	evento: EventoDasMidias,
	gerencia: boolean
): Promise<Response | null> {
	if (gerencia || (await podeVerEvento(banco, actor, evento))) return null;
	return json({ erro: SEM_PERMISSAO_VER }, { status: 403 });
}

export type LinhaMidia = {
	id: string;
	tipo: TipoMidia;
	situacao: SituacaoMidia;
	partesEsperadas: number;
	bytesDeclarados: number;
	enviadoPorPersonId: string | null;
};

/** A mídia deste evento, ou a resposta de erro (400 ou 404). */
export async function midiaDoEvento(
	banco: Database,
	eventoId: string,
	midiaId: string | undefined
): Promise<LinhaMidia | Response> {
	if (!midiaId || !isUuid(midiaId)) {
		return json({ erro: 'Identificador de foto ou vídeo inválido.' }, { status: 400 });
	}
	const [midia] = await banco
		.select({
			id: eventoMidia.id,
			tipo: eventoMidia.tipo,
			situacao: eventoMidia.situacao,
			partesEsperadas: eventoMidia.partesEsperadas,
			bytesDeclarados: eventoMidia.bytesDeclarados,
			enviadoPorPersonId: eventoMidia.enviadoPorPersonId
		})
		.from(eventoMidia)
		.where(and(eq(eventoMidia.id, midiaId), eq(eventoMidia.eventId, eventoId)))
		.limit(1);
	if (!midia) {
		return json({ erro: 'Foto ou vídeo não encontrado.' }, { status: 404 });
	}
	return midia;
}

/**
 * Espaço que as mídias da equipe ocupam ou vão ocupar: o tamanho guardado das
 * prontas e o tamanho declarado das que ainda estão chegando ou sendo preparadas.
 */
export async function espacoUsado(banco: Database | Tx, teamId: string): Promise<number> {
	const [linha] = await banco
		.select({
			total: sql<string>`coalesce(sum(case
				when ${eventoMidia.situacao} = 'pronta' then coalesce(${eventoMidia.bytes}, ${eventoMidia.bytesDeclarados})
				when ${eventoMidia.situacao} in ('enviando', 'processando') then ${eventoMidia.bytesDeclarados}
				else 0 end), 0)`
		})
		.from(eventoMidia)
		.where(eq(eventoMidia.teamId, teamId));
	return Number(linha?.total ?? 0);
}

export type LinhaDaLista = {
	id: string;
	tipo: TipoMidia;
	situacao: SituacaoMidia;
	motivoRecusa: string | null;
	largura: number | null;
	altura: number | null;
	duracaoSegundos: number | null;
	enviadoPorPersonId: string | null;
	enviadoPorNome: string | null;
	/** Numa mídia pronta, quando ela ficou pronta: depois disso, nada mais muda nela. */
	updatedAt: Date;
};

/**
 * Pergunta ao serviço como estão as mídias em `processando` e grava no banco
 * (muda as linhas recebidas). Serviço fora do ar: as linhas ficam como estão.
 */
export async function atualizarProcessando(
	banco: Database,
	cliente: ClienteMidias,
	linhas: Pick<LinhaDaLista, 'id' | 'situacao'>[]
): Promise<void> {
	for (const linha of linhas) {
		if (linha.situacao !== 'processando') continue;
		let agora: Awaited<ReturnType<ClienteMidias['situacao']>>;
		try {
			agora = await cliente.situacao(linha.id);
		} catch (e) {
			if (e instanceof MidiasForaDoAr) {
				console.warn('[midias] situação não consultada:', e.message);
				return;
			}
			throw e;
		}
		if (agora.situacao === 'processando') continue;

		const updatedAt = new Date();
		const mudanca =
			agora.situacao === 'pronta'
				? {
						updatedAt,
						situacao: 'pronta' as const,
						largura: agora.largura ?? null,
						altura: agora.altura ?? null,
						duracaoSegundos:
							agora.duracaoSegundos === undefined ? null : Math.round(agora.duracaoSegundos),
						bytes: agora.bytes ?? null
					}
				: {
						updatedAt,
						situacao: 'recusada' as const,
						motivoRecusa:
							agora.situacao === 'recusada' && agora.motivo ? agora.motivo : MOTIVO_DESCONHECIDA
					};
		await banco
			.update(eventoMidia)
			.set(mudanca)
			.where(and(eq(eventoMidia.id, linha.id), eq(eventoMidia.situacao, 'processando')));
		Object.assign(linha, mudanca);
	}
}

/**
 * O mesmo para as que ficaram em preparo quando a última tela dos momentos foi fechada, em qualquer
 * encontro. Devolve quantas mudaram.
 */
export async function conferirMidiasEmPreparo(banco: Database): Promise<number> {
	const cfg = configMidias();
	if (!cfg) return 0;
	const linhas: Pick<LinhaDaLista, 'id' | 'situacao'>[] = await banco
		.select({ id: eventoMidia.id, situacao: eventoMidia.situacao })
		.from(eventoMidia)
		.where(eq(eventoMidia.situacao, 'processando'));
	await atualizarProcessando(banco, clienteMidias(cfg), linhas);
	return linhas.filter((l) => l.situacao !== 'processando').length;
}

/** A mídia como a tela recebe; links assinados só para as prontas. */
export function paraMidiaApi(
	linha: LinhaDaLista,
	quem: { personId: string; gerencia: boolean; segredoLink: string | null }
): MidiaApi {
	const urls: MidiaApi['urls'] = {};
	if (linha.situacao === 'pronta' && quem.segredoLink) {
		for (const variante of variantesDe(linha.tipo)) {
			urls[variante] = urlDaMidia(linha.id, variante, quem.personId, quem.segredoLink);
		}
	}
	return {
		id: linha.id,
		tipo: linha.tipo,
		situacao: linha.situacao,
		motivo: linha.situacao === 'recusada' ? linha.motivoRecusa : null,
		largura: linha.largura,
		altura: linha.altura,
		duracaoSegundos: linha.duracaoSegundos,
		enviadoPorNome: linha.enviadoPorNome,
		podeRemover: podeRemoverMidia({
			gerencia: quem.gerencia,
			enviadoPor: linha.enviadoPorPersonId,
			personId: quem.personId
		}),
		urls
	};
}
