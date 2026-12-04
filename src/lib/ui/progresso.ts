/**
 * Helpers puros para `BarraProgresso.svelte` (clamp seguro e faixa semântica).
 */

export type TomProgresso = 'marca' | 'sucesso' | 'aviso' | 'erro' | 'auto';
export type TomResolvido = Exclude<TomProgresso, 'auto'>;

export function calcularProgresso(
	valor: number,
	maximo = 100
): {
	valorSeguro: number;
	maximoSeguro: number;
	fracao: number;
	percentual: number;
} {
	const maximoSeguro = Number.isFinite(maximo) && maximo > 0 ? maximo : 100;
	const bruto = Number.isFinite(valor) ? valor : 0;
	const valorSeguro = Math.min(Math.max(bruto, 0), maximoSeguro);
	const fracao = valorSeguro / maximoSeguro;
	const percentual = Math.round(fracao * 100);
	return { valorSeguro, maximoSeguro, fracao, percentual };
}

export function resolverTomProgresso(tom: TomProgresso, percentual: number): TomResolvido {
	if (tom !== 'auto') return tom;
	if (percentual >= 75) return 'sucesso';
	if (percentual >= 50) return 'aviso';
	return 'erro';
}
