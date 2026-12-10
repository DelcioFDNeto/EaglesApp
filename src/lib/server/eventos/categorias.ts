import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../db';
import { eventType, responsabilidade } from '../db/schema';

/**
 * Categorias iniciais do PG, na ordem da lista "precisamos providenciar" que a
 * liderança manda no grupo. Cada uma é uma responsabilidade ligada ao tipo de
 * evento `pg`; quem gerencia pode renomear, desativar ou criar outras.
 */
export const CATEGORIAS_PG = [
	'Convite',
	'Dinâmica',
	'Momento de oração',
	'Mensagem',
	'Divisão das comidas'
] as const;

/**
 * Garante as categorias do PG numa equipe (o mesmo que a semente da migração
 * 0039 faz nas equipes que já existiam): liga ao PG as responsabilidades de
 * mesmo nome que estão sem tipo e cria as que faltam. Equipe sem tipo `pg`
 * fica sem. Idempotente.
 */
export async function garantirCategoriasPg(banco: Database, teamId: string): Promise<void> {
	const [tipoPg] = await banco
		.select({ id: eventType.id })
		.from(eventType)
		.where(and(eq(eventType.teamId, teamId), eq(eventType.slug, 'pg')))
		.limit(1);
	if (!tipoPg) return;

	for (const [indice, nome] of CATEGORIAS_PG.entries()) {
		await banco
			.update(responsabilidade)
			.set({ tipoEventoId: tipoPg.id, ordem: indice + 1, updatedAt: new Date() })
			.where(
				and(
					eq(responsabilidade.teamId, teamId),
					eq(responsabilidade.nome, nome),
					isNull(responsabilidade.tipoEventoId)
				)
			);
	}

	await banco
		.insert(responsabilidade)
		.values(
			CATEGORIAS_PG.map((nome, indice) => ({
				teamId,
				nome,
				ordem: indice + 1,
				tipoEventoId: tipoPg.id
			}))
		)
		.onConflictDoNothing();
}
