/**
 * O painel que o botão do assistente abre, em qualquer tela. A conversa só baixa quando alguém vai
 * usar: fora do JS inicial de toda página (RNF-03), como a tela do tour.
 */
import type { Component } from 'svelte';
import { aoSair } from '$lib/ao-sair';
import { toasts } from '$lib/toasts.svelte';

let aberto = $state(false);
let abrindo = $state(false);
let tela = $state.raw<Component | null>(null);
let chegouResposta = $state(false);

async function baixar(): Promise<void> {
	tela ??= (await import('./Painel.svelte')).default;
}

export const painel = {
	get aberto(): boolean {
		return aberto;
	},
	set aberto(valor: boolean) {
		aberto = valor;
		if (valor) chegouResposta = false;
	},
	get abrindo(): boolean {
		return abrindo;
	},
	/** `null` até a primeira abertura. */
	get tela(): Component | null {
		return tela;
	},
	/** A resposta terminou com o painel fechado. */
	get chegouResposta(): boolean {
		return chegouResposta;
	},
	/**
	 * A conversa está na tela, no painel ou na página dela. Vale o endereço, que muda um instante
	 * antes da tela: o que chega no meio da troca também é avisado.
	 */
	get aVista(): boolean {
		return aberto || location.pathname.startsWith('/assistente');
	},

	/** Quem aproxima o dedo ou o mouse já começa a baixar. */
	preparar(): void {
		void baixar().catch(() => {});
	},
	async abrir(): Promise<void> {
		abrindo = true;
		try {
			await baixar();
			this.aberto = true;
		} catch {
			toasts.erro('Não foi possível abrir a conversa. Verifique a conexão e tente de novo.');
		} finally {
			abrindo = false;
		}
	},
	/** A resposta terminou. Com a conversa à vista não há o que avisar. */
	avisarResposta(): void {
		if (!this.aVista) chegouResposta = true;
	}
};

aoSair(() => {
	aberto = false;
	chegouResposta = false;
});
