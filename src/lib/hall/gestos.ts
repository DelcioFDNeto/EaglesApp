/**
 * Deslizar para o lado na estante e na galeria. Só conta um gesto claramente horizontal e
 * comprido: um toque curto ou a rolagem da página não trocam nada.
 */

export type Direcao = 'anterior' | 'proximo';

const DISTANCIA_MINIMA = 50;
const PREDOMINIO_HORIZONTAL = 1.5;

export function direcaoDoGesto(dx: number, dy: number): Direcao | null {
	if (Math.abs(dx) < DISTANCIA_MINIMA) return null;
	if (Math.abs(dx) <= PREDOMINIO_HORIZONTAL * Math.abs(dy)) return null;
	// O dedo indo para a esquerda puxa o próximo, como numa pilha de fotos.
	return dx < 0 ? 'proximo' : 'anterior';
}

/**
 * Ação (`use:deslize={aoDeslizar}`): chama `aoDeslizar` quando a pessoa desliza sobre o
 * elemento. O elemento precisa de `touch-action: pan-y`, para a rolagem vertical continuar com
 * o navegador e o gesto lateral chegar aqui. O clique que o navegador dispara ao fim de um
 * deslize é engolido, para o deslize não abrir também o que estava sob o dedo.
 */
export function deslize(no: HTMLElement, aoDeslizar: (d: Direcao) => void) {
	let tratar = aoDeslizar;
	let inicio: { x: number; y: number; id: number } | null = null;
	let engolirClique = false;

	const baixar = (e: PointerEvent) => {
		if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
		inicio = { x: e.clientX, y: e.clientY, id: e.pointerId };
	};
	const soltar = (e: PointerEvent) => {
		if (!inicio || e.pointerId !== inicio.id) return;
		const direcao = direcaoDoGesto(e.clientX - inicio.x, e.clientY - inicio.y);
		inicio = null;
		if (!direcao) return;
		engolirClique = true;
		setTimeout(() => (engolirClique = false), 0);
		tratar(direcao);
	};
	const cancelar = () => {
		inicio = null;
	};
	const clicar = (e: MouseEvent) => {
		if (!engolirClique) return;
		engolirClique = false;
		e.preventDefault();
		e.stopPropagation();
	};

	no.addEventListener('pointerdown', baixar);
	no.addEventListener('pointerup', soltar);
	no.addEventListener('pointercancel', cancelar);
	no.addEventListener('click', clicar, true);

	return {
		update(novo: (d: Direcao) => void) {
			tratar = novo;
		},
		destroy() {
			no.removeEventListener('pointerdown', baixar);
			no.removeEventListener('pointerup', soltar);
			no.removeEventListener('pointercancel', cancelar);
			no.removeEventListener('click', clicar, true);
		}
	};
}
