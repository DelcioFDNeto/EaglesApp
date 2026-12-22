import { buscarBlobUrl } from './api';
import { toasts } from './toasts.svelte';

/**
 * Abre em outra aba um arquivo que só sai com a sessão de quem pede. Se ele não vem, avisa: do
 * contrário, o toque pareceria não ter feito nada. `nome` é o que o arquivo é ("comprovante").
 */
export async function abrirArquivo(path: string, nome: string): Promise<void> {
	let url: string | null;
	try {
		url = await buscarBlobUrl(path);
	} catch {
		toasts.erro(`Sem conexão. Não foi possível abrir o ${nome}.`);
		return;
	}
	if (url) abrirOuBaixar(url, nome);
	else toasts.erro(`Não foi possível abrir o ${nome}.`);
}

/**
 * Abre em outra aba um arquivo já buscado. Se ele demorou a chegar depois do toque, o navegador
 * bloqueia a aba: aí o arquivo é baixado.
 */
export function abrirOuBaixar(url: string, nome: string): void {
	// Com `noopener`, `window.open` devolve null até quando abre: a aba é desligada do app aqui.
	const aba = window.open(url, '_blank');
	if (aba) aba.opener = null;
	else baixar(url, nome);
}

export function baixar(url: string, nome: string): void {
	const link = document.createElement('a');
	link.href = url;
	link.download = nome;
	document.body.appendChild(link);
	link.click();
	link.remove();
}
