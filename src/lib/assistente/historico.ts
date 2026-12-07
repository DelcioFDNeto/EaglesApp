/**
 * Chat do Assistente — as mensagens como a tela as guarda e o que vai em cada envio.
 */
import {
	CORTE_ANTERIOR,
	MAX_HISTORICO,
	MAX_MENSAGEM,
	cortar,
	type MensagemConversa
} from '$shared/conversa-ia';

export type ResultadoAviso = { tituloSugerido: string; textoApp: string; textoWhatsapp: string };

export type ResultadoAta = {
	resumo: string;
	decisoes: string[];
	tarefas: Array<{ descricao: string; responsavelSugerido: string | null }>;
};

/**
 * Uma mensagem na tela. `texto` é o que volta ao assistente como histórico;
 * os resultados dos atalhos guardam também o que o cartão mostra.
 */
export type MensagemTela =
	| { id: string; papel: 'pessoa'; texto: string }
	| { id: string; papel: 'assistente'; tipo: 'resposta'; texto: string; aviso: string | null }
	| { id: string; papel: 'assistente'; tipo: 'redigido'; texto: string; resultado: ResultadoAviso }
	| { id: string; papel: 'assistente'; tipo: 'ata'; texto: string; resultado: ResultadoAta }
	| { id: string; papel: 'assistente'; tipo: 'analise'; texto: string }
	| { id: string; papel: 'assistente'; tipo: 'sugestoes'; texto: string }
	| { id: string; papel: 'erro'; texto: string };

/** As últimas mensagens (sem os erros), cortadas, com a nova no fim: no máximo 12. */
export function historicoParaEnvio(
	anteriores: readonly MensagemTela[],
	nova: string
): MensagemConversa[] {
	const validas = anteriores.filter(
		(m): m is Exclude<MensagemTela, { papel: 'erro' }> => m.papel !== 'erro'
	);
	return [
		...validas
			.slice(-(MAX_HISTORICO - 1))
			.map((m) => ({ papel: m.papel, texto: cortar(m.texto, CORTE_ANTERIOR) })),
		{ papel: 'pessoa', texto: nova }
	];
}

/** Texto de 3 a 500 caracteres, e nunca durante a espera de uma resposta. */
export function podeEnviar(texto: string, enviando: boolean): boolean {
	const tamanho = texto.trim().length;
	return !enviando && tamanho >= 3 && tamanho <= MAX_MENSAGEM;
}

/** UUID v4, também onde `crypto.randomUUID` não existe (página fora de HTTPS). */
export function novoId(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
	const b = crypto.getRandomValues(new Uint8Array(16));
	b[6] = (b[6]! & 0x0f) | 0x40;
	b[8] = (b[8]! & 0x3f) | 0x80;
	const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
