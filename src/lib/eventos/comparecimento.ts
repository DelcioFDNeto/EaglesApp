/**
 * O comparecimento do resumo da chamada: de quem confirmou no app, quantos vieram. Sem nenhuma
 * confirmação não há com o que comparar, e "0%" diria que ninguém veio.
 */
export function comparecimento(resumo: {
	/** Quem confirmou no app. */
	totalInscritos: number;
	taxaPresenca: number;
}): string | null {
	return resumo.totalInscritos > 0 ? `${resumo.taxaPresenca}%` : null;
}
