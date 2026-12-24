/**
 * Algo foi gravado sem sair da tela em que a pessoa está: pelo Asa, no painel por cima dela. A tela
 * de baixo recarrega o que mostra.
 */
import { sessao } from '$lib/sessao.svelte';

const telas = new Set<() => void>();

/** Quem ouve recarrega também o menu (`sessao`). Devolve como parar de ouvir, para o `onMount`. */
export function aoMudar(recarregar: () => void): () => void {
	telas.add(recarregar);
	return () => void telas.delete(recarregar);
}

export function avisarMudanca(): void {
	if (telas.size === 0) void sessao.atualizar();
	telas.forEach((recarregar) => recarregar());
}
