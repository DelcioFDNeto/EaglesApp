const bissexto = (ano: number) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;

/** O dia do mês em que se comemora em `ano`: 29 de fevereiro vira 28 em ano comum. */
export const diaDaFesta = (dia: number, mes: number, ano: number): number =>
	dia === 29 && mes === 2 && !bissexto(ano) ? 28 : dia;
