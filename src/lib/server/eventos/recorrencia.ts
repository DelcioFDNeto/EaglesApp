import { and, asc, desc, eq, gt, gte, inArray, isNull, or } from 'drizzle-orm';
import type { Database } from '$server/db';
import { event, eventAudience, eventSeries } from '$server/db/schema';

/**
 * Eventos e PGs recorrentes (ESCOPO §8) — Onda 4.
 *
 * Cada ocorrência é um evento comum, ligado à série por `series_id` e
 * `series_index`. Assim chamada, RSVP, escalas e anexos não mudam nada.
 *
 * Materialização em janela: na criação e a cada rodada da manutenção, a
 * série ganha as ocorrências que caem nos próximos `JANELA_DIAS` (ou até a
 * data final). A ocorrência nova copia a ÚLTIMA ocorrência da série — então
 * uma edição "desta em diante" vale também para as que ainda vão nascer.
 *
 * Datas: o Brasil não tem horário de verão desde 2019; o fuso -03:00 é fixo.
 * Mensal mantém o dia do mês da primeira ocorrência e cai no último dia
 * quando o mês é mais curto (31 → 30 ou 28/29).
 */

export const FREQUENCIAS = ['semanal', 'quinzenal', 'mensal'] as const;
export type Frequencia = (typeof FREQUENCIAS)[number];

export const ROTULO_FREQUENCIA: Record<Frequencia, string> = {
	semanal: 'Toda semana',
	quinzenal: 'A cada 15 dias',
	mensal: 'Todo mês'
};

/** Quantos dias à frente uma série sem fim fica materializada. */
export const JANELA_DIAS = 90;
/** Teto de ocorrências criadas de uma vez (série com data final distante). */
export const MAX_OCORRENCIAS_POR_RODADA = 60;
/** Uma série pode ir no máximo até 2 anos depois da primeira ocorrência. */
export const MAX_DIAS_SERIE = 730;

const FUSO_MS = -3 * 60 * 60_000;
const DIA_MS = 86_400_000;

/** Início da ocorrência `n` (0 = a primeira) a partir do início da primeira. */
export function inicioDaOcorrencia(primeira: Date, frequencia: Frequencia, n: number): Date {
	if (frequencia === 'semanal') return new Date(primeira.getTime() + n * 7 * DIA_MS);
	if (frequencia === 'quinzenal') return new Date(primeira.getTime() + n * 14 * DIA_MS);

	// Mensal: trabalha no relógio de Brasília para não pular de dia.
	const local = new Date(primeira.getTime() + FUSO_MS);
	const ano = local.getUTCFullYear();
	const mes = local.getUTCMonth() + n;
	const dia = local.getUTCDate();
	const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
	const alvo = Date.UTC(
		ano,
		mes,
		Math.min(dia, ultimoDia),
		local.getUTCHours(),
		local.getUTCMinutes(),
		local.getUTCSeconds()
	);
	return new Date(alvo - FUSO_MS);
}

/** `YYYY-MM-DD` no relógio de Brasília. */
export function dataLocal(instante: Date): string {
	return new Date(instante.getTime() + FUSO_MS).toISOString().slice(0, 10);
}

/** Último instante do dia `YYYY-MM-DD` em Brasília. */
function fimDoDia(data: string): Date {
	return new Date(new Date(`${data}T23:59:59.999-03:00`).getTime());
}

/**
 * Posições (a partir de `desde`) que caem até o limite: a data final da série
 * ou a janela rolante, o que vier primeiro. Nunca mais que o teto por rodada.
 */
export function posicoesAte(args: {
	primeira: Date;
	frequencia: Frequencia;
	desde: number;
	untilDate: string | null;
	agora: Date;
}): number[] {
	const janela = new Date(args.agora.getTime() + JANELA_DIAS * DIA_MS);
	const teto = new Date(args.primeira.getTime() + MAX_DIAS_SERIE * DIA_MS);
	const limiteFinal = args.untilDate ? fimDoDia(args.untilDate) : null;
	const limite = new Date(
		Math.min(janela.getTime(), teto.getTime(), limiteFinal?.getTime() ?? Infinity)
	);

	const posicoes: number[] = [];
	for (let n = args.desde; posicoes.length < MAX_OCORRENCIAS_POR_RODADA; n++) {
		const inicio = inicioDaOcorrencia(args.primeira, args.frequencia, n);
		if (inicio > limite) break;
		posicoes.push(n);
	}
	return posicoes;
}

type ModeloOcorrencia = typeof event.$inferSelect;

