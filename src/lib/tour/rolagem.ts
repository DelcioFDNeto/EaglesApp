import { quantoRolar, type Caixa } from './geometria';

const rola = (sentido: string) => /auto|scroll/.test(sentido);

/**
 * Traz o botão para a parte da tela que está à vista, rolando só o que for
 * preciso: a página, a gaveta do Menu ou a faixa de abas que anda para o lado.
 */
export function rolarAte(el: Element, area: Caixa, animado: boolean): void {
	const behavior = animado ? 'smooth' : 'instant';
	const r = el.getBoundingClientRect();
	const alvo: Caixa = { x: r.x, y: r.y, largura: r.width, altura: r.height };
	const base = area.y + area.altura;

	for (let pai: Element | null = el; pai && pai !== document.body; pai = pai.parentElement) {
		const estilo = getComputedStyle(pai);
		if (pai !== el) {
			const dele = pai.getBoundingClientRect();
			if (rola(estilo.overflowX) && pai.scrollWidth > pai.clientWidth + 1) {
				const passou = alvo.x + alvo.largura - (dele.right - 12);
				const faltou = alvo.x - (dele.left + 12);
				const left = faltou < 0 ? faltou : Math.min(faltou, Math.max(0, passou));
				if (left !== 0) pai.scrollBy({ left, behavior });
			}
			if (rola(estilo.overflowY) && pai.scrollHeight > pai.clientHeight + 1) {
				const top = quantoRolar(alvo, {
					topo: Math.max(area.y, dele.top),
					base: Math.min(base, dele.bottom)
				});
				if (top !== 0) pai.scrollBy({ top, behavior });
				return;
			}
		}
		// Preso na tela: rolar a página não o tira do lugar.
		if (estilo.position === 'fixed') return;
	}
	const top = quantoRolar(alvo, { topo: area.y, base });
	if (top !== 0) window.scrollBy({ top, behavior });
}
