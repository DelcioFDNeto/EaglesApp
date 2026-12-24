/** Lê a resposta que chega aos poucos (`$server/http/eventos`), mesmo com a letra partida ao meio. */
import type { EventoDaConversa } from '$shared/conversa-ia';

export async function* lerEventos(
	corpo: ReadableStream<Uint8Array>
): AsyncGenerator<EventoDaConversa> {
	const leitor = corpo.getReader();
	const texto = new TextDecoder();
	let resto = '';
	try {
		for (;;) {
			const { done, value } = await leitor.read();
			resto += done ? texto.decode() : texto.decode(value, { stream: true });
			const linhas = resto.split('\n');
			resto = linhas.pop() ?? '';
			for (const l of linhas) {
				if (l.startsWith('data: ')) yield JSON.parse(l.slice(6)) as EventoDaConversa;
			}
			if (done) return;
		}
	} finally {
		await leitor.cancel().catch(() => {});
	}
}
