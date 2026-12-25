import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { emblema, emblemaPessoa, team } from '$server/db/schema';
import { carregarPessoasAtivasDaEquipe } from '$server/pessoas/ativas';
import { REGRAS, type Regra } from '$shared/emblemas';
import { vezesDaRegra } from './regras';

type Alcance = {
	teamId: string;
	/** Só estas pessoas; sem dizer, todas as ativas da equipe. */
	pessoas?: string[];
	/** Só este emblema. */
	emblemaId?: string;
	agora?: Date;
};

/**
 * Entrega os emblemas com regra a quem já fez o que eles pedem e ainda não tem. Nunca tira: mudar a
 * regra vale dali em diante. Devolve quantos entregou.
 */
export async function conferirEmblemas(
	banco: Database,
	{ teamId, pessoas, emblemaId, agora = new Date() }: Alcance
): Promise<number> {
	const comRegra = await banco
		.select({ id: emblema.id, regra: emblema.regra, meta: emblema.meta })
		.from(emblema)
		.where(
			and(
				eq(emblema.teamId, teamId),
				eq(emblema.ativo, true),
				isNotNull(emblema.regra),
				emblemaId ? eq(emblema.id, emblemaId) : undefined
			)
		);
	const quem = pessoas ?? (await carregarPessoasAtivasDaEquipe(banco, teamId)).todosIds;
	if (comRegra.length === 0 || quem.length === 0) return 0;

	const entregues = await banco
		.select({ emblemaId: emblemaPessoa.emblemaId, personId: emblemaPessoa.personId })
		.from(emblemaPessoa)
		.where(
			and(
				inArray(emblemaPessoa.personId, quem),
				inArray(
					emblemaPessoa.emblemaId,
					comRegra.map((e) => e.id)
				)
			)
		);
	const tem = new Set(entregues.map((e) => `${e.emblemaId} ${e.personId}`));

	// Cada regra é lida uma vez, só para quem ainda não tem algum dos emblemas dela.
	const porRegra = Map.groupBy(
		comRegra.filter((e) => e.regra! in REGRAS),
		(e) => e.regra as Regra
	);
	const novas = await Promise.all(
		[...porRegra].map(async ([regra, emblemas]) => {
			const faltam = quem.filter((p) => emblemas.some((e) => !tem.has(`${e.id} ${p}`)));
			if (faltam.length === 0) return [];
			const vezes = await vezesDaRegra(regra, { banco, teamId, pessoas: faltam, agora });
			return emblemas.flatMap((e) =>
				faltam.flatMap((personId) => {
					const em = vezes.get(personId)?.[(e.meta ?? 1) - 1];
					return em === undefined || tem.has(`${e.id} ${personId}`)
						? []
						: { emblemaId: e.id, personId, em };
				})
			);
		})
	);
	if (novas.flat().length === 0) return 0;
	const gravadas = await banco
		.insert(emblemaPessoa)
		.values(novas.flat())
		.onConflictDoNothing()
		.returning({ id: emblemaPessoa.id });
	return gravadas.length;
}

/** A rotina: quem não abre o app também ganha, e a lista da liderança fica certa. */
export async function conferirTodasAsEquipes(banco: Database): Promise<number> {
	const equipes = await banco.select({ id: team.id }).from(team);
	let total = 0;
	for (const { id } of equipes) total += await conferirEmblemas(banco, { teamId: id });
	return total;
}
