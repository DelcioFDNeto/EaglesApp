/**
 * Estado global da conquista em tela, como o dos toasts. Quem celebra só diz
 * qual; a regra de "uma vez por pessoa neste aparelho" fica em `regras.ts`.
 */
import { browser } from '$app/environment';
import { pessoaDoToken, reivindicar, type ChaveConquista } from './regras';

class EstadoConquista {
	#atual = $state<ChaveConquista | null>(null);
	/** Conquistas que chegaram com outra em tela: aparecem em seguida. */
	#fila: ChaveConquista[] = [];

	get atual(): ChaveConquista | null {
		return this.#atual;
	}

	/** Mostra a conquista se for a primeira vez desta pessoa neste aparelho. */
	celebrar(chave: ChaveConquista): void {
		if (!browser) return;
		try {
			const pessoa = pessoaDoToken(localStorage.getItem('eagles_token'));
			if (!reivindicar(localStorage, pessoa, chave)) return;
		} catch {
			// Armazenamento inacessível (navegação privada): sem conquista, sem erro.
			return;
		}
		if (this.#atual) this.#fila.push(chave);
		else this.#atual = chave;
	}

	fechar(): void {
		this.#atual = this.#fila.shift() ?? null;
	}
}

export const conquista = new EstadoConquista();
