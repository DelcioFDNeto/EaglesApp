/**
 * Troca de etapa do cadastro: a etapa atual sai para um lado e a nova entra
 * pelo outro, no sentido em que a pessoa anda (frente: entra pela direita;
 * voltar: pela esquerda). As duas ficam empilhadas na mesma célula de grade
 * enquanto a troca dura; a que sai fica inerte e fora do leitor de tela, para
 * um toque rápido nunca cair num botão que está indo embora.
 *
 * Só `transform` e `opacity`. Com movimento reduzido, só esmaece.
 */
import type { TransitionConfig } from 'svelte/transition';
import { cubicOut, quintOut } from 'svelte/easing';

export type Direcao = 'frente' | 'tras';
type Opcoes = { direcao: Direcao; reduzido?: boolean };

const sinal = (direcao: Direcao) => (direcao === 'frente' ? 1 : -1);

export function entrarEtapa(
	_node: Element,
	{ direcao, reduzido = false }: Opcoes
): TransitionConfig {
	if (reduzido) return { duration: 150, css: (t) => `opacity: ${t}` };
	const s = sinal(direcao);
	return {
		duration: 320,
		easing: quintOut,
		css: (t, u) =>
			`opacity: ${t}; transform: translateX(${s * 40 * u}px) scale(${0.985 + 0.015 * t})`
	};
}

export function sairEtapa(node: Element, { direcao, reduzido = false }: Opcoes): TransitionConfig {
	node.setAttribute('aria-hidden', 'true');
	(node as HTMLElement).inert = true;
	if (reduzido) return { duration: 100, css: (t) => `opacity: ${t}` };
	const s = sinal(direcao);
	return {
		duration: 180,
		easing: cubicOut,
		css: (t, u) => `opacity: ${t}; transform: translateX(${-s * 32 * u}px)`
	};
}
