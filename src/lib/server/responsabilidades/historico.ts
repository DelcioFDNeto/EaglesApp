import { and, eq, not, or } from 'drizzle-orm';
import type { Database } from '$server/db';
import { escala, event as eventTable, eventRegistration } from '$server/db/schema';
import { chaveDaRecusa, type RegistroHistoricoEscala } from './gerador';
import { naoVaiFazer, presencaDeQuemEstaNaEscala } from './resposta';

/** O que o gerador e as sugestões de troca precisam saber do que já aconteceu na escala. */

/**
 * Quem já serviu, para não repetir demais (RN-19): escalas cumpridas e confirmadas. Não contam a
 * confirmada em que a pessoa não pôde nem nome digitado, que não é pessoa do app.
 */
export async function quemJaServiu(
	banco: Database,
	teamId: string
): Promise<RegistroHistoricoEscala[]> {
	const linhas = await banco
		.select({
			personId: escala.personId,
			responsabilidadeId: escala.responsabilidadeId,
			eventoInicio: eventTable.startsAt
		})
		.from(escala)
		.innerJoin(eventTable, eq(eventTable.id, escala.eventId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.where(
			and(
				eq(eventTable.teamId, teamId),
				or(eq(escala.status, 'cumprida'), and(eq(escala.status, 'confirmada'), not(naoVaiFazer)))
			)
		);
	return linhas.flatMap((l) => (l.personId ? [{ ...l, personId: l.personId }] : []));
}

/** Quem disse "Não posso" neste encontro, por função, mesmo depois de trocado ou removido. */
export async function recusasDoEncontro(banco: Database, eventId: string): Promise<Set<string>> {
	const linhas = await banco
		.select({ personId: escala.personId, responsabilidadeId: escala.responsabilidadeId })
		.from(escala)
		.where(and(eq(escala.eventId, eventId), eq(escala.resposta, 'nao_posso')));
	return new Set(
		linhas.flatMap((l) => (l.personId ? [chaveDaRecusa(l.personId, l.responsabilidadeId)] : []))
	);
}
