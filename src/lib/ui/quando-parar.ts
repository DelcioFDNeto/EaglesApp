/** Com o app parado, adianta o que o próximo toque costuma pedir. */
export function quandoParar(fazer: () => void): void {
	// O Safari não tem `requestIdleCallback`.
	if ('requestIdleCallback' in window) requestIdleCallback(fazer, { timeout: 2500 });
	else setTimeout(fazer, 600);
}
