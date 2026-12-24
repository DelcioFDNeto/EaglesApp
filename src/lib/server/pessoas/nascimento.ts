import { sql } from 'drizzle-orm';
import { person, personProfile } from '$server/db/schema';

/**
 * A data de nascimento que vale: a da pessoa ou, em cadastro antigo, a que ficou só no perfil. Numa
 * consulta de `person` com `leftJoin` em `personProfile`.
 */
export const nascimentoQueVale = sql<
	string | null
>`coalesce(${person.birthDate}, ${personProfile.birthDate})`;
