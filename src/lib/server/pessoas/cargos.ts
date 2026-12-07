import { and, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import type { Database } from '../db';
import { personRole, role } from '../db/schema';
import { PAPEL_LIDER, PAPEL_MASTER } from '../policy/roles';

/**
 * Cargos exibíveis de uma pessoa (papéis RBAC ativos além do estágio base).
 *
 * O estágio da jornada (`visitante`, `recorrente`, `membro`) já tem selo próprio;
 * o `master` é invisível para a equipe. Aqui ficam `Líder`, `Conselheiro` e
 * eventuais papéis personalizados atribuídos à pessoa.
 */
export type CargoExibivel = {
	chave: string;
	nome: string;
};

const PAPEIS_OCULTOS = new Set<string>([PAPEL_MASTER, 'membro', 'visitante']);

const PRIORIDADE: Record<string, number> = {
	[PAPEL_LIDER]: 0,
	conselheiro: 1
};

export function extrairCargosExibiveis(
	linhas: ReadonlyArray<{ roleKey: string; roleName: string }>
): CargoExibivel[] {
	const unicos = new Map<string, string>();
	for (const linha of linhas) {
		if (PAPEIS_OCULTOS.has(linha.roleKey)) continue;
		if (!unicos.has(linha.roleKey)) {
			unicos.set(linha.roleKey, linha.roleName);
		}
	}
	return [...unicos.entries()]
		.map(([chave, nome]) => ({ chave, nome }))
		.sort((a, b) => {
			const pa = PRIORIDADE[a.chave] ?? 10;
			const pb = PRIORIDADE[b.chave] ?? 10;
			if (pa !== pb) return pa - pb;
			return a.nome.localeCompare(b.nome, 'pt-BR');
		});
}

/** Busca os cargos ativos (não expirados) de um conjunto de pessoas em uma única consulta. */
export async function cargosDasPessoas(
	banco: Database,
	personIds: readonly string[],
	agora = new Date()
): Promise<Map<string, CargoExibivel[]>> {
	const resultado = new Map<string, CargoExibivel[]>();
	const ids = [...new Set(personIds)];
	if (ids.length === 0) return resultado;

	const linhas = await banco
		.select({
			personId: personRole.personId,
			roleKey: role.key,
			roleName: role.name
		})
		.from(personRole)
		.innerJoin(role, eq(role.id, personRole.roleId))
		.where(
			and(
				inArray(personRole.personId, ids),
				or(isNull(personRole.expiresAt), gt(personRole.expiresAt, agora))
			)
		);

	const porPessoa = new Map<string, Array<{ roleKey: string; roleName: string }>>();
	for (const l of linhas) {
		const lista = porPessoa.get(l.personId) ?? [];
		lista.push({ roleKey: l.roleKey, roleName: l.roleName });
		porPessoa.set(l.personId, lista);
	}

	for (const [personId, lista] of porPessoa) {
		const cargos = extrairCargosExibiveis(lista);
		if (cargos.length > 0) resultado.set(personId, cargos);
	}

	return resultado;
}

/** Busca os cargos ativos (não expirados) de uma única pessoa. */
export async function cargosDaPessoa(
	banco: Database,
	personId: string,
	agora = new Date()
): Promise<CargoExibivel[]> {
	const mapa = await cargosDasPessoas(banco, [personId], agora);
	return mapa.get(personId) ?? [];
}
