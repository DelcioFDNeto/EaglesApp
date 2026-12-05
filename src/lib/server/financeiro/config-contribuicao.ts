/**
 * Configuração da contribuição mensal (spec do painel, seção 7): qual categoria é a
 * mensal (uma só) e o mês de início geral. Guardar a configuração é o que liga a
 * contribuição mensal; sem ela, o cartão e a tela de contribuições não aparecem.
 *
 * Mesmo padrão da configuração das etapas de aprovação (`aprovacao.ts`): uma linha
 * em `setting`, global, por equipe.
 */
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '$server/db';
import { setting } from '$server/db/schema';
import { ehMes } from '$shared/financeiro/meses';
import type { ConfigContribuicao } from '$shared/financeiro/tipos';

export const CHAVE_CONFIG_CONTRIBUICAO = 'financeiro.contribuicao_mensal';

export const configContribuicaoSchema = z
	.object({
		categoriaId: z.string().uuid(),
		inicio: z.string().refine(ehMes, 'Informe o mês no formato AAAA-MM.')
	})
	.strict();

function ondeEsta(teamId: string) {
	return and(
		eq(setting.teamId, teamId),
		eq(setting.key, CHAVE_CONFIG_CONTRIBUICAO),
		eq(setting.scopeType, 'global'),
		isNull(setting.scopeId)
	);
}

/** `null` enquanto a liderança não ligou a contribuição mensal. */
export async function lerConfigContribuicao(
	banco: Database,
	teamId: string
): Promise<ConfigContribuicao | null> {
	const [linha] = await banco
		.select({ value: setting.value })
		.from(setting)
		.where(ondeEsta(teamId))
		.limit(1);
	const parsed = configContribuicaoSchema.safeParse(linha?.value);
	return parsed.success ? parsed.data : null;
}

export async function salvarConfigContribuicao(
	banco: Database,
	teamId: string,
	config: ConfigContribuicao,
	porPersonId: string
): Promise<void> {
	const [existente] = await banco
		.select({ id: setting.id })
		.from(setting)
		.where(ondeEsta(teamId))
		.limit(1);
	if (existente) {
		await banco
			.update(setting)
			.set({ value: config, updatedByPersonId: porPersonId, updatedAt: new Date() })
			.where(eq(setting.id, existente.id));
	} else {
		await banco.insert(setting).values({
			teamId,
			key: CHAVE_CONFIG_CONTRIBUICAO,
			value: config,
			scopeType: 'global',
			scopeId: null,
			updatedByPersonId: porPersonId
		});
	}
}
