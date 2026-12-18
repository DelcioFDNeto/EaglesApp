import { DESPEDIDA_PADRAO } from '$shared/hall/visual';
import type { Etapa } from './sequencia';

/** O nome da categoria como a cerimônia mostra: sem espaços nas pontas, ou "Categoria N". */
export function nomeDaCategoria(c: { nome: string }, indice: number): string {
	return c.nome.trim() || `Categoria ${indice + 1}`;
}

/** O anúncio da tela da categoria, com o título temático antes do nome quando há um. */
export function anuncioDaCategoria(
	c: { nome: string; tituloTematico: string },
	indice: number
): string {
	const nome = nomeDaCategoria(c, indice);
	const tema = c.tituloTematico.trim();
	return tema ? `Categoria: ${tema} — ${nome}` : `Categoria: ${nome}`;
}

/** A despedida escrita pela equipe ou, em branco, a padrão. */
export function despedidaDaNoite(e: { despedida: string }): string {
	return e.despedida.trim() || DESPEDIDA_PADRAO;
}

/** O anúncio do encerramento: a despedida, seguida da mensagem, se houver. */
export function anuncioDoEncerramento(e: { despedida: string; mensagem: string }): string {
	return [despedidaDaNoite(e), e.mensagem.trim()].filter(Boolean).join(' — ');
}

/** O anúncio acessível de um troféu ou conquista individual na cerimônia. */
export function anuncioDoTrofeu(
	t: { nome: string; evento?: { titulo: string } | null },
	indice: number,
	total: number
): string {
	const nome = t.nome.trim() || `Troféu ${indice + 1}`;
	const evento = t.evento?.titulo.trim() ?? '';
	const prefixo = total > 1 ? `Troféu ${indice + 1} de ${total}` : 'Troféu do ano';
	return evento ? `${prefixo}: ${nome} — ${evento}` : `${prefixo}: ${nome}`;
}

const TELAS_COM_RODAPE: ReadonlySet<Etapa['tipo']> = new Set([
	'categorias',
	'trofeus',
	'trofeu',
	'categoria',
	'indicados',
	'suspense',
	'vencedor'
]);

/** O rodapé da equipe aparece nas telas com a cortina aberta, entre a abertura e o encerramento. */
export function mostraRodape(tipo: Etapa['tipo']): boolean {
	return TELAS_COM_RODAPE.has(tipo);
}
