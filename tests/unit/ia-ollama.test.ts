import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { aquecerOllama, baseOllama, rodaForaDoServidor } from '$server/ia/ollama';
import { gerarRespostaLlm, listarModelosIa, type ConfigProvedor } from '$server/ia/provedor';

/**
 * Cliente do Ollama, contra um servidor de verdade que fala como ele: uma linha de JSON por
 * pedaço. As respostas e os erros foram copiados do Ollama 0.40.25.
 */

type Pedido = { caminho: string; corpo: Record<string, unknown>; fechou: boolean };
type Trata = (req: Pedido, res: ServerResponse, original: IncomingMessage) => void | Promise<void>;

const abertos: Array<() => Promise<void>> = [];

async function subir(trata: Trata) {
	const pedidos: Pedido[] = [];
	const servidor = createServer((req, res) => {
		let bruto = '';
		req.setEncoding('utf8');
		req.on('data', (t: string) => (bruto += t));
		req.on('end', () => {
			const pedido: Pedido = {
				caminho: req.url ?? '',
				corpo: bruto ? (JSON.parse(bruto) as Record<string, unknown>) : {},
				fechou: false
			};
			pedidos.push(pedido);
			res.on('close', () => (pedido.fechou = !res.writableEnded));
			void trata(pedido, res, req);
		});
	});
	await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
	abertos.push(
		() =>
			new Promise<void>((ok) => {
				servidor.closeAllConnections();
				servidor.close(() => ok());
			})
	);
	const { port } = servidor.address() as AddressInfo;
	return { url: `http://127.0.0.1:${port}`, pedidos };
}

const espera = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

async function ate(condicao: () => boolean, limite = 1500) {
	const fim = Date.now() + limite;
	while (!condicao()) {
		if (Date.now() > fim) throw new Error('não aconteceu a tempo');
		await espera(5);
	}
}

const pedaco = (texto: string) =>
	JSON.stringify({
		model: 'gemma4:e2b',
		message: { role: 'assistant', content: texto },
		done: false
	}) + '\n';
const fim = (extra: Record<string, unknown> = {}) =>
	JSON.stringify({
		model: 'gemma4:e2b',
		message: { role: 'assistant', content: '' },
		done: true,
		done_reason: 'stop',
		prompt_eval_count: 40,
		eval_count: 12,
		...extra
	}) + '\n';

function responder(res: ServerResponse, ...linhas: string[]) {
	res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
	for (const l of linhas) res.write(l);
	res.end();
}

const config = (baseUrl: string, extra: Partial<ConfigProvedor> = {}): ConfigProvedor => ({
	IA_PROVEDOR: 'ollama',
	IA_MODELO: 'gemma4:e2b',
	IA_ESFORCO: 'medium',
	IA_TIMEOUT_MS: 10_000,
	baseUrl,
	apiKey: null,
	ativo: true,
	...extra
});

const perguntar = (cfg: ConfigProvedor, extra: Record<string, unknown> = {}) =>
	gerarRespostaLlm({ system: 'Você é o assistente.', user: 'Pergunta: oi', config: cfg, ...extra });

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
	vi.restoreAllMocks();
	await Promise.all(abertos.splice(0).map((f) => f()));
});

