import { and, desc, eq, gte, inArray, max, ne, sql, type SQL } from 'drizzle-orm';
import type { Database } from '$server/db';
import { event as eventTable, eventoMidia } from '$server/db/schema';
import type { Actor } from '$server/policy/policy';
import type { MomentosNovos } from '$shared/midias';
import { configMidias } from './config';
import { urlDaMidia } from './link';

/** Por quantos dias a última foto de um encontro é novidade. */
const DIAS_DE_NOVIDADE = 14;
/** O Início mostra um; os outros ficam para quando a pessoa já viu esse. */
const ENCONTROS = 3;
const MINIATURAS = 4;
/** O link muda só de 15 em 15 minutos: até lá, o aparelho reaproveita a miniatura que já baixou. */
const LINK_IGUAL_MS = 15 * 60_000;

const pronta = eq(eventoMidia.situacao, 'pronta');
const quantas = (tipo: 'foto' | 'video') =>
	sql<number>`count(*) filter (where ${eventoMidia.tipo} = ${tipo})`.mapWith(Number);

/**
 * As fotos e os vídeos que chegaram há pouco aos encontros que a pessoa vê (`visibilidade`, de
 * `filtroVisibilidadeEventos`), do encontro que recebeu por último ao mais antigo. Quem sabe o que a
 * pessoa já viu é o aparelho.
 */
export async function momentosNovos(
	banco: Database,
	{ personId, teamId }: Actor,
	visibilidade: SQL<unknown> | undefined,
	agora: Date
): Promise<MomentosNovos[]> {
	const cfg = configMidias();
	if (!cfg) return [];

	const comNovidade = banco
		.select({ id: eventoMidia.eventId })
		.from(eventoMidia)
		.where(
			and(
				eq(eventoMidia.teamId, teamId),
				pronta,
				gte(eventoMidia.updatedAt, new Date(agora.getTime() - DIAS_DE_NOVIDADE * 86_400_000))
			)
		);
	const ultimaEm = max(eventoMidia.updatedAt);
	const encontros = await banco
		.select({
			eventoId: eventTable.id,
			titulo: eventTable.title,
			inicio: eventTable.startsAt,
			fotos: quantas('foto'),
			videos: quantas('video'),
			ultimaEm
		})
		.from(eventoMidia)
		.innerJoin(eventTable, eq(eventTable.id, eventoMidia.eventId))
		.where(
			and(
				inArray(eventTable.id, comNovidade),
				ne(eventTable.status, 'cancelled'),
				pronta,
				visibilidade
			)
		)
		.groupBy(eventTable.id)
		.orderBy(desc(ultimaEm))
		.limit(ENCONTROS);

	const assinadoEm = Math.floor(agora.getTime() / LINK_IGUAL_MS) * LINK_IGUAL_MS;
	return Promise.all(
		encontros.map(async (encontro) => {
			const ultimas = await banco
				.select({ id: eventoMidia.id, tipo: eventoMidia.tipo })
				.from(eventoMidia)
				.where(and(eq(eventoMidia.eventId, encontro.eventoId), pronta))
				.orderBy(desc(eventoMidia.updatedAt), desc(eventoMidia.id))
				.limit(MINIATURAS);
			return {
				...encontro,
				inicio: encontro.inicio.toISOString(),
				ultimaEm: encontro.ultimaEm!.toISOString(),
				itens: ultimas.map(({ id, tipo }) => ({
					id,
					tipo,
					url: urlDaMidia(
						id,
						tipo === 'video' ? 'capa' : 'miniatura',
						personId,
						cfg.segredoLink,
						assinadoEm
					)
				}))
			};
		})
	);
}
