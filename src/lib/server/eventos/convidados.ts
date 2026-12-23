import { asc, eq, inArray } from 'drizzle-orm';
import type { Database } from '$server/db';
import { groupMember, person, personProfile, userAccount } from '$server/db/schema';
import { carregarPessoasAtivasDaEquipe } from '$server/pessoas/ativas';
import { menoresSemContato } from '$server/pessoas/consentimento';
import type { PessoaSemResposta } from '$shared/recados-do-encontro';
import type { Publico } from './publico';

/**
 * Quem um encontro convida. `publico.ts` responde se UMA pessoa pode ver e confirmar; aqui a
 * pergunta é a lista, a mesma para os lembretes automáticos e para "Quem falta responder".
 */

/** Quem está ativo na equipe e de que subgrupo é. */
export type EquipeAtiva = {
	todosIds: string[];
	membrosAtivosIds: string[];
	membrosPorGrupo: Map<string, string[]>;
};

export async function carregarEquipeAtiva(banco: Database, teamId: string): Promise<EquipeAtiva> {
	const { todosIds, membrosAtivosIds } = await carregarPessoasAtivasDaEquipe(banco, teamId);
	const membrosPorGrupo = new Map<string, string[]>();
	if (todosIds.length > 0) {
		const vinculos = await banco
			.select({ groupId: groupMember.groupId, personId: groupMember.personId })
			.from(groupMember)
			.where(inArray(groupMember.personId, todosIds));
		for (const v of vinculos) {
			const lista = membrosPorGrupo.get(v.groupId) ?? [];
			lista.push(v.personId);
			membrosPorGrupo.set(v.groupId, lista);
		}
	}
	return { todosIds, membrosAtivosIds, membrosPorGrupo };
}

/** Toda a equipe (menos quem é só visitante), os subgrupos escolhidos ou as pessoas escolhidas. */
export function convidadosDoEncontro(equipe: EquipeAtiva, publico: Publico): Set<string> {
	if (publico.scope === 'all') return new Set(equipe.membrosAtivosIds);
	if (publico.scope === 'groups') {
		return new Set(publico.groupIds.flatMap((id) => equipe.membrosPorGrupo.get(id) ?? []));
	}
	const ativas = new Set(equipe.todosIds);
	return new Set(publico.personIds.filter((id) => ativas.has(id)));
}

/** O público do encontro menos quem já respondeu, em ordem de nome. */
export async function quemFaltaResponder(
	banco: Database,
	params: {
		teamId: string;
		publico: Publico;
		responderam: readonly string[];
		verContatos: boolean;
	}
): Promise<PessoaSemResposta[]> {
	const faltam = convidadosDoEncontro(
		await carregarEquipeAtiva(banco, params.teamId),
		params.publico
	);
	for (const id of params.responderam) faltam.delete(id);
	if (faltam.size === 0) return [];

	const pessoas = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			apelido: personProfile.apelido,
			senha: userAccount.passwordHash,
			whatsapp: personProfile.whatsapp,
			telefone: personProfile.phone,
			telefoneDaConta: userAccount.phone,
			nascimento: person.birthDate,
			nascimentoNoPerfil: personProfile.birthDate
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		.where(inArray(person.id, [...faltam]))
		.orderBy(asc(person.fullName));

	const semContato = params.verContatos
		? await menoresSemContato(
				banco,
				pessoas.map((p) => ({ id: p.id, birthDate: p.nascimento ?? p.nascimentoNoPerfil }))
			)
		: null;

	return pessoas.map((p) => ({
		id: p.id,
		nome: p.nome,
		apelido: p.apelido,
		temAcesso: p.senha !== null,
		whatsapp:
			semContato && !semContato.has(p.id)
				? p.whatsapp || p.telefone || p.telefoneDaConta || null
				: null
	}));
}
