/**
 * Estado global da conquista em tela, como o dos toasts. Quem celebra só diz
 * qual; a regra de "uma vez por pessoa neste aparelho" fica em `regras.ts`.
 */
import { browser } from '$app/environment';
import { api } from '$lib/api';
import { sessao } from '$lib/sessao.svelte';
import type { ChaveConquista, ConquistaGuardada } from '$shared/conquistas';
import { pessoaDoToken, reivindicar } from './regras';

/**
 * Leva as conquistas para o servidor, sem esperar. Se não der, elas continuam no aparelho e sobem
 * quando a pessoa abrir o perfil. O visitante não tem perfil: as dele sobem se virar membro.
 */
export function guardarNoServidor(conquistas: ConquistaGuardada[]): void {
	if (!sessao.dados?.permissoes.includes('person.view')) return;
	api.post('/api/conquistas', { conquistas }).catch(() => {});
}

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
		const agora = new Date();
		try {
			const pessoa = pessoaDoToken(localStorage.getItem('eagles_token'));
			if (!reivindicar(localStorage, pessoa, chave, agora)) return;
		} catch {
			// Armazenamento inacessível (navegação privada): sem conquista, sem erro.
			return;
		}
		guardarNoServidor([{ chave, em: agora.toISOString() }]);
		if (this.#atual) this.#fila.push(chave);
		else this.#atual = chave;
	}

	fechar(): void {
		this.#atual = this.#fila.shift() ?? null;
	}
}

export const conquista = new EstadoConquista();
