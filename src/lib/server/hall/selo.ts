/**
 * O selo do cartão de jogador: o prêmio mais recente da pessoa no Eagles Awards, sozinha ou
 * em grupo, entre as premiações publicadas da equipe.
 */
import { and, eq } from 'drizzle-orm';
import type { Database } from '../db';
import { awardCategory, awardEdition, awardEntry, awardEntryMember } from '../db/schema';
import { escolherSelo } from '$shared/hall/regras';
import type { SeloApi } from '$shared/hall/tipos';

export async function seloDaPessoa(
	banco: Database,
	teamId: string,
	personId: string
): Promise<SeloApi | null> {
	const premios = await banco
		.select({
			ano: awardEdition.year,
			posicaoCategoria: awardCategory.position,
			categoria: awardCategory.name
		})
		.from(awardEntryMember)
		.innerJoin(awardEntry, eq(awardEntry.id, awardEntryMember.entryId))
		.innerJoin(awardCategory, eq(awardCategory.id, awardEntry.categoryId))
		.innerJoin(awardEdition, eq(awardEdition.id, awardCategory.editionId))
		.where(
			and(
				eq(awardEntryMember.personId, personId),
				eq(awardEntry.isWinner, true),
				eq(awardEdition.teamId, teamId),
				eq(awardEdition.status, 'publicada')
			)
		);
	return escolherSelo(premios);
}