describe('o pedido ao modelo local', () => {
	it('usa a rota própria do Ollama, com contexto de 8 mil e sem cortar calado', async () => {
		const s = await subir((_, res) => responder(res, pedaco('Oi, '), pedaco('tudo bem?'), fim()));
		const r = await perguntar(config(s.url), { maxTokens: 700, temperatura: 0.3 });

		expect(r).toEqual({
			ok: true,
			texto: 'Oi, tudo bem?',
			modelo: 'gemma4:e2b',
			tokens: 52,
			cargaMs: 0,
			cortada: false
		});
		expect(s.pedidos).toHaveLength(1);
		expect(s.pedidos[0]!.caminho).toBe('/api/chat');
		expect(s.pedidos[0]!.corpo).toEqual({
			model: 'gemma4:e2b',
			messages: [
				{ role: 'system', content: 'Você é o assistente.' },
				{ role: 'user', content: 'Pergunta: oi' }
			],
			stream: true,
			think: false,
			truncate: false,
			options: { num_ctx: 8192, num_predict: 700, temperature: 0.3 }
		});
	});

	it('para quando o modelo começa a escrever um bloco do pedido', async () => {
		const s = await subir((_, res) => responder(res, pedaco('Oi'), fim()));
		await perguntar(config(s.url), { pararEm: ['<dados>', '<telas>'] });
		expect(s.pedidos[0]!.corpo.options).toMatchObject({ stop: ['<dados>', '<telas>'] });
	});

	it.each([
		'http://ollama:11434',
		'http://ollama:11434/',
		'http://ollama:11434/v1',
		'http://ollama:11434/v1/chat/completions',
		'http://ollama:11434/api',
		'http://ollama:11434/api/chat',
		'http://ollama:11434/api/tags/'
	])('entende o endereço %s', (url) => {
		expect(baseOllama(url)).toBe('http://ollama:11434');
	});

	it('não confunde o nome do servidor com o caminho', () => {
		expect(baseOllama('http://api')).toBe('http://api');
		expect(baseOllama('http://api/api/chat')).toBe('http://api');
		expect(baseOllama('https://ia.exemplo.org/ollama/api/chat')).toBe(
			'https://ia.exemplo.org/ollama'
		);
	});

	it('sem endereço, usa o do serviço da própria VPS', () => {
		expect(baseOllama(null)).toBe('http://ollama:11434');
		expect(baseOllama('  ')).toBe('http://ollama:11434');
	});

	it('manda a chave só quando existe', async () => {
		const vistos: Array<string | undefined> = [];
		const s = await subir((_, res, req) => {
			vistos.push(req.headers.authorization);
			responder(res, pedaco('Oi.'), fim());
		});
		await perguntar(config(s.url));
		await perguntar(config(s.url, { apiKey: 'segredo' }));
		expect(vistos).toEqual([undefined, 'Bearer segredo']);
	});

	it('pedido em JSON leva o formato, sem limites de tamanho que o modelo não segue', async () => {
		const s = await subir((_, res) => responder(res, pedaco('{"texto":"Vem"}'), fim()));
		const r = await perguntar(config(s.url), {
			respostaJson: true,
			esquema: z.object({
				texto: z.string().trim().min(2).max(2000),
				tarefas: z.array(z.object({ quem: z.string().max(80).nullable().default(null) })).max(30)
			})
		});
		expect(r.ok && r.texto).toBe('{"texto":"Vem"}');
		expect(s.pedidos[0]!.corpo.format).toEqual({
			type: 'object',
			properties: {
				texto: { type: 'string' },
				tarefas: {
					type: 'array',
					items: {
						type: 'object',
						properties: { quem: { anyOf: [{ type: 'string' }, { type: 'null' }] } }
					}
				}
			},
			required: ['texto', 'tarefas']
		});
	});
});

describe('a resposta aos poucos', () => {
	it('entrega cada pedaço assim que chega, inclusive letra partida no meio', async () => {
		let continuar = () => {};
		const s = await subir(async (_, res) => {
			res.writeHead(200);
			res.write(pedaco('Oração'));
			await new Promise<void>((ok) => (continuar = ok));
			const resto = Buffer.from(pedaco(' é conversa') + fim());
			const meio = resto.indexOf('é') + 1; // no meio dos dois bytes do "é"
			res.write(resto.subarray(0, meio));
			await espera(20);
			res.end(resto.subarray(meio));
		});
		const chegou: string[] = [];
		const resposta = perguntar(config(s.url), { aoReceber: (t: string) => chegou.push(t) });

		await ate(() => chegou.length === 1);
		expect(chegou).toEqual(['Oração']);
		continuar();
		const r = await resposta;
		expect(chegou).toEqual(['Oração', ' é conversa']);
		expect(r.ok && r.texto).toBe('Oração é conversa');
	});

	it('o raciocínio do modelo não aparece', async () => {
		const pensando =
			JSON.stringify({
				message: { role: 'assistant', content: '', thinking: 'Vejamos' },
				done: false
			}) + '\n';
		const s = await subir((_, res) => responder(res, pensando, pedaco('Oi.'), fim()));
		const chegou: string[] = [];
		const r = await perguntar(config(s.url), { aoReceber: (t: string) => chegou.push(t) });
		expect(chegou).toEqual(['Oi.']);
		expect(r.ok && r.texto).toBe('Oi.');
	});

	it('avisa quando a resposta parou no limite de tamanho', async () => {
		const s = await subir((_, res) =>
			responder(res, pedaco('Uma lista'), fim({ done_reason: 'length' }))
		);
		const r = await perguntar(config(s.url));
		expect(r).toMatchObject({ ok: true, texto: 'Uma lista', cortada: true });
	});
});

