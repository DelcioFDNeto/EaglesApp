import { and, eq, ilike, notExists, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../db';
import { fileAsset, personProfile } from '../db/schema';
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
