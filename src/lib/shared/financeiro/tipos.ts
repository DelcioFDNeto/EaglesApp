/** Tipos do financeiro que a API e a tela compartilham. */

/** Um mês no formato `AAAA-MM`, no fuso de Brasília. */
export type Mes = string;

/** Situação de quem contribui num mês: `fora` é antes do início ou depois do fim. */
export type SituacaoMes = 'pago' | 'parcial' | 'falta' | 'fora';

export type ResumoContribuinte = {
	situacao: SituacaoMes;
	pagoCents: number;
	faltaCents: number;
	/** Meses já acabados, dentro da janela da pessoa, sem chegar ao mínimo. */
	mesesAtrasados: number;
};