describe('quando algo dá errado', () => {
	const recusa = async (status: number, erro: string) => {
		const s = await subir((_, res) => {
			res.writeHead(status, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify({ error: erro }));
		});
		return perguntar(config(s.url));
	};

	it('diz que o modelo ainda não foi baixado', async () => {
		expect(await recusa(404, "model 'gemma4:e2b' not found")).toEqual({
			ok: false,
			motivo: 'indisponivel',
			detalhe: 'O modelo “gemma4:e2b” ainda não foi baixado neste servidor.'
		});
	});

	it('diz que falta memória', async () => {
		const r = await recusa(
			500,
			'model requires more system memory (5.6 GiB) than is available (3.1 GiB)'
		);
		expect(r).toEqual({
			ok: false,
			motivo: 'indisponivel',
			detalhe:
				'O servidor não tem memória livre para o modelo “gemma4:e2b” (model requires more system memory (5.6 GiB) than is available (3.1 GiB)).'
		});
	});

	it('diz que o modelo não coube no limite de memória do container', async () => {
		const r = await recusa(500, 'llama-server process has terminated: signal: killed');
		expect(r).toEqual({
			ok: false,
			motivo: 'indisponivel',
			detalhe:
				'O modelo “gemma4:e2b” não coube na memória reservada para ele. Escolha um mais leve ou aumente o limite (IA_MEMORIA, no DEPLOY.md).'
		});
	});

	it('diz que o texto é longo demais, em vez de responder sobre um pedaço', async () => {
		const r = await recusa(
			400,
			'request (25312 tokens) exceeds the available context size (8192 tokens), try increasing it'
		);
		expect(r).toEqual({
			ok: false,
			motivo: 'indisponivel',
			detalhe: 'O texto é maior do que o modelo local consegue ler de uma vez.'
		});
	});

	it('servidor cheio vira "ocupado"', async () => {
		const r = await recusa(
			503,
			'server busy, please try again.  maximum pending requests exceeded'
		);
		expect(r).toMatchObject({ ok: false, motivo: 'ocupado' });
	});

	it('servidor desligado não vira exceção', async () => {
		const r = await perguntar(config('http://127.0.0.1:9'));
		expect(r).toEqual({
			ok: false,
			motivo: 'indisponivel',
			detalhe: 'O servidor do modelo não respondeu. Confira se ele está ligado e o endereço.'
		});
	});

	it('erro no meio da resposta aparece como falha', async () => {
		const s = await subir((_, res) =>
			responder(res, JSON.stringify({ error: 'llama runner process has terminated' }) + '\n')
		);
		const r = await perguntar(config(s.url));
		expect(r).toMatchObject({ ok: false, motivo: 'indisponivel' });
	});

	it('nada até o limite: desiste, libera o servidor e deixa o modelo carregando para a próxima', async () => {
		const s = await subir(() => {});
		const r = await perguntar(config(s.url, { IA_TIMEOUT_MS: 80 }));
		expect(r).toEqual({
			ok: false,
			motivo: 'carregando',
			detalhe:
				'O modelo passou do tempo limite sem responder. Se o servidor acabou de ligar, ele ainda está carregando: tente de novo em um minuto.'
		});
		await ate(() => s.pedidos[0]!.fechou);
		// Desistir da pergunta joga fora a carga: outra começa, sem ninguém esperando por ela.
		await ate(() => s.pedidos.length === 2);
		expect(s.pedidos[1]!.corpo.messages).toEqual([
			{ role: 'system', content: 'Você é o assistente.' }
		]);
	});

	it('o limite conta até o próximo pedaço, não a resposta inteira', async () => {
		const s = await subir(async (_, res) => {
			res.writeHead(200);
			for (const t of ['Um ', 'dois ', 'três ', 'quatro ', 'cinco']) {
				res.write(pedaco(t));
				await espera(60);
			}
			res.end(fim());
		});
		const r = await perguntar(config(s.url, { IA_TIMEOUT_MS: 150 }));
		expect(r).toMatchObject({ ok: true, texto: 'Um dois três quatro cinco', cortada: false });
	});

	it('parou no meio: fica com o que já chegou', async () => {
		const s = await subir((_, res) => {
			res.writeHead(200);
			res.write(pedaco('Comece por '));
			res.write(pedaco('Salmos 23.'));
		});
		const r = await perguntar(config(s.url, { IA_TIMEOUT_MS: 120 }));
		expect(r).toMatchObject({ ok: true, texto: 'Comece por Salmos 23.', cortada: true });
	});

	it('a pessoa desistiu: para na hora e libera o servidor', async () => {
		const s = await subir((_, res) => {
			res.writeHead(200);
			res.write(pedaco('Era uma vez '));
		});
		const saida = new AbortController();
		const resposta = perguntar(config(s.url), {
			sinal: saida.signal,
			aoReceber: () => saida.abort()
		});
		expect(await resposta).toEqual({ ok: false, motivo: 'cancelada' });
		await ate(() => s.pedidos[0]!.fechou);
	});
});

