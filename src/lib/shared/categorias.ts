/**
 * Categorias do encontro e nomes digitados na escala (peças puras, usadas no
 * servidor e na tela).
 */

import type { SituacaoNaEscala } from './escala';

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

/** Uma categoria do encontro com quem foi atribuído (pessoa do app ou nome digitado). */
export type CategoriaDoEvento = {
	responsabilidadeId: string;
	nome: string;
	itens: Array<{
		escalaId: string;
		personId: string | null;
		nome: string;
		/** Só para quem cuida da escala e para a própria pessoa; ausente para os demais. */
		situacao?: SituacaoNaEscala | null;
		motivoResposta?: string | null;
	}>;
};

const DATA_DA_LISTA = new Intl.DateTimeFormat('pt-BR', {
	timeZone: 'America/Sao_Paulo',
	day: '2-digit',
	month: '2-digit',
	year: '2-digit'
});

/**
 * A lista "precisamos providenciar" no formato que a liderança manda no grupo:
 * título e data, a frase do PG e uma linha por categoria (vazia quando ainda
 * não tem ninguém). Só nomes: nada de foto, telefone ou e-mail (RN-33).
 */
export function montarListaProvidenciar(e: {
	titulo: string;
	inicio: string | Date;
	ehPg: boolean;
	categorias: Array<{ nome: string; nomes: string[] }>;
}): string {
	const data = DATA_DA_LISTA.format(new Date(e.inicio));
	const linhas = e.categorias.map((c) =>
		c.nomes.length > 0 ? `• ${c.nome}: ${c.nomes.join(', ')}` : `• ${c.nome}:`
	);
	return [
		`${e.titulo} ${data}`,
		'',
		e.ehPg ? 'Se tiver PG, precisamos providenciar:' : 'Precisamos providenciar:',
		...linhas
	].join('\n');
}
