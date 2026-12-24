/** Resposta que sai aos poucos: um `data:` de JSON por vez (Server-Sent Events). */
import type { EventoDaConversa } from '$shared/conversa-ia';

/** Proxy e operadora derrubam conexão calada; a linha que começa com ":" ninguém lê. */
const SINAL_DE_VIDA_MS = 15_000;

/**
 * `trabalhar` manda os eventos por `enviar`; `sinal` aborta quando quem lê vai embora. O status já
 * saiu como 200 quando algo falha, então o erro também é um evento.
 */
export function emEventos(
	trabalhar: (enviar: (evento: EventoDaConversa) => void, sinal: AbortSignal) => Promise<void>
): Response {
	const saiu = new AbortController();
	const bytes = new TextEncoder();
	const corpo = new ReadableStream<Uint8Array>({
		start(controle) {
			const escrever = (texto: string) => {
				if (!saiu.signal.aborted) controle.enqueue(bytes.encode(texto));
			};
			const enviar = (evento: EventoDaConversa) => escrever(`data: ${JSON.stringify(evento)}\n\n`);
			const vivo = setInterval(() => escrever(': ainda aqui\n\n'), SINAL_DE_VIDA_MS);
			void trabalhar(enviar, saiu.signal)
				.catch((erro) => {
					if (saiu.signal.aborted) return;
					console.error('[eventos] falha no meio da resposta', erro);
					enviar({
						tipo: 'erro',
						erro: 'Algo deu errado do nosso lado. Tente de novo em instantes.'
					});
				})
				.finally(() => {
					clearInterval(vivo);
					if (!saiu.signal.aborted) controle.close();
				});
		},
		cancel() {
			saiu.abort();
		}
	});
	return new Response(corpo, {
		headers: {
			'Content-Type': 'text/event-stream; charset=utf-8',
			// `no-transform`: comprimir pedaço pequeno não ajuda, e há proxy que os segura para comprimir.
			'Cache-Control': 'no-cache, no-transform'
		}
	});
}