describe('uma pergunta por vez', () => {
	/** Servidor que só termina quando o teste manda, e conta quantos atendeu juntos. */
	async function devagar() {
		let juntos = 0;
		let maximo = 0;
		const soltar: Array<() => void> = [];
		const s = await subir(async (pedido, res) => {
			juntos++;
			maximo = Math.max(maximo, juntos);
			await new Promise<void>((ok) => soltar.push(ok));
			juntos--;
			const texto = (pedido.corpo.messages as Array<{ content: string }>)[1]!.content;
			responder(res, pedaco(texto), fim());
		});
		return { ...s, soltar, maximo: () => maximo };
	}

	it('atende por ordem de chegada e conta quem está na frente, até chegar a vez', async () => {
		const s = await devagar();
		const prontas: string[] = [];
		const naFrente: Record<string, number[]> = { a: [], b: [], c: [] };
		const pedir = (user: string) =>
			gerarRespostaLlm({
				system: 's',
				user,
				config: config(s.url),
				aoEsperar: (n) => naFrente[user]!.push(n)
			}).then((r) => prontas.push(r.ok ? r.texto : r.motivo));

		const todas = [pedir('a'), pedir('b'), pedir('c')];
		await ate(() => s.soltar.length === 1);
		expect(naFrente).toEqual({ a: [], b: [1], c: [2] });
		s.soltar[0]!();
		await ate(() => s.soltar.length === 2);
		expect(naFrente).toEqual({ a: [], b: [1, 0], c: [2, 1] });
		s.soltar[1]!();
		await ate(() => s.soltar.length === 3);
		s.soltar[2]!();
		await Promise.all(todas);

		expect(prontas).toEqual(['a', 'b', 'c']);
		expect(s.maximo()).toBe(1);
	});

	it('com fila grande responde "ocupado" na hora', async () => {
		const s = await devagar();
		const cinco = Array.from({ length: 5 }, () => perguntar(config(s.url)));
		await ate(() => s.soltar.length === 1);
		expect(await perguntar(config(s.url))).toMatchObject({ ok: false, motivo: 'ocupado' });
		for (let i = 0; i < 5; i++) {
			await ate(() => s.soltar.length === i + 1);
			s.soltar[i]!();
		}
		await Promise.all(cinco);
		expect(s.pedidos).toHaveLength(5);
	});

	it('quem desiste na fila não trava os outros', async () => {
		const s = await devagar();
		const saida = new AbortController();
		const a = perguntar(config(s.url));
		const b = perguntar(config(s.url), { sinal: saida.signal });
		const naFrente: number[] = [];
		const c = perguntar(config(s.url), { aoEsperar: (n: number) => naFrente.push(n) });
		await ate(() => s.soltar.length === 1);
		saida.abort();
		expect(await b).toEqual({ ok: false, motivo: 'cancelada' });
		expect(naFrente).toEqual([2, 1]);
		s.soltar[0]!();
		await ate(() => s.soltar.length === 2);
		s.soltar[1]!();
		expect((await a).ok && (await c).ok).toBe(true);
		expect(s.pedidos).toHaveLength(2);
	});
});

