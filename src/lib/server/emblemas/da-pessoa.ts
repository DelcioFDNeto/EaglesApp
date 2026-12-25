import { and, eq, inArray, isNull, notInArray, or, sql } from 'drizzle-orm';
import type { Database } from '$server/db';
import { conquista, emblema, emblemaPessoa, personProfile } from '$server/db/schema';
import { falha, type Resultado } from '$server/hall/respostas';
import { ehMaster } from '$server/lideranca/regras';
import { regraDaFoto } from '$server/pessoas/consentimento';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import type { MarcaDoAparelho } from '$shared/conquistas';
import {
	MAX_NA_CARTA,
	type Emblema,
	type EmblemaGanho,
	type EmblemaPorGanhar,
	type EmblemasDaChegada,
	type MeusEmblemas,
	type Regra
} from '$shared/emblemas';
import { DESENHO, NA_ORDEM } from './catalogo';
import { conferirEmblemas } from './conferir';

/** Os emblemas de uma pessoa: os que ela tem, o que falta para os outros e os da carta. */

/** Do mais recente ao mais antigo; os que ninguém sabe o dia ficam por último. */
export async function ganhosDaPessoa(
	banco: Database,
	personId: string,
	{ soOsNovos = false } = {}
): Promise<EmblemaGanho[]> {
	const ganhos = await banco
		.select({
			...DESENHO,
			em: emblemaPessoa.em,
			motivo: emblemaPessoa.motivo,
			daLideranca: emblemaPessoa.daLideranca
		})
		.from(emblemaPessoa)
		.innerJoin(emblema, eq(emblema.id, emblemaPessoa.emblemaId))
		.where(
			and(
				eq(emblemaPessoa.personId, personId),
				soOsNovos ? isNull(emblemaPessoa.vistoEm) : undefined
			)
		)
		.orderBy(sql`${emblemaPessoa.em} desc nulls last`, ...NA_ORDEM);
	return ganhos.map((g) => ({ ...g, em: g.em?.toISOString() ?? null }));
}

/** Os ativos que a pessoa ainda não tem. */
export function emblemasQueFaltam(
	banco: Database,
	teamId: string,
	ganhos: EmblemaGanho[]
): Promise<Array<EmblemaPorGanhar & { regra: Regra | null }>> {
	return banco
		.select({ ...DESENHO, regra: emblema.regra })
		.from(emblema)
		.where(
			and(
				eq(emblema.teamId, teamId),
				eq(emblema.ativo, true),
				notInArray(
					emblema.id,
					ganhos.map((g) => g.id)
				)
			)
		)
		.orderBy(...NA_ORDEM);
}

export async function meusEmblemas(banco: Database, actor: Actor): Promise<MeusEmblemas> {
	if (ehMaster(actor)) return { ganhos: [], porGanhar: [], naCarta: [] };
	const { personId, teamId } = actor;
	const ganhos = await ganhosDaPessoa(banco, personId);
	const [faltam, semFoto, naCarta] = await Promise.all([
		emblemasQueFaltam(banco, teamId, ganhos),
		// Menor sem os consentimentos do responsável não pode enviar foto.
		regraDaFoto(banco, personId, new Date()).then((r) => Boolean(r.erro)),
		escolhidos(banco, personId, ganhos)
	]);
	const naoDaParaGanhar = new Set<Regra>([
		...(semFoto ? (['foto'] as const) : []),
		...(organizaAEquipe(actor) ? [] : (['app-pronto'] as const))
	]);
	return {
		ganhos,
		porGanhar: faltam.filter((e) => !e.regra || !naoDaParaGanhar.has(e.regra)),
		naCarta: naCarta.map((e) => e.id)
	};
}

const REGRA_DO_PASSO = {
	resposta: 'respostas',
	foto: 'foto',
	instalar: 'instalou',
	alertas: 'alertas',
	completo: 'chegada'
} as const satisfies Record<keyof EmblemasDaChegada, Regra>;

/** O emblema que cada primeiro passo dá. "Responder a 5 encontros" não é de um passo só. */
export async function emblemasDaChegada(banco: Database, actor: Actor): Promise<EmblemasDaChegada> {
	const { personId, teamId } = actor;
	if (ehMaster(actor) || !can(actor, 'person.view', { personId })) return {};
	const deles = await banco
		.select({ ...DESENHO, regra: emblema.regra })
		.from(emblema)
		.where(
			and(
				eq(emblema.teamId, teamId),
				eq(emblema.ativo, true),
				inArray(emblema.regra, Object.values(REGRA_DO_PASSO)),
				or(isNull(emblema.meta), eq(emblema.meta, 1))
			)
		)
		.orderBy(...NA_ORDEM);
	return Object.fromEntries(
		Object.entries(REGRA_DO_PASSO).flatMap(([passo, regraDoPasso]) => {
			const { regra, ...desenho } = deles.find((e) => e.regra === regraDoPasso) ?? {};
			return regra ? [[passo, desenho]] : [];
		})
	);
}

