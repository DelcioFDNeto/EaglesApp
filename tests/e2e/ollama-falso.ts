import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Page } from '@playwright/test';
import { autorizacao } from './helpers';

/**
 * Um Ollama de mentira, para ver a resposta chegar aos poucos sem um modelo de verdade: o teste diz
 * cada pedaço. `perguntas` guarda o que o servidor do app mandou.
 */
export async function ollamaFalso() {
	const linha = (corpo: unknown) => `${JSON.stringify(corpo)}\n`;
	const perguntas: string[] = [];
	let resposta: ServerResponse | null = null;
	let abertas = 0;
	const servidor = createServer(async (req, res) => {
		let corpo = '';
		for await (const parte of req) corpo += String(parte);
		const { messages } = JSON.parse(corpo) as {
			messages: Array<{ role: string; content: string }>;
		};
		// Só as instruções: é o app carregando o modelo antes da pergunta.
		if (messages.every((m) => m.role === 'system')) {
			res.end(linha({ message: { content: '' }, done: true, done_reason: 'length' }));
			return;
		}
		perguntas.push(messages.at(-1)!.content);
		abertas++;
		res.on('close', () => abertas--);
		resposta = res;
	});
	await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
	const { port } = servidor.address() as AddressInfo;

	/** Espera a pergunta chegar. */
	const pedido = async () => {
		await expect.poll(() => resposta !== null).toBe(true);
		return resposta!;
	};
	const encerrar = async (status: number, corpo: string) => {
		const res = await pedido();
		resposta = null;
		if (!res.headersSent) res.writeHead(status);
		res.end(corpo);
	};
	return {
		url: `http://127.0.0.1:${port}`,
		perguntas,
		/** Quantas respostas o servidor do app ainda espera. */
		abertas: () => abertas,
		async escrever(texto: string) {
			(await pedido()).write(linha({ message: { content: texto }, done: false }));
		},
		terminar: () =>
			encerrar(200, linha({ message: { content: '' }, done: true, done_reason: 'stop' })),
		falhar: () => encerrar(500, linha({ error: 'falha de teste' })),
		/** A pessoa parou: a próxima pergunta é outra. */
		esquecer: () => void (resposta = null),
		fechar: () => {
			servidor.closeAllConnections();
			return new Promise((ok) => servidor.close(ok));
		}
	};
}

/** Liga o assistente a este Ollama, ou volta ao app sem modelo (`null`). A página é do Master. */
export async function usarModelo(master: Page, url: string | null): Promise<void> {
	const salvo = await master.request.put('/api/admin/integracoes/ia', {
		headers: await autorizacao(master),
		data: url
			? { provedor: 'ollama', modelo: 'modelo-de-teste', baseUrl: url }
			: { provedor: 'deterministico' }
	});
	expect(salvo.ok()).toBe(true);
}
