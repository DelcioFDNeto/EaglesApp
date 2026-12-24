import { and, asc, count, eq, exists, inArray, isNull, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Database } from '$server/db';
import { erroDoBanco } from '$server/db/erro';
import { emblema, emblemaPessoa, groupMember, person } from '$server/db/schema';
import { falha, type Resultado } from '$server/hall/respostas';
import { naoEhMaster } from '$server/lideranca/regras';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import type { EmblemaDaEquipe, QuemTemOEmblema } from '$shared/emblemas';
import type { EmblemaEntrada } from '$shared/emblemas-esquemas';
import { conferirEmblemas } from './conferir';

/** O catálogo dos emblemas, para quem cuida deles. */

export const DESENHO = {
	id: emblema.id,
	nome: emblema.nome,
	descricao: emblema.descricao,
	simbolo: emblema.simbolo,
	forma: emblema.forma,
	cor: emblema.cor
};
const DA_EQUIPE = {
	...DESENHO,
	regra: emblema.regra,
	meta: emblema.meta,
	ativo: emblema.ativo
};
/** Os iniciais primeiro; depois, os da liderança, do mais antigo ao mais novo. */
export const NA_ORDEM = [asc(emblema.ordem), asc(emblema.createdAt), asc(emblema.id)];

export const NAO_ENCONTRADO = 'Emblema não encontrado.';

/** Quem cuida de um subgrupo só conta e só lista as pessoas dele. */
function noAlcance(banco: Database, actor: Actor): SQL | undefined {
	return and(
		eq(person.teamId, actor.teamId),
		isNull(person.deletedAt),
		naoEhMaster(person.id),
		can(actor, 'emblem.manage')
			? undefined
			: exists(
					banco
						.select({ id: groupMember.id })
						.from(groupMember)
						.where(
							and(
								eq(groupMember.personId, person.id),
								inArray(groupMember.groupId, groupsWhere(actor, 'emblem.manage'))
							)
						)
				)
	);
}

const daEquipe = (banco: Database, actor: Actor, id?: string) =>
	banco
		.select({ ...DA_EQUIPE, pessoas: count(person.id) })
		.from(emblema)
		.leftJoin(emblemaPessoa, eq(emblemaPessoa.emblemaId, emblema.id))
		.leftJoin(person, and(eq(person.id, emblemaPessoa.personId), noAlcance(banco, actor)))
		.where(and(eq(emblema.teamId, actor.teamId), id ? eq(emblema.id, id) : undefined))
		.groupBy(emblema.id)
		.orderBy(...NA_ORDEM);

export const listarEmblemas = (banco: Database, actor: Actor): Promise<EmblemaDaEquipe[]> =>
	daEquipe(banco, actor);

export async function abrirEmblema(
	banco: Database,
	actor: Actor,
	id: string
): Promise<{ emblema: EmblemaDaEquipe; pessoas: QuemTemOEmblema[] } | null> {
	const [encontrado] = await daEquipe(banco, actor, id);
	if (!encontrado) return null;
	const entregador = alias(person, 'entregador');
	const pessoas = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			em: emblemaPessoa.em,
			motivo: emblemaPessoa.motivo,
			daLideranca: emblemaPessoa.daLideranca,
			entreguePor: entregador.fullName
		})
		.from(emblemaPessoa)
		.innerJoin(person, and(eq(person.id, emblemaPessoa.personId), noAlcance(banco, actor)))
		.leftJoin(
			entregador,
			and(
				eq(entregador.id, emblemaPessoa.entreguePorPersonId),
				isNull(entregador.anonymizedAt),
				naoEhMaster(entregador.id)
			)
		)
		.where(eq(emblemaPessoa.emblemaId, id))
		.orderBy(asc(person.fullName));
	return {
		emblema: encontrado,
		pessoas: pessoas.map((p) => ({ ...p, em: p.em?.toISOString() ?? null }))
	};
}

/** Cria, ou muda o de `id`. Quem já fez o que ele pede ganha na hora: `pessoas` diz quantos. */
export async function salvarEmblema(
	banco: Database,
	actor: Actor,
	dados: EmblemaEntrada,
	id?: string
): Promise<Resultado<{ id: string; pessoas: number }>> {
	let salvo: { id: string } | undefined;
	try {
		[salvo] = id
			? await banco
					.update(emblema)
					.set({ ...dados, updatedAt: new Date() })
					.where(and(eq(emblema.id, id), eq(emblema.teamId, actor.teamId)))
					.returning({ id: emblema.id })
			: await banco
					.insert(emblema)
					.values({ ...dados, teamId: actor.teamId })
					.returning({ id: emblema.id });
	} catch (erro) {
		if (erroDoBanco(erro)?.codigo === '23505')
			return falha(409, 'Já existe um emblema com esse nome.');
		throw erro;
	}
	if (!salvo) return falha(404, NAO_ENCONTRADO);
	const pessoas = await conferirEmblemas(banco, { teamId: actor.teamId, emblemaId: salvo.id });
	return { ok: true, valor: { id: salvo.id, pessoas } };
}

/** Some também de quem tem. */
export async function apagarEmblema(
	banco: Database,
	actor: Actor,
	id: string
): Promise<Resultado<{ nome: string }>> {
	const [apagado] = await banco
		.delete(emblema)
		.where(and(eq(emblema.id, id), eq(emblema.teamId, actor.teamId)))
		.returning({ nome: emblema.nome });
	return apagado ? { ok: true, valor: apagado } : falha(404, NAO_ENCONTRADO);
}