/** Os que a pessoa escolheu para a carta, na ordem dela; enquanto não escolhe, os mais recentes. */
async function escolhidos(
	banco: Database,
	personId: string,
	ganhos: EmblemaGanho[]
): Promise<EmblemaGanho[]> {
	const [perfil] = await banco
		.select({ naCarta: personProfile.emblemasNaCarta })
		.from(personProfile)
		.where(eq(personProfile.personId, personId))
		.limit(1);
	if (!perfil?.naCarta) return ganhos.slice(0, MAX_NA_CARTA);
	return perfil.naCarta.flatMap((id) => ganhos.find((g) => g.id === id) ?? []);
}

/** Só o desenho: a carta aparece junto com o perfil. */
export async function emblemasNaCarta(banco: Database, personId: string): Promise<Emblema[]> {
	const daCarta = await escolhidos(banco, personId, await ganhosDaPessoa(banco, personId));
	return daCarta.map(({ id, nome, descricao, simbolo, forma, cor }) => ({
		id,
		nome,
		descricao,
		simbolo,
		forma,
		cor
	}));
}

export async function escolherCarta(
	banco: Database,
	personId: string,
	ids: string[]
): Promise<Resultado<{ naCarta: string[] }>> {
	const seus = await banco
		.select({ id: emblemaPessoa.emblemaId })
		.from(emblemaPessoa)
		.where(and(eq(emblemaPessoa.personId, personId), inArray(emblemaPessoa.emblemaId, ids)));
	if (seus.length < ids.length) return falha(400, 'Na carta, só os emblemas que você tem.');
	await banco
		.insert(personProfile)
		.values({ personId, emblemasNaCarta: ids })
		.onConflictDoUpdate({ target: personProfile.personId, set: { emblemasNaCarta: ids } });
	return { ok: true, valor: { naCarta: ids } };
}

type Marca = { chave: MarcaDoAparelho; em: string | null };

/**
 * Guarda o que o aparelho contou, entrega o que a pessoa já fez e devolve os emblemas que o app ainda
 * não mostrou a ela. A resposta pode se perder no caminho: cada um volta até `darPorMostrados`.
 */
export async function conferirQuemUsa(
	banco: Database,
	actor: Actor,
	marcas: Marca[]
): Promise<EmblemaGanho[]> {
	if (ehMaster(actor)) return [];
	const { personId, teamId } = actor;
	await guardarMarcas(banco, actor, marcas);
	await conferirEmblemas(banco, { teamId, pessoas: [personId] });
	return ganhosDaPessoa(banco, personId, { soOsNovos: true });
}

/** O app mostrou estes à pessoa. */
export async function darPorMostrados(
	banco: Database,
	personId: string,
	ids: string[]
): Promise<void> {
	await banco
		.update(emblemaPessoa)
		.set({ vistoEm: new Date() })
		.where(
			and(
				eq(emblemaPessoa.personId, personId),
				inArray(emblemaPessoa.emblemaId, ids),
				isNull(emblemaPessoa.vistoEm)
			)
		);
}

/** A que já está guardada fica com o dia da primeira vez. */
export async function guardarMarcas(banco: Database, actor: Actor, marcas: Marca[]): Promise<void> {
	const dela = marcas.filter((m) => m.chave !== 'primeiros-passos' || organizaAEquipe(actor));
	if (dela.length === 0) return;
	const agora = Date.now();
	await banco
		.insert(conquista)
		.values(
			dela.map(({ chave, em }) => ({
				personId: actor.personId,
				chave,
				// O relógio do aparelho pode estar adiantado.
				conquistadaEm: em === null ? null : new Date(Math.min(Date.parse(em), agora))
			}))
		)
		.onConflictDoNothing();
}

/** As mesmas permissões que mostram os primeiros passos da liderança no Início. */
const organizaAEquipe = (actor: Actor) =>
	(['person.create', 'event.manage', 'group.manage'] as const).some(
		(p) => can(actor, p) || groupsWhere(actor, p).length > 0
	);
