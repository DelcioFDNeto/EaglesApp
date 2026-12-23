import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	person as personTable,
	personRole,
	role as roleTable,
	userAccount
} from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';

/**
 * Quem está ativo na equipe: fora pessoas removidas, o Master e contas desativadas. Quem ainda
 * não tem conta entra. `membrosAtivosIds` deixa de fora quem é só visitante.
 */
export async function carregarPessoasAtivasDaEquipe(
	banco: Database,
	teamId: string
): Promise<{ todosIds: string[]; membrosAtivosIds: string[] }> {
	const pessoas = await banco
		.select({
			id: personTable.id,
			disabledAt: userAccount.disabledAt
		})
		.from(personTable)
		.leftJoin(userAccount, eq(userAccount.personId, personTable.id))
		.where(
			and(
				eq(personTable.teamId, teamId),
				isNull(personTable.deletedAt),
				naoEhMaster(personTable.id)
			)
		);

	const ativas = pessoas.filter((p) => p.disabledAt === null).map((p) => p.id);
	if (ativas.length === 0) {
		return { todosIds: [], membrosAtivosIds: [] };
	}

	const papeis = await banco
		.select({
			personId: personRole.personId,
			roleKey: roleTable.key
		})
		.from(personRole)
		.innerJoin(roleTable, eq(roleTable.id, personRole.roleId))
		.where(inArray(personRole.personId, ativas));

	const papeisPorPessoa = new Map<string, Set<string>>();
	for (const p of papeis) {
		const conj = papeisPorPessoa.get(p.personId) ?? new Set<string>();
		conj.add(p.roleKey);
		papeisPorPessoa.set(p.personId, conj);
	}

	const membrosAtivosIds = ativas.filter((id) => {
		const conj = papeisPorPessoa.get(id);
		if (!conj || conj.size === 0) return true;
		// Exclui apenas quem tem exclusivamente o papel visitante
		return !(conj.size === 1 && conj.has('visitante'));
	});

	return { todosIds: ativas, membrosAtivosIds };
}
