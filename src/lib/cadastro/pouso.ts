/**
 * O retrato viaja de um lugar a outro enquanto a etapa troca: da carta em
 * branco da abertura para o topo, e da foto enquadrada para a carta. Serve para
 * a pessoa ver que é a mesma coisa, e que é dela.
 *
 * Mede antes, aplica a mudança, mede depois e leva uma cópia de um ponto ao
 * outro só com `transform`. Se o destino não está na tela, ou com movimento
 * reduzido, a mudança acontece sem viagem.
 */

import { movimentoReduzido } from '$lib/transicoes';

const DURACAO = 320;
const CURVA = 'cubic-bezier(0.77, 0, 0.175, 1)';

let emVoo: Animation | null = null;

/** O primeiro que está mesmo visível: o topo no celular, a carta ao lado no computador. */
export function retratoVisivel(): HTMLElement | null {
	return (
		Array.from(document.querySelectorAll<HTMLElement>('[data-retrato]')).find(
			(e) => e.getBoundingClientRect().width > 0
		) ?? null
	);
}

export async function pousar(
	origem: HTMLElement | null,
	mudar: () => void | Promise<void>
): Promise<void> {
	emVoo?.finish();
	const de = origem?.getBoundingClientRect();
	const casa = origem?.closest('.arena');
	if (!origem || !casa || !de?.width || movimentoReduzido()) return mudar();

	const copia = origem.cloneNode(true) as HTMLElement;
	await mudar();
	const destino = retratoVisivel();
	const para = destino?.getBoundingClientRect();
	if (!destino || !para) return;

	copia.setAttribute('aria-hidden', 'true');
	copia.inert = true;
	Object.assign(copia.style, {
		position: 'fixed',
		zIndex: '5',
		left: `${de.left}px`,
		top: `${de.top}px`,
		width: `${de.width}px`,
		height: `${de.height}px`,
		margin: '0',
		// Da foto enquadrada viaja só o círculo: é o que aparece na carta.
		borderRadius: '50%',
		transformOrigin: '0 0',
		pointerEvents: 'none'
	});
	casa.append(copia);
	// O retrato sai de um lugar e só aparece no outro quando chega: nunca há dois.
	origem.style.visibility = 'hidden';
	destino.style.visibility = 'hidden';

	const voo = copia.animate(
		[
			{ transform: 'none' },
			{
				transform: `translate(${para.left - de.left}px, ${para.top - de.top}px) scale(${para.width / de.width})`
			}
		],
		{ duration: DURACAO, easing: CURVA, fill: 'forwards' }
	);
	emVoo = voo;
	const chegar = () => {
		copia.remove();
		origem.style.visibility = '';
		destino.style.visibility = '';
		if (emVoo === voo) emVoo = null;
	};
	voo.onfinish = chegar;
	voo.oncancel = chegar;
}
