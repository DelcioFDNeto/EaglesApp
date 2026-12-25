/** Os limites por pessoa por dia, contados no registro de uso da IA. */
import { and, count, eq, gte } from 'drizzle-orm';
import type { Database } from '$server/db';
import { aiInteractionLog } from '$server/db/schema';
import { dataLocal } from '$server/eventos/recorrencia';

/** Quantas vezes hoje, no horário de Brasília. */
export async function usosHoje(
	banco: Database,
	personId: string,
	kind: 'pergunta' | 'audio',
	agora: Date
): Promise<number> {
	const inicioDoDia = new Date(`${dataLocal(agora)}T00:00:00-03:00`);
	const [uso] = await banco
		.select({ total: count() })
		.from(aiInteractionLog)
		.where(
			and(
				eq(aiInteractionLog.actorPersonId, personId),
				eq(aiInteractionLog.kind, kind),
				gte(aiInteractionLog.createdAt, inicioDoDia)
			)
		);
	return Number(uso?.total ?? 0);
}
