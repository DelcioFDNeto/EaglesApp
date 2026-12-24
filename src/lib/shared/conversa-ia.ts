/**
 * Chat do Assistente: limites e formatos que a tela e o servidor dividem.
 */

/** Mensagens por pessoa por dia (contadas como `pergunta` no registro de uso da IA). */
export const LIMITE_DIARIO_MENSAGENS = 30;
/** Mensagens em cada envio, a nova incluída. */
export const MAX_HISTORICO = 12;
/** Tamanho máximo da mensagem nova. */
export const MAX_MENSAGEM = 500;
/** Cada mensagem anterior chega ao provedor com no máximo isto. */
export const CORTE_ANTERIOR = 3000;
/** Teto de uma mensagem anterior no corpo do pedido. */
export const MAX_ANTERIOR = 20_000;

export type MensagemConversa = { papel: 'pessoa' | 'assistente'; texto: string };

/** Um botão que leva à tela de que a resposta fala. */
export type Atalho = { rotulo: string; href: string };

export type RespostaConversa = {
	ok: true;
	resposta: string;
	topicos: string[];
	semPermissao: string[];
	provedor: string;
	modelo: string | null;
	aviso: string | null;
	restantes: number;
	/** Só nas respostas diretas; a API anterior não manda. */
	atalhos?: Atalho[];
};

/** Corta o texto em `max` caracteres e marca o corte com "…". */
export function cortar(texto: string, max: number = CORTE_ANTERIOR): string {
	return texto.length > max ? `${texto.slice(0, max)}…` : texto;
}
