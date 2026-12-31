/**
 * A casca é a página do app antes de qualquer tela: igual para todos os endereços e sem dado de
 * ninguém. Guardada no aparelho, abre na hora, com a rede que houver.
 */

/** Todos os arquivos que a página pede são desta versão. */
export function daMesmaVersao(html: string, doBuild: readonly string[]): boolean {
	const pedidos = html.match(/\/_app\/immutable\/[^"'\s]+/g) ?? [];
	return pedidos.length > 0 && pedidos.every((arquivo) => doBuild.includes(arquivo));
}

/**
 * O servidor já pôs uma tela dentro da página, como no desenvolvimento: ela só serve para o endereço
 * que foi pedido. É assim que o SvelteKit diz ao navegador quais partes já vêm prontas.
 */
export const comTelaMontada = (html: string) => html.includes('node_ids:');
