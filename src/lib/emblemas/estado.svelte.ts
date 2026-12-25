/**
 * Emblema novo: o que está à vista e quem avisa. Só isto vai no JS inicial. Conferir com a API e
 * desenhar o aviso chegam por import(), na primeira vez que a pessoa faz algo.
 */
import type { Component } from 'svelte';
import { aoSair } from '$lib/ao-sair';
import type { ChaveConquista, MarcaDoAparelho } from '$shared/conquistas';
import type { EmblemaGanho } from '$shared/emblemas';

/** O que o aviso mostra. Quem não coleciona emblemas vê as conquistas de antes. */
export type Novidade = { emblemas: EmblemaGanho[] } | { conquista: ChaveConquista };
type CartaoDoAviso = Component<{ novidade: Novidade; aoFechar: () => void }>;

/** O primeiro está à vista; os outros esperam a vez. */
let fila = $state.raw<Novidade[]>([]);
let Cartao = $state.raw<CartaoDoAviso>();
let ganhos = $state(0);
let mostrados: readonly string[] = [];

/** Sem o módulo (a rede caiu no meio de uma atualização), a API avisa na próxima vez. */
const usar = (fazer: (modulo: typeof import('./conferir')) => Promise<void>): void =>
	void import('./conferir').then(fazer).catch(() => {});

export const emblemas = {
	get novidade(): Novidade | null {
		return fila[0] ?? null;
	},

	get Cartao(): CartaoDoAviso | undefined {
		return Cartao;
	},

	/** Muda quando chega emblema novo: quem mostra os da pessoa busca de novo. */
	get ganhos(): number {
		return ganhos;
	},

	/** A pessoa fez algo que pode dar emblema. `marca`: o que só este aparelho sabe. */
	fez(marca?: MarcaDoAparelho): void {
		usar((m) => m.depoisDeFazer(marca));
	},

	/** Alguém abriu o app, já com a sessão. */
	abriu(): void {
		usar((m) => m.aoAbrir());
	},

	/** A tela aberta mostra estes ganhando cor: não precisam de aviso. Devolve como desfazer. */
	naTela(ids: readonly string[]): () => void {
		mostrados = ids;
		return () => (mostrados = []);
	},

	chegaram(novos: EmblemaGanho[], cartao: CartaoDoAviso): void {
		if (novos.length === 0) return;
		ganhos += 1;
		const semAviso = novos.filter((e) => !mostrados.includes(e.id));
		if (semAviso.length > 0) this.mostrar({ emblemas: semAviso }, cartao);
	},

	mostrar(novidade: Novidade, cartao: CartaoDoAviso): void {
		Cartao = cartao;
		fila = [...fila, novidade];
	},

	fechar(): void {
		fila = fila.slice(1);
	}
};

aoSair(() => (fila = []));
