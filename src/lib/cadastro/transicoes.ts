/**
 * Troca de etapa do cadastro: a atual sai para um lado e a nova entra pelo
 * outro, no sentido em que a pessoa anda (frente: entra pela direita; voltar:
 * pela esquerda).
 *
 * A entrada é uma só, em CSS, bloco a bloco (`.etapa > *` na página), e usa
 * `deslocamento` como ponto de partida. A saída fica aqui: as duas etapas
 * dividem a mesma célula enquanto ela dura. Quem deixa inerte a que sai é o
 * Svelte, e ele desfaz isso se a pessoa volta no meio: a mesma etapa reaparece.
 * Por isso nada aqui pode marcar o elemento; a marca ficaria nela.
 *
 * Só `transform` e `opacity`. Com movimento reduzido, só esmaece.
 */
import type { TransitionConfig } from 'svelte/transition';
import { cubicOut } from 'svelte/easing';
import { movimentoReduzido } from '$lib/transicoes';

export type Direcao = 'frente' | 'tras';

const PASSO_PX = 24;

/** De onde os blocos da etapa nova partem. */
export function deslocamento(direcao: Direcao, reduzido = false): string {
	if (reduzido) return '0px';
	return `${direcao === 'frente' ? PASSO_PX : -PASSO_PX}px`;
}

export function sairEtapa(
	_node: Element,
	{ direcao, reduzido = false }: { direcao: Direcao; reduzido?: boolean }
): TransitionConfig {
	if (reduzido) return { duration: 100, css: (t) => `opacity: ${t}` };
	const s = direcao === 'frente' ? -1 : 1;
	return {
		duration: 140,
		easing: cubicOut,
		css: (t, u) => `opacity: ${t}; transform: translateX(${s * PASSO_PX * u}px)`
	};
}

/** O aviso embaixo do campo: some rápido quando a pessoa corrige. */
export function sairNota(_node: Element): TransitionConfig {
	return { duration: 120, easing: cubicOut, css: (t) => `opacity: ${t}` };
}

/**
 * Pergunta que aparece depois de uma resposta: se nasceu atrás do rodapé, a tela
 * rola só o bastante para ela ser vista (`scroll-margin` na página).
 */
export function trazerParaVista(node: HTMLElement) {
	requestAnimationFrame(() =>
		node.scrollIntoView({ block: 'nearest', behavior: movimentoReduzido() ? 'auto' : 'smooth' })
	);
}