/** Copia uma ocorrência para a posição `n` (mesmo horário e duração). */
function novaOcorrencia(
	modelo: ModeloOcorrencia,
	primeira: Date,
	frequencia: Frequencia,
	n: number
): typeof event.$inferInsert {
	const inicio = inicioDaOcorrencia(primeira, frequencia, n);
	// Mantém o horário da ocorrência-modelo (pode ter sido ajustado "desta em diante").
	const inicioModeloNaGrade = inicioDaOcorrencia(primeira, frequencia, modelo.seriesIndex ?? 0);
	const desvio = modelo.startsAt.getTime() - inicioModeloNaGrade.getTime();
	const inicioReal = new Date(inicio.getTime() + desvio);
	const duracao = modelo.endsAt ? modelo.endsAt.getTime() - modelo.startsAt.getTime() : null;

	return {
		teamId: modelo.teamId,
		eventTypeId: modelo.eventTypeId,
		title: modelo.title,
		description: modelo.description,
		startsAt: inicioReal,
		endsAt: duracao !== null ? new Date(inicioReal.getTime() + duracao) : null,
		location: modelo.location,
		locationUrl: modelo.locationUrl,
		responsiblePersonId: modelo.responsiblePersonId,
		groupId: modelo.groupId,
		audienceScope: modelo.audienceScope,
		status: 'scheduled',
		rsvpEnabled: modelo.rsvpEnabled,
		rsvpOptions: modelo.rsvpOptions,
		seriesId: modelo.seriesId,
		seriesIndex: n
	};
}

/**
 * Materializa as ocorrências que faltam de uma série, copiando a última.
 * Idempotente: o índice único (series_id, series_index) impede duplicata.
 * Devolve quantas foram criadas.
 */
export async function estenderSerie(
	banco: Database,
	seriesId: string,
	agora: Date = new Date()
): Promise<number> {
	const [serie] = await banco
		.select()
		.from(eventSeries)
		.where(eq(eventSeries.id, seriesId))
		.limit(1);
	if (!serie || serie.endedAt) return 0;

	const [primeira] = await banco
		.select({ startsAt: event.startsAt, seriesIndex: event.seriesIndex })
		.from(event)
		.where(and(eq(event.seriesId, seriesId), eq(event.seriesIndex, 0)))
		.limit(1);
	const [ultima] = await banco
		.select()
		.from(event)
		.where(eq(event.seriesId, seriesId))
		.orderBy(desc(event.seriesIndex))
		.limit(1);
	if (!primeira || !ultima) return 0;

	const frequencia = serie.frequency as Frequencia;
	const posicoes = posicoesAte({
		primeira: primeira.startsAt,
		frequencia,
		desde: (ultima.seriesIndex ?? 0) + 1,
		untilDate: serie.untilDate,
		agora
	});
	if (posicoes.length === 0) return 0;

	const criadas = await banco
		.insert(event)
		.values(posicoes.map((n) => novaOcorrencia(ultima, primeira.startsAt, frequencia, n)))
		.onConflictDoNothing()
		.returning({ id: event.id });

	// O público-alvo acompanha a série: as ocorrências novas nascem com os
	// mesmos alvos da última ocorrência (a que serviu de modelo).
	if (criadas.length > 0) {
		const alvos = await banco
			.select({ groupId: eventAudience.groupId, personId: eventAudience.personId })
			.from(eventAudience)
			.where(eq(eventAudience.eventId, ultima.id));
		if (alvos.length > 0) {
			await banco
				.insert(eventAudience)
				.values(criadas.flatMap((c) => alvos.map((a) => ({ eventId: c.id, ...a }))));
		}
	}

	return criadas.length;
}

/** Rodada da manutenção: estende todas as séries ativas. */
export async function estenderSeriesAtivas(
	banco: Database,
	agora: Date = new Date()
): Promise<{ series: number; ocorrencias: number }> {
	const hoje = dataLocal(agora);
	const ativas = await banco
		.select({ id: eventSeries.id })
		.from(eventSeries)
		.where(
			and(
				isNull(eventSeries.endedAt),
				or(isNull(eventSeries.untilDate), gte(eventSeries.untilDate, hoje))
			)
		);

	let ocorrencias = 0;
	for (const s of ativas) ocorrencias += await estenderSerie(banco, s.id, agora);
	return { series: ativas.length, ocorrencias };
}

/** Ocorrências da série a partir de `inicio` (inclusive), em ordem. */
export async function ocorrenciasDesde(
	banco: Database,
	seriesId: string,
	inicio: Date
): Promise<ModeloOcorrencia[]> {
	return banco
		.select()
		.from(event)
		.where(and(eq(event.seriesId, seriesId), gte(event.startsAt, inicio)))
		.orderBy(asc(event.startsAt));
}

/** Quantas ocorrências ainda vêm depois desta. */
export async function contarProximas(
	banco: Database,
	seriesId: string,
	depoisDe: Date
): Promise<number> {
	const linhas = await banco
		.select({ id: event.id })
		.from(event)
		.where(and(eq(event.seriesId, seriesId), gt(event.startsAt, depoisDe)));
	return linhas.length;
}
