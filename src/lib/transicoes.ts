/**
 * Transições de tela com a View Transitions API do navegador: zero biblioteca,
 * o navegador tira a "foto" do antes e do depois e anima só `transform` e
 * `opacity` (as regras de cada tipo estão em `styles/app.css`, seção
 * "Transições de tela").
 *
 * O tipo da transição vai em `<html data-vt="...">` enquanto ela dura, e o CSS
 * escolhe a animação pelo tipo. Sem suporte, com movimento reduzido ou quando
 * a ação veio do teclado, a mudança é aplicada na hora, sem animação.
 */

import { estaAtivo, type ItemNav } from './navegacao';

export type TipoTransicao =
	/** Entrou numa subpágina (lista → detalhe). */
	| 'frente'
	/** Voltou um nível (detalhe → lista). */
	| 'tras'
	/** Foi para um módulo que vem DEPOIS no menu. */
	| 'depois'
	/** Foi para um módulo que vem ANTES no menu. */
	| 'antes'
	/** Outra tela sem relação de ordem. */
	| 'lado'
	/** Recolheu ou abriu o menu lateral. */
	| 'menu'
	/** Trocou o tema claro/escuro. */
	| 'tema';

export function movimentoReduzido(): boolean {
	return (
		typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

export function suportaTransicao(): boolean {
	return (
		typeof document !== 'undefined' &&
		document.visibilityState === 'visible' &&
		typeof document.startViewTransition === 'function'
	);
}

/**
 * Para onde a pessoa "andou". A direção da animação conta isso: entrar numa
 * ficha empurra para a frente; descer no menu traz o conteúdo de baixo.
 */
export function direcaoDaNavegacao(
	de: string,
	para: string,
	itens: readonly ItemNav[]
): TipoTransicao {
	if (de === para) return 'lado';
	if (para.startsWith(`${de}/`)) return 'frente';
	if (de.startsWith(`${para}/`)) return 'tras';

	const i = itens.findIndex((x) => estaAtivo(de, x.href));
	const j = itens.findIndex((x) => estaAtivo(para, x.href));
	if (i >= 0 && j >= 0) {
		if (i === j) {
			// Dentro do mesmo módulo, entre subpáginas: a mais funda vem da frente.
			const profundidade = (c: string) => c.split('/').filter(Boolean).length;
			return profundidade(para) >= profundidade(de) ? 'frente' : 'tras';
		}
		return j > i ? 'depois' : 'antes';
	}
	return 'lado';
}

let seqTransicao = 0;
let pularProxima = false;

/** Pede para a próxima navegação abrir na hora (0 ms), sem View Transition. */
export function pularProximaTransicao(): void {
	pularProxima = true;
}

export function consumirPuloTransicao(): boolean {
	if (!pularProxima) return false;
	pularProxima = false;
	return true;
}

function limparEstadoTransicao(seq: number) {
	if (seq !== seqTransicao) return;
	const raiz = document.documentElement;
	delete raiz.dataset.vt;
	raiz.style.removeProperty('--vt-x');
	raiz.style.removeProperty('--vt-y');
	raiz.style.removeProperty('--vt-r');
}

/** Marca o tipo no `<html>` só enquanto a transição dura. */
export function marcarTransicao(tipo: TipoTransicao, transicao: ViewTransition): void {
	const seq = ++seqTransicao;
	document.documentElement.dataset.vt = tipo;
	transicao.ready.catch(() => {});
	transicao.updateCallbackDone.catch(() => {});
	transicao.finished.catch(() => {}).finally(() => limparEstadoTransicao(seq));
}

/**
 * Aplica `atualizar` dentro de uma transição do tipo pedido, ou na hora.
 * O tipo é marcado ANTES da foto do "antes": o CSS de alguns tipos tira
 * nomes de elementos da foto (o tema revela a página inteira de uma vez).
 */
export function comTransicao(
	tipo: TipoTransicao,
	atualizar: () => void | Promise<void>,
	opcoes: { animar?: boolean } = {}
): void {
	if (opcoes.animar === false || !suportaTransicao() || movimentoReduzido()) {
		void atualizar();
		return;
	}
	const seq = ++seqTransicao;
	document.documentElement.dataset.vt = tipo;
	const transicao = document.startViewTransition(async () => {
		await atualizar();
	});
	transicao.ready.catch(() => {});
	transicao.updateCallbackDone.catch(() => {});
	transicao.finished.catch(() => {}).finally(() => limparEstadoTransicao(seq));
}

/**
 * Troca de tema que se espalha em círculo a partir do botão tocado. É rara,
 * então cabe um capricho; pelo teclado (sem ponto de origem) é instantânea.
 */
export function trocarTemaComRevelacao(
	aplicar: () => void | Promise<void>,
	evento?: MouseEvent
): void {
	// `detail === 0`: clique sintetizado por Enter/Espaço, não por ponteiro.
	const origem = evento && evento.detail > 0 ? { x: evento.clientX, y: evento.clientY } : null;
	if (!origem || !suportaTransicao() || movimentoReduzido()) {
		void aplicar();
		return;
	}
	const raiz = document.documentElement;
	const raio = Math.hypot(
		Math.max(origem.x, window.innerWidth - origem.x),
		Math.max(origem.y, window.innerHeight - origem.y)
	);
	raiz.style.setProperty('--vt-x', `${origem.x}px`);
	raiz.style.setProperty('--vt-y', `${origem.y}px`);
	raiz.style.setProperty('--vt-r', `${Math.ceil(raio)}px`);
	comTransicao('tema', aplicar);
}