describe('nada sai do servidor', () => {
	it.each(['gpt-oss:120b-cloud', 'glm-4.6:cloud', 'deepseek-v3.1:671b-cloud'])(
		'recusa o modelo %s, que roda na nuvem',
		async (modelo) => {
			const s = await subir((_, res) => responder(res, pedaco('Oi'), fim()));
			const r = await perguntar(config(s.url, { IA_MODELO: modelo }));
			expect(r).toEqual({
				ok: false,
				motivo: 'indisponivel',
				detalhe: `O modelo “${modelo}” roda na nuvem do Ollama, fora do seu servidor. Escolha um modelo baixado.`
			});
			expect(s.pedidos).toHaveLength(0);
		}
	);

	it('recusa o endereço da nuvem', () => {
		expect(rodaForaDoServidor('https://ollama.com', 'gemma4:e2b')).toContain('nuvem do Ollama');
		expect(rodaForaDoServidor('https://api.ollama.com', 'gemma4:e2b')).toContain('nuvem do Ollama');
		expect(rodaForaDoServidor('http://ollama:11434', 'gemma4:e2b')).toBeNull();
		expect(rodaForaDoServidor('http://ollama:11434', 'cloudy:7b')).toBeNull();
	});

	it('a lista mostra só modelo baixado que conversa', async () => {
		const s = await subir((_, res) => {
			res.writeHead(200);
			res.end(
				JSON.stringify({
					models: [
						{ name: 'qwen3.5:2b', capabilities: ['completion', 'tools'] },
						{ name: 'nomic-embed-text:latest', capabilities: ['embedding'] },
						{ name: 'gpt-oss:120b-cloud', remote_host: 'https://ollama.com:443' },
						{ name: 'apelido:latest', remote_host: 'https://ollama.com:443' },
						{ name: 'gemma4:e2b' }
					]
				})
			);
		});
		const r = await listarModelosIa(config(`${s.url}/v1`));
		expect(s.pedidos[0]!.caminho).toBe('/api/tags');
		expect(r).toEqual({ ok: true, modelos: ['gemma4:e2b', 'qwen3.5:2b'] });
	});
});

describe('deixar o modelo pronto antes da pergunta', () => {
	it('carrega o modelo e lê as instruções, uma vez por minuto', async () => {
		const s = await subir((_, res) => responder(res, fim({ eval_count: 1 })));
		expect(await aquecerOllama(config(s.url), 'Instruções')).toBe(true);
		expect(await aquecerOllama(config(s.url), 'Instruções')).toBe(false);
		expect(s.pedidos).toHaveLength(1);
		expect(s.pedidos[0]!.corpo).toEqual({
			model: 'gemma4:e2b',
			messages: [{ role: 'system', content: 'Instruções' }],
			stream: true,
			think: false,
			truncate: false,
			options: { num_ctx: 8192, num_predict: 1, temperature: 0.3 }
		});
	});

	it('não entra na frente de quem já está perguntando', async () => {
		let soltar = () => {};
		const s = await subir(async (_, res) => {
			await new Promise<void>((ok) => (soltar = ok));
			responder(res, pedaco('Oi'), fim());
		});
		const pergunta = perguntar(config(s.url));
		await ate(() => s.pedidos.length === 1);
		expect(await aquecerOllama(config(s.url), 'Instruções')).toBe(false);
		soltar();
		expect((await pergunta).ok).toBe(true);
		expect(s.pedidos).toHaveLength(1);
	});

	it('tem prazo próprio: em disco lento, carregar passa do limite de uma pergunta', async () => {
		const s = await subir(async (_, res) => {
			await espera(200);
			responder(res, fim({ eval_count: 1 }));
		});
		expect(await aquecerOllama(config(s.url, { IA_TIMEOUT_MS: 80 }), 'Instruções')).toBe(true);
	});

	it('quem cansa de esperar a carga sabe que o modelo está carregando, e não ocupado', async () => {
		const s = await subir(() => {});
		const carga = aquecerOllama(config(s.url), 'Instruções');
		await ate(() => s.pedidos.length === 1);
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const pergunta = perguntar(config(s.url));
		await vi.advanceTimersByTimeAsync(60_000);
		vi.useRealTimers();
		expect(await pergunta).toMatchObject({ ok: false, motivo: 'carregando' });
		expect(s.pedidos).toHaveLength(1);
		expect(s.pedidos[0]!.fechou).toBe(false);
		await abertos.pop()!();
		expect(await carga).toBe(false);
	});

	it('servidor desligado, nuvem ou outro provedor: não faz nada', async () => {
		expect(await aquecerOllama(config('http://127.0.0.1:9'), 'x')).toBe(false);
		expect(await aquecerOllama(config('http://ollama:11434', { IA_MODELO: 'x:cloud' }), 'x')).toBe(
			false
		);
		expect(await aquecerOllama(config('http://ollama:11434', { IA_PROVEDOR: 'groq' }), 'x')).toBe(
			false
		);
	});
});
