import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Page } from '@playwright/test';
import { autorizacao } from './helpers';

/**
 * Um Ollama de mentira, para ver a resposta chegar aos poucos sem um modelo de verdade: o teste diz
 * cada pedaço. `perguntas` guarda o que o servidor do app mandou, e `audios`, a voz que ele mandou
 * ouvir. Também lista e baixa modelos.
 */
export async function ollamaFalso() {
	const linha = (corpo: unknown) => `${JSON.stringify(corpo)}\n`;
	const perguntas: string[] = [];
	const audios: Buffer[] = [];
	const modelos: Array<{ name: string; size: number; capabilities?: string[] }> = [];
	let resposta: ServerResponse | null = null;
	let baixando: { res: ServerResponse; modelo: string } | null = null;
	let abertas = 0;
	const servidor = createServer(async (req, res) => {
		let corpo = '';
		for await (const parte of req) corpo += String(parte);
		if (req.url === '/api/version') return void res.end(JSON.stringify({ version: '0.40.25' }));
		if (req.url === '/api/tags') return void res.end(JSON.stringify({ models: modelos }));
		if (req.url === '/api/ps') {
			const rodando = modelos.map((m) => ({ name: m.name, size: 3_900_000_000 }));
			return void res.end(JSON.stringify({ models: rodando }));
		}
		if (req.url === '/api/pull') {
			baixando = { res, modelo: (JSON.parse(corpo) as { model: string }).model };
			return void res.write(linha({ status: 'pulling manifest' }));
		}
		const { messages } = JSON.parse(corpo) as {
			messages: Array<{ role: string; content: string; images?: string[] }>;
		};
		// Nada, ou só as instruções: é o app carregando o modelo antes da pergunta.
		if (messages.every((m) => m.role === 'system')) {
			res.end(linha({ message: { content: '' }, done: true, done_reason: 'length' }));
			return;
		}
		const [audio] = messages.at(-1)!.images ?? [];
		if (audio) audios.push(Buffer.from(audio, 'base64'));
		else perguntas.push(messages.at(-1)!.content);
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
	const pedidoDeBaixar = async () => {
		await expect.poll(() => baixando !== null).toBe(true);
		return baixando!;
	};
	return {
		url: `http://127.0.0.1:${port}`,
		perguntas,
		audios,
		/** Os que o servidor tem baixados. */
		modelos,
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
		async baixou(completed: number, total: number) {
			const { res } = await pedidoDeBaixar();
			res.write(linha({ status: 'pulling pesos', digest: 'sha256:pesos', total, completed }));
		},
		async terminarDeBaixar(size: number) {
			const { res, modelo } = await pedidoDeBaixar();
			baixando = null;
			modelos.push({ name: modelo, size });
			res.end(linha({ status: 'success' }));
		},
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
