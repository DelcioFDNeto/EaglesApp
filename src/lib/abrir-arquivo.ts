import { buscarBlobUrl } from './api';
import { toasts } from './toasts.svelte';

/**
 * Abre em outra aba um arquivo que só sai com a sessão de quem pede. Se ele não vem, avisa: do
 * contrário, o toque pareceria não ter feito nada. `oQue` completa a frase ("o comprovante").
 */
export async function abrirArquivo(path: string, oQue: string): Promise<void> {
	let url: string | null;
	try {
		url = await buscarBlobUrl(path);
	} catch {
		toasts.erro(`Sem conexão. Não foi possível abrir ${oQue}.`);
		return;
	}
	if (url) window.open(url, '_blank', 'noopener,noreferrer');
	else toasts.erro(`Não foi possível abrir ${oQue}.`);
}
