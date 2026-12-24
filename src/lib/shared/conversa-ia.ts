/**
 * Chat do Assistente: limites e formatos que a tela e o servidor dividem.
 */
import type { AcaoProposta } from './acoes-ia';

/** Mensagens por pessoa por dia (contadas como `pergunta` no registro de uso da IA). */
export const LIMITE_DIARIO_MENSAGENS = 30;
/** Mensagens em cada envio, a nova incluída. */
export const MAX_HISTORICO = 12;
/** Tamanho da mensagem nova: "Oi" já vale. */
export const MIN_MENSAGEM = 2;
export const MAX_MENSAGEM = 500;
/** Cada mensagem anterior chega ao provedor com no máximo isto. */
export const CORTE_ANTERIOR = 3000;
/** Teto de uma mensagem anterior no corpo do pedido. */
export const MAX_ANTERIOR = 20_000;

export type MensagemConversa = { papel: 'pessoa' | 'assistente'; texto: string };

/** Um botão da resposta: a tela de que ela fala, a passagem que ela cita ou um telefone. */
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
	/** Telas, passagens da Bíblia (`https:`) e telefones (`tel:`). A API anterior não manda. */
	atalhos?: Atalho[];
	/** O pedido, preenchido para a pessoa conferir. Só vem para quem pede com `?acoes=1`. */
	acao?: AcaoProposta;
};

/**
 * Com `Accept: text/event-stream`, a mesma resposta chega aos poucos. `fim` traz o texto inteiro e
 * conferido, que vale no lugar dos pedaços.
 */
export type EventoDaConversa =
	/** Quantas pessoas o modelo atende antes desta: chega de novo quando muda, até 0, que é a vez. */
	| { tipo: 'espera'; naFrente: number }
	| { tipo: 'pedaco'; texto: string }
	| { tipo: 'fim'; resposta: RespostaConversa }
	| { tipo: 'erro'; erro: string };

/** Corta o texto em `max` caracteres e marca o corte com "…". */
export function cortar(texto: string, max: number = CORTE_ANTERIOR): string {
	return texto.length > max ? `${texto.slice(0, max)}…` : texto;
}
