/** Por quanto tempo a tela fica na seção, à espera do que ainda está chegando acima dela. */
const PRAZO_MS = 10_000;

/**
 * Leva a tela até a seção e a mantém ali enquanto o que fica acima dela muda de tamanho, como uma
 * imagem que acabou de baixar: nem todo navegador segura a posição sozinho.
 *
 * Um gesto da pessoa solta a tela. O evento `scroll` não serve para isso: quando a página encolhe, o
 * próprio navegador rola até o novo fim dela.
 */
export function irParaSecao(secao: HTMLElement): () => void {
	const ir = () => secao.scrollIntoView({ behavior: 'instant' });
	const observador = new ResizeObserver(ir);
	const gestos = new AbortController();
	const soltar = () => {
		observador.disconnect();
		gestos.abort();
	};

	ir();
	observador.observe(document.body);
	for (const gesto of ['pointerdown', 'wheel', 'keydown']) {
		addEventListener(gesto, soltar, { capture: true, passive: true, signal: gestos.signal });
	}
	setTimeout(soltar, PRAZO_MS);
	return soltar;
}
