/** Quem vale a pena procurar. A regra está em `$server/presenca/acompanhamento`. */

/** Visitante que voltou, ou quem parou de vir. */
export type Sinal = 'visitante_pronto' | 'afastamento';

/** Uma linha de "Vale procurar", em Frequência. */
export type ParaProcurar = {
	id: string;
	nome: string;
	sinal: Sinal;
	/** A quantos encontros veio nos últimos 60 dias. */
	vezes: number;
	/** O último encontro a que veio, de qualquer época. */
	ultima: string | null;
};
