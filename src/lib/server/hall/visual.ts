/**
 * Persistência do perfil visual customizado do Hall da Fama e do Eagles Awards
 * na tabela `setting` (por equipe, chave `hall.visual`).
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { setting } from '$server/db/schema';
import {
	CONFIG_VISUAL_PADRAO,
	normalizarConfigVisual,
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
