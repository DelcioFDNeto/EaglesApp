import { and, asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '../db';
import {
	escala,
	eventRegistration,
	eventType,
	person,
	responsabilidade,
	type event
} from '../db/schema';
import { encontroAberto, presencaDeQuemEstaNaEscala } from '../responsabilidades/resposta';
import type { CategoriaDoEvento } from '$shared/categorias';
import { situacaoNaEscala } from '$shared/escala';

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

/** O tipo de evento tem categorias fixas ativas? */
export async function tipoUsaCategorias(
	banco: Database,
	teamId: string,
	eventTypeId: string
): Promise<boolean> {
	const [linha] = await banco
		.select({ id: responsabilidade.id })
		.from(responsabilidade)
		.where(
			and(
				eq(responsabilidade.teamId, teamId),
				eq(responsabilidade.tipoEventoId, eventTypeId),
				eq(responsabilidade.ativo, true)
			)
		)
		.limit(1);
	return Boolean(linha);
}

/**
 * As categorias do evento (as responsabilidades ativas do tipo, por `ordem` e
 * nome), cada uma com quem foi atribuído. `null` quando o tipo não usa
 * categorias. `veResposta` diz de quem o leitor pode saber se pode ou não.
 */
export async function categoriasDoEvento(
	banco: Database,
	teamId: string,
	evento: Pick<typeof event.$inferSelect, 'id' | 'eventTypeId' | 'status' | 'startsAt' | 'endsAt'>,
	veResposta: (personId: string | null) => boolean
): Promise<CategoriaDoEvento[] | null> {
	const categorias = await banco
		.select({ id: responsabilidade.id, nome: responsabilidade.nome })
		.from(responsabilidade)
		.where(
			and(
				eq(responsabilidade.teamId, teamId),
				eq(responsabilidade.tipoEventoId, evento.eventTypeId),
				eq(responsabilidade.ativo, true)
			)
		)
		.orderBy(asc(responsabilidade.ordem), asc(responsabilidade.nome));
	if (categorias.length === 0) return null;

	const itens = await banco
		.select({
			escalaId: escala.id,
			responsabilidadeId: escala.responsabilidadeId,
			personId: escala.personId,
			nome: sql<string>`coalesce(${person.fullName}, ${escala.nomeLivre})`,
			status: escala.status,
			resposta: escala.resposta,
			motivoResposta: escala.motivoResposta,
			presenca: eventRegistration.option
		})
		.from(escala)
		.leftJoin(person, eq(person.id, escala.personId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.where(
			and(
				eq(escala.eventId, evento.id),
				ne(escala.status, 'trocada'),
				inArray(
					escala.responsabilidadeId,
					categorias.map((c) => c.id)
				)
			)
		)
		.orderBy(asc(escala.ordem), asc(escala.createdAt));

	const aberto = encontroAberto(evento);
	return categorias.map((c) => ({
		responsabilidadeId: c.id,
		nome: c.nome,
		itens: itens
			.filter((i) => i.responsabilidadeId === c.id)
			.map((i) => {
				const { escalaId, personId, nome, motivoResposta } = i;
				const item = { escalaId, personId, nome };
				return veResposta(personId)
					? { ...item, situacao: situacaoNaEscala(i, i.presenca, aberto), motivoResposta }
					: item;
			})
	}));
}

/** O tipo de evento existe e é desta equipe? */
export async function tipoDaEquipe(
	banco: Database,
	teamId: string,
	eventTypeId: string
): Promise<boolean> {
	const [tipo] = await banco
		.select({ id: eventType.id })
		.from(eventType)
		.where(and(eq(eventType.id, eventTypeId), eq(eventType.teamId, teamId)))
		.limit(1);
	return Boolean(tipo);
}
