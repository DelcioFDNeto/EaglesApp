/**
 * Persistência do perfil visual customizado do Hall da Fama e do Eagles Awards:
 *   - Padrão global da equipe na tabela `setting` (chave `hall.visual`).
 *   - Tema exclusivo de cada edição anual na coluna `award_edition.visual_config`
 *     (isolado do tema global, preservando o tema de cada ano como Star Wars 2026).
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { awardEdition, setting } from '$server/db/schema';
import {
	CONFIG_VISUAL_PADRAO,
	normalizarConfigVisual,
	resolverVisualEdicao,
	type ConfigVisualHall
} from '$shared/hall/visual';

export const CHAVE_VISUAL_HALL = 'hall.visual';

export async function lerVisualHall(banco: Database, teamId: string): Promise<ConfigVisualHall> {
	const [linha] = await banco
		.select({ value: setting.value })
		.from(setting)
		.where(
			and(
				eq(setting.teamId, teamId),
				eq(setting.key, CHAVE_VISUAL_HALL),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);
	return linha ? normalizarConfigVisual(linha.value) : structuredClone(CONFIG_VISUAL_PADRAO);
}

export async function salvarVisualHall(
	banco: Database,
	teamId: string,
	config: ConfigVisualHall,
	porPersonId: string
): Promise<ConfigVisualHall> {
	const normalizada = normalizarConfigVisual(config);
	const [existente] = await banco
		.select({ id: setting.id })
		.from(setting)
		.where(
			and(
				eq(setting.teamId, teamId),
				eq(setting.key, CHAVE_VISUAL_HALL),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);
	if (existente) {
		await banco
			.update(setting)
			.set({ value: normalizada, updatedByPersonId: porPersonId, updatedAt: new Date() })
			.where(eq(setting.id, existente.id));
	} else {
		await banco.insert(setting).values({
			teamId,
			key: CHAVE_VISUAL_HALL,
			value: normalizada,
			scopeType: 'global',
			scopeId: null,
			updatedByPersonId: porPersonId
		});
	}
	return normalizada;
}

export type LeituraVisualEdicao =
	| { existe: false }
	| {
			existe: true;
			id: string;
			visualEdicao: ConfigVisualHall | null;
			visualGlobal: ConfigVisualHall;
			visual: ConfigVisualHall;
	  };

/** Lê o tema visual de uma edição específica do Eagles Awards (com fallback ao global). */
export async function lerVisualEdicao(
	banco: Database,
	teamId: string,
	ano: number,
	opcoes: { somentePublicada: boolean }
): Promise<LeituraVisualEdicao> {
	const [edicao] = await banco
		.select({
			id: awardEdition.id,
			status: awardEdition.status,
			visualConfig: awardEdition.visualConfig
		})
		.from(awardEdition)
		.where(and(eq(awardEdition.teamId, teamId), eq(awardEdition.year, ano)))
		.limit(1);
	if (!edicao || (opcoes.somentePublicada && edicao.status !== 'publicada')) {
		return { existe: false };
	}
	const visualGlobal = await lerVisualHall(banco, teamId);
	const visualEdicao = edicao.visualConfig ? normalizarConfigVisual(edicao.visualConfig) : null;
	return {
		existe: true,
		id: edicao.id,
		visualEdicao,
		visualGlobal,
		visual: resolverVisualEdicao(visualEdicao, visualGlobal)
	};
}

/** Salva um tema visual fixo exclusivo na edição `ano` sem alterar o padrão global do Hall. */
export async function salvarVisualEdicao(
	banco: Database,
	teamId: string,
	ano: number,
	config: ConfigVisualHall
): Promise<{ id: string; visual: ConfigVisualHall } | null> {
	const normalizada = normalizarConfigVisual(config);
	const [atualizada] = await banco
		.update(awardEdition)
		.set({ visualConfig: normalizada, updatedAt: new Date() })
		.where(and(eq(awardEdition.teamId, teamId), eq(awardEdition.year, ano)))
		.returning({ id: awardEdition.id });
	if (!atualizada) return null;
	return { id: atualizada.id, visual: normalizada };
}

/** Remove o tema exclusivo da edição `ano`, fazendo-a voltar a herdar o padrão global do Hall. */
export async function limparVisualEdicao(
	banco: Database,
	teamId: string,
	ano: number
): Promise<{ id: string } | null> {
	const [atualizada] = await banco
		.update(awardEdition)
		.set({ visualConfig: null, updatedAt: new Date() })
		.where(and(eq(awardEdition.teamId, teamId), eq(awardEdition.year, ano)))
		.returning({ id: awardEdition.id });
	return atualizada ?? null;
}
