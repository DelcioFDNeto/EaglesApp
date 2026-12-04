import { and, eq, ilike, notExists, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../db';
import { fileAsset, personProfile } from '../db/schema';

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
