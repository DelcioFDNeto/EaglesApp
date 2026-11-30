/**
 * Idade (ADR 0003): regras que o servidor e as telas precisam calcular igual.
 * A data de nascimento vem como `AAAA-MM-DD`; idade nunca é armazenada.
 */

export const IDADE_MINIMA = 16;
export const MAIORIDADE = 18;

/** Idade completa em anos na data `hoje`. */
export function idadeEm(nascimento: string, hoje: Date = new Date()): number {
	const [a, m, d] = nascimento.split('-').map(Number) as [number, number, number];
	let idade = hoje.getFullYear() - a;
	const mes = hoje.getMonth() + 1;
	if (mes < m || (mes === m && hoje.getDate() < d)) idade--;
	return idade;
}

/** `YYYY-MM-DD` válido e não futuro? */
export function dataDeNascimentoValida(valor: string, hoje: Date = new Date()): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
	const [a, m, d] = valor.split('-').map(Number) as [number, number, number];
	const data = new Date(a, m - 1, d);
	if (data.getFullYear() !== a || data.getMonth() !== m - 1 || data.getDate() !== d) return false;
	return a >= 1900 && idadeEm(valor, hoje) >= 0;
}
