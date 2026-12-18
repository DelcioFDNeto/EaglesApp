import { and, asc, count, desc, eq, isNull } from 'drizzle-orm';
import type { Database } from '../db';
import { outsideEdition, person, personProfile } from '../db/schema';
import { naoEhMaster } from '../lideranca/regras';
import {
	ANO_ENTRADA_MINIMO,
	anoDeEntradaValido,
	anoEntradaMaximo,
	type EdicaoOutside
} from '$shared/cadastro';

export type LinhaOutside = typeof outsideEdition.$inferSelect;

export function edicaoParaApi(
	d: LinhaOutside,
	pessoas?: number
): EdicaoOutside {
	return {
		id: d.id,
		ano: d.year,
		nome: d.name,
		posicao: d.position,
		arquivada: d.archivedAt !== null,
		...(pessoas !== undefined ? { pessoas } : {})
	};
}

/** Lista edições do Outside da equipe, mais recentes primeiro. */
export async function listarEdicoesOutside(
	banco: Database,
	teamId: string,
	opcoes: { incluirArquivadas?: boolean; comContagem?: boolean } = {}
): Promise<EdicaoOutside[]> {
	const linhas = await banco
		.select()
		.from(outsideEdition)
		.where(
			opcoes.incluirArquivadas
				? eq(outsideEdition.teamId, teamId)
				: and(eq(outsideEdition.teamId, teamId), isNull(outsideEdition.archivedAt))
		)
		.orderBy(desc(outsideEdition.year), asc(outsideEdition.position), asc(outsideEdition.name));

	if (!opcoes.comContagem) {
		return linhas.map((l) => edicaoParaApi(l));
	}

	const contagens = await banco
		.select({
			outsideId: personProfile.entradaOutsideId,
			total: count()
		})
		.from(personProfile)
		.innerJoin(person, eq(person.id, personProfile.personId))
		.where(
			and(
				eq(person.teamId, teamId),
				isNull(person.deletedAt),
				naoEhMaster(person.id)
			)
		)
		.groupBy(personProfile.entradaOutsideId);

	const mapaContagem = new Map<string, number>();
	for (const c of contagens) {
		if (c.outsideId) mapaContagem.set(c.outsideId, Number(c.total));
	}

	return linhas.map((l) => edicaoParaApi(l, mapaContagem.get(l.id) ?? 0));
}

export async function buscarEdicaoOutside(
	banco: Database,
	teamId: string,
	id: string
): Promise<LinhaOutside | null> {
	const [linha] = await banco
		.select()
		.from(outsideEdition)
		.where(and(eq(outsideEdition.id, id), eq(outsideEdition.teamId, teamId)))
		.limit(1);
	return linha ?? null;
}

export type EntradaResolvida = {
	entradaAno: number | null;
	entradaOutsideId: string | null;
	entradaOutsideNome: string | null;
	aindaSemOutside: boolean | null;
};

export type ResultadoEntrada =
	| { ok: true; valor: EntradaResolvida }
	| { ok: false; erro: string; campo: string };

/**
 * Valida e normaliza a escolha de entrada na equipe (edição do Outside,
 * apenas ano, "ainda não fui a um Outside" ou vazio).
 *
 * `outsideAtualId`: permite manter uma edição já vinculada mesmo que tenha sido
 * arquivada depois; impedir novas seleções de edições arquivadas.
 */
export async function resolverEntradaEquipe(
	banco: Database,
	teamId: string,
	entrada: {
		entradaAno?: number | null;
		entradaOutsideId?: string | null;
		aindaSemOutside?: boolean | null;
	},
	opcoes: { outsideAtualId?: string | null; hoje?: Date } = {}
): Promise<ResultadoEntrada> {
	const hoje = opcoes.hoje ?? new Date();
	const maxAno = anoEntradaMaximo(hoje);

	if (entrada.entradaOutsideId) {
		const edicao = await buscarEdicaoOutside(banco, teamId, entrada.entradaOutsideId);
		if (!edicao) {
			return {
				ok: false,
				erro: 'Escolha uma edição do Outside válida.',
				campo: 'entradaOutsideId'
			};
		}
		if (edicao.archivedAt && edicao.id !== opcoes.outsideAtualId) {
			return {
				ok: false,
				erro: 'Esta edição do Outside foi arquivada. Escolha outra opção.',
				campo: 'entradaOutsideId'
			};
		}
		return {
			ok: true,
			valor: {
				entradaAno: edicao.year,
				entradaOutsideId: edicao.id,
				entradaOutsideNome: edicao.name,
				aindaSemOutside: false
			}
		};
	}

	if (entrada.entradaAno !== null && entrada.entradaAno !== undefined) {
		if (!anoDeEntradaValido(entrada.entradaAno, hoje)) {
			return {
				ok: false,
				erro: `Informe um ano de entrada entre ${ANO_ENTRADA_MINIMO} e ${maxAno}.`,
				campo: 'entradaAno'
			};
		}
	}

	if (entrada.aindaSemOutside === true) {
		return {
			ok: true,
			valor: {
				entradaAno: entrada.entradaAno ?? null,
				entradaOutsideId: null,
				entradaOutsideNome: null,
				aindaSemOutside: true
			}
		};
	}

	if (entrada.entradaAno !== null && entrada.entradaAno !== undefined) {
		return {
			ok: true,
			valor: {
				entradaAno: entrada.entradaAno,
				entradaOutsideId: null,
				entradaOutsideNome: null,
				aindaSemOutside: false
			}
		};
	}

	return {
		ok: true,
		valor: {
			entradaAno: null,
			entradaOutsideId: null,
			entradaOutsideNome: null,
			aindaSemOutside: null
		}
	};
}
