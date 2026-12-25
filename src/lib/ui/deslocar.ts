/**
 * Faz os itens deslizarem do lugar em que estavam até o novo, quando uma lista muda de ordem ou
 * alguém troca de coluna. Marque cada item com `data-lugar="<id>"`:
 *
 *   const soltar = guardarLugares(raiz);
 *   // …muda a lista e espera o DOM (`tick`)…
 *   soltar();
 *
 * Só `transform`. Uma mudança no meio do caminho parte de onde o item está na tela.
 */
const SELETOR = '[data-lugar]';

export function guardarLugares(raiz: HTMLElement, duracao = 420): () => void {
	const itens = () => [...raiz.querySelectorAll<HTMLElement>(SELETOR)];
	const antes = new Map(itens().map((no) => [no.dataset.lugar!, no.getBoundingClientRect()]));
	return () => {
		const agora = itens();
		for (const no of agora) for (const a of no.getAnimations()) a.cancel();
		// Mede todos antes de mexer em qualquer um: uma conta de layout só.
		const passos = agora.map((no) => {
			const de = antes.get(no.dataset.lugar!);
			const para = no.getBoundingClientRect();
			return { no, x: de ? de.left - para.left : 0, y: de ? de.top - para.top : 0 };
		});
		const curva = getComputedStyle(raiz).getPropertyValue('--ease-movimento').trim() || 'ease';
		for (const { no, x, y } of passos) {
			if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;
			// Quem muda de coluna passa por cima dos que só se ajeitam.
			no.style.zIndex = Math.abs(x) > 1 ? '3' : '2';
			const a = no.animate(
				[{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' }],
				{ duration: duracao, easing: curva }
			);
			const pousar = () => {
				no.style.zIndex = '';
			};
			a.onfinish = pousar;
			a.oncancel = pousar;
		}
	};
}
