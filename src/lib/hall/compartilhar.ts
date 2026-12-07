import { toasts } from '$lib/toasts.svelte';

/**
 * Compartilha um deep-link do Hall pela folha nativa quando disponível,
 * ou copia para a área de transferência com retorno visual imediato.
 */
export async function compartilharLink(titulo: string, url: string): Promise<void> {
	if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
		try {
			await navigator.share({ title: titulo, url });
			return;
		} catch (e) {
			// Pessoa fechou a folha nativa de compartilhamento.
			if (e instanceof DOMException && e.name === 'AbortError') return;
		}
	}
	if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(url);
			toasts.sucesso('Link copiado');
			return;
		} catch {
			// Segue para aviso de erro se o navegador recusar o clipboard.
		}
	}
	toasts.erro('Não foi possível copiar o link.');
}
