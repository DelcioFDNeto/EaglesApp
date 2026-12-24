/** Quem vê cada sugestão da IA (RN-26): a mesma regra para a lista, a decisão e o Início. */
import { and, eq, gt, inArray, isNull, or, type SQL } from 'drizzle-orm';
import { aiSuggestion } from '$server/db/schema';
import { can, groupsWhere, type Actor } from '$server/policy/policy';

/**
 * O aviso e a ata são texto de quem pediu, e só dela. As análises são de quem acompanha a equipe
 * inteira; quem cuida de um grupo vê só as suas, porque a de outra pessoa fala de outros grupos.
 */
export function sugestoesVisiveis(actor: Actor): SQL {
	const minhas = eq(aiSuggestion.requestedByPersonId, actor.personId);
	const tudo = can(actor, 'ai.use_analytics');
	const analisa = tudo || groupsWhere(actor, 'ai.use_analytics').length > 0;
	const financeiro = can(actor, 'ai.use_finance') && can(actor, 'finance.view_all');
	return and(
		eq(aiSuggestion.teamId, actor.teamId),
		or(
			and(inArray(aiSuggestion.kind, ['redacao_aviso', 'resumo_ata']), minhas),
			analisa
				? and(
						inArray(aiSuggestion.kind, ['divisao_grupos', 'sinais_atencao']),
						tudo ? undefined : minhas
					)
				: undefined,
			financeiro ? eq(aiSuggestion.kind, 'resumo_financeiro') : undefined
		)
	)!;
}

export const aindaValem = (agora: Date): SQL =>
	or(isNull(aiSuggestion.expiresAt), gt(aiSuggestion.expiresAt, agora))!;
