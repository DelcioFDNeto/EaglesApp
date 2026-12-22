import { paginaComSessao } from './navegacao';

/**
 * Para onde ir depois de entrar. Quem abre um link do app sem sessão passa pela entrada (e, com
 * senha provisória, pela troca de senha) e segue para a página que queria abrir.
 *
 * O destino vai no endereço (`?destino=`), onde qualquer pessoa pode escrever: só vale o caminho de
 * uma página do próprio app, para um link da entrada não levar a outro site.
 */

const INICIO = '/inicio';
const ENTRADA = '/entrar';
const TROCA_DE_SENHA = '/conta/senha';

/** O caminho pedido, se for de uma página do app; senão, o Início. */
export function destinoSeguro(pedido: string | null | undefined): string {
	if (!pedido?.startsWith('/')) return INICIO;
	const base = 'https://app.invalid';
	let url: URL;
	try {
		url = new URL(pedido, base);
	} catch {
		return INICIO;
	}
	// O navegador lê "/\", tabulação e "/.//" como "//", que é outro site.
	if (url.origin !== base || url.pathname.startsWith('//')) return INICIO;
	return paginaComSessao(url.pathname) ? url.pathname + url.search + url.hash : INICIO;
}

function comDestino(rota: string, destino: string): string {
	return destino === INICIO ? rota : `${rota}?destino=${encodeURIComponent(destino)}`;
}

/** A entrada, lembrando a página de onde a pessoa vem. */
export function rotaDeEntrada(pagina: string): string {
	return comDestino(ENTRADA, destinoSeguro(pagina));
}

/** A troca da senha provisória, lembrando a página para onde a pessoa vai depois. */
export function rotaDaTrocaDeSenha(pedido: string | null | undefined): string {
	const destino = destinoSeguro(pedido);
	const jaEstaNela = destino === TROCA_DE_SENHA || destino.startsWith(`${TROCA_DE_SENHA}?`);
	return jaEstaNela ? destino : comDestino(TROCA_DE_SENHA, destino);
}
