/**
 * Categorias do encontro e nomes digitados na escala (peças puras, usadas no
 * servidor e na tela).
 */

/** Tamanho máximo do nome digitado na escala (o banco confere o mesmo). */
export const MAX_NOME_LIVRE = 80;

/**
 * Nome digitado à mão na escala, para quem não tem cadastro (ou "todos"):
 * sem espaços nas pontas e sem espaços repetidos. Vazio ou acima de 80
 * caracteres → null.
 */
export function normalizarNomeLivre(nome: string): string | null {
	const limpo = nome.trim().replace(/\s+/g, ' ');
	if (limpo.length === 0 || limpo.length > MAX_NOME_LIVRE) return null;
	return limpo;
}
