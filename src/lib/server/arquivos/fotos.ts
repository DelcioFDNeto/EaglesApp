import { and, eq, ilike, lt, notExists, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../db';
import {
	awardAudio,
	awardEntryMember,
	fileAsset,
	financeTransaction,
	liderHall,
	personProfile,
	trophy,
	trophyPhoto
} from '../db/schema';
import { can, groupsWhere, type Actor } from '../policy/policy';
import { MAIORIDADE, idadeEm } from '../pessoas/menores';

/**
 * Quem vê a foto de perfil de alguém (ADR 0003):
 *   - foto de menor: só ele e quem vê os dados sensíveis dele;
 *   - foto de adulto: quem vê pessoas em algum escopo.
 */
export function podeVerFotoDePerfil(
	actor: Actor,
	dono: { personId: string | null; nascimento: string | null; grupoId: string | null }
): boolean {
	const deMenor = dono.nascimento !== null && idadeEm(dono.nascimento) < MAIORIDADE;
	if (deMenor) {
		return (
			dono.personId === actor.personId ||
			can(actor, 'person.view_sensitive', { groupId: dono.grupoId, personId: dono.personId })
		);
	}
	return (
		can(actor, 'person.view') ||
		can(actor, 'person.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'person.view').length > 0
	);
}

/** Apaga, entre as fotos de perfil em `quais`, as que não são a foto atual de quem enviou. */
export async function apagarFotosSemUso(banco: Database, quais: SQL): Promise<number> {
	const apagadas = await banco
		.delete(fileAsset)
		.where(
			and(
				eq(fileAsset.scope, 'perfil_foto'),
				quais,
				notExists(
					banco
						.select({ id: personProfile.id })
						.from(personProfile)
						.where(
							and(
								eq(personProfile.personId, fileAsset.ownerPersonId),
								ilike(personProfile.photoUrl, sql`'%/' || ${fileAsset.id}`)
							)
						)
				)
			)
		)
		.returning({ id: fileAsset.id });
	return apagadas.length;
}

/**
 * Apaga arquivos enviados e abandonados antes de salvar (Hall da Fama, com a foto de quem não
 * tem cadastro no Eagles Awards e a dos retratos dos líderes, e comprovantes) criados antes de
 * `antesDe` (normalmente 24h de folga para formulários abertos).
 */
export async function apagarArquivosOrfaos(banco: Database, antesDe: Date): Promise<number> {
	const apagados = await Promise.all([
		banco
			.delete(fileAsset)
			.where(
				and(
					eq(fileAsset.scope, 'trofeu_arte'),
					lt(fileAsset.createdAt, antesDe),
					notExists(
						banco.select({ id: trophy.id }).from(trophy).where(eq(trophy.artFileId, fileAsset.id))
					)
				)
			)
			.returning({ id: fileAsset.id }),
		banco
			.delete(fileAsset)
			.where(
				and(
					eq(fileAsset.scope, 'trofeu_foto'),
					lt(fileAsset.createdAt, antesDe),
					notExists(
						banco
							.select({ id: trophyPhoto.id })
							.from(trophyPhoto)
							.where(eq(trophyPhoto.fileId, fileAsset.id))
					)
				)
			)
			.returning({ id: fileAsset.id }),
		banco
			.delete(fileAsset)
			.where(
				and(
					eq(fileAsset.scope, 'award_audio'),
					lt(fileAsset.createdAt, antesDe),
					notExists(
						banco
							.select({ id: awardAudio.id })
							.from(awardAudio)
							.where(eq(awardAudio.fileId, fileAsset.id))
					)
				)
			)
			.returning({ id: fileAsset.id }),
		// A mesma foto pode servir a vários nomes: só sai quando nenhum membro a usa.
		banco
			.delete(fileAsset)
			.where(
				and(
					eq(fileAsset.scope, 'award_foto'),
					lt(fileAsset.createdAt, antesDe),
					notExists(
						banco
							.select({ id: awardEntryMember.id })
							.from(awardEntryMember)
							.where(eq(awardEntryMember.photoFileId, fileAsset.id))
					)
				)
			)
			.returning({ id: fileAsset.id }),
		banco
			.delete(fileAsset)
			.where(
				and(
					eq(fileAsset.scope, 'lider_foto'),
					lt(fileAsset.createdAt, antesDe),
					notExists(
						banco
							.select({ id: liderHall.id })
							.from(liderHall)
							.where(eq(liderHall.fotoFileId, fileAsset.id))
					)
				)
			)
			.returning({ id: fileAsset.id }),
		banco
			.delete(fileAsset)
			.where(
				and(
					eq(fileAsset.scope, 'comprovante'),
					lt(fileAsset.createdAt, antesDe),
					notExists(
						banco
							.select({ id: financeTransaction.id })
							.from(financeTransaction)
							.where(
								and(
									eq(financeTransaction.teamId, fileAsset.teamId),
									eq(financeTransaction.receiptUrl, sql`'/api/arquivos/' || ${fileAsset.id}`)
								)
							)
					)
				)
			)
			.returning({ id: fileAsset.id })
	]);

	return apagados.reduce((total, lista) => total + lista.length, 0);
}
