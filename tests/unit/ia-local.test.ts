import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	baixarModelo,
	medirModeloLocal,
	pararBaixa,
	situacaoLocal,
	type Servidor
} from '$server/ia/local';
import type { ConfigProvedor } from '$server/ia/provedor';
import { INSTRUCOES } from '$server/ia/conversa';

/**
 * O modelo local visto de quem configura. As linhas do download e os erros foram copiados do
 * Ollama 0.40.25 baixando de um registro de verdade.
 */

const GB = 1_000_000_000;
const abertos: Array<() => Promise<void>> = [];

type Trata = (caminho: string, corpo: any, res: ServerResponse) => void | Promise<void>;

async function subir(trata: Trata) {
	const pedidos: Array<{ caminho: string; corpo: any; fechou: boolean }> = [];
	const servidor = createServer(async (req, res) => {
		let bruto = '';
		for await (const parte of req) bruto += String(parte);
		const pedido = {
			caminho: req.url!,
			corpo: bruto ? JSON.parse(bruto) : null,
			fechou: false
		};
		pedidos.push(pedido);
		res.on('close', () => (pedido.fechou = !res.writableEnded));
		await trata(pedido.caminho, pedido.corpo, res);
	});
	await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
	abertos.push(async () => {
		servidor.closeAllConnections();
		await new Promise((ok) => servidor.close(ok));
	});
	return { url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`, pedidos };
}

afterEach(async () => {
	pararBaixa();
	await Promise.all(abertos.splice(0).map((fechar) => fechar()));
});

const config = (baseUrl: string, extra: Partial<ConfigProvedor> = {}): ConfigProvedor => ({
	IA_PROVEDOR: 'ollama',
	IA_MODELO: 'gemma4:e2b',
	IA_ESFORCO: 'medium',
	IA_TIMEOUT_MS: 5_000,
	baseUrl,
	apiKey: null,
	ativo: true,
	...extra
});

const linha = (corpo: unknown) => `${JSON.stringify(corpo)}\n`;
const camada = (nome: string, total: number, completed?: number) =>
	linha({ status: `pulling ${nome}`, digest: `sha256:${nome}`, total, completed });

/** Uma máquina com folga, para o teste não depender do disco de quem roda. */
const folgado = async (): Promise<Servidor> => ({
	processadores: 4,
	memoria: 24 * GB,
	memoriaLivre: 18 * GB,
	discoLivre: 90 * GB
});

const TAGS = {
	models: [
		{ name: 'qwen3.5:2b', size: 1_900_000_000, capabilities: ['completion', 'tools'] },
		{ name: 'gemma4:e2b', size: 7_200_000_000, capabilities: ['completion'] },
		{ name: 'nomic-embed-text:latest', size: 270_000_000, capabilities: ['embedding'] },
		{ name: 'gpt-oss:120b-cloud', size: 384, remote_host: 'https://ollama.com:443' }
	]
};

describe('situação do modelo local', () => {
	it('versão, modelos baixados que conversam e a máquina', async () => {
		const s = await subir((caminho, _, res) => {
			res.end(JSON.stringify(caminho === '/api/version' ? { version: '0.40.25' } : TAGS));
		});
		expect(await situacaoLocal(config(`${s.url}/v1`), folgado)).toEqual({
			ok: true,
			versao: '0.40.25',
			modelos: [
				{ nome: 'gemma4:e2b', tamanho: 7_200_000_000 },
				{ nome: 'qwen3.5:2b', tamanho: 1_900_000_000 }
			],
			servidor: await folgado(),
			baixa: null
		});
		expect(s.pedidos.map((p) => p.caminho).sort()).toEqual(['/api/tags', '/api/version']);
	});

	it('servidor desligado: diz o endereço que tentou, e a máquina continua à vista', async () => {
		const r = await situacaoLocal(config('http://127.0.0.1:9'), folgado);
		expect(r).toMatchObject({
			ok: false,
			erro: 'Nada respondeu em http://127.0.0.1:9.',
			modelos: [],
			servidor: { processadores: 4 }
		});
	});

	it('outra coisa no endereço: não confunde com o Ollama', async () => {
		const s = await subir((_, __, res) => {
			res.end('<!doctype html><title>Outro site</title>');
		});
		expect(await situacaoLocal(config(s.url), folgado)).toMatchObject({
			ok: false,
			erro: `O que respondeu em ${s.url} não é o Ollama.`
		});
	});

	it('servidor em outra máquina: não mostra a memória daqui', async () => {
		vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
			Response.json(String(url).endsWith('/version') ? { version: '0.40.25' } : TAGS)
		);
		const r = await situacaoLocal(config('https://modelo.exemplo.com'), folgado);
		vi.restoreAllMocks();
		expect(r.ok).toBe(true);
		expect(r.servidor).toBeNull();
	});

	it('a máquina de verdade responde com números', async () => {
		const { servidor } = await situacaoLocal(config('http://127.0.0.1:9'));
		expect(servidor!.processadores).toBeGreaterThan(0);
		expect(servidor!.memoria).toBeGreaterThan(servidor!.memoriaLivre);
		expect(servidor!.discoLivre).toBeGreaterThan(0);
	});
});

describe('baixar um modelo', () => {
	const baixa = async (c: ConfigProvedor) => (await situacaoLocal(c, folgado)).baixa;

	it('soma as camadas, confere e termina', async () => {
		let res!: ServerResponse;
		const s = await subir((caminho, _, r) => {
			if (caminho !== '/api/pull') return void r.end('{}');
			res = r;
			r.write(linha({ status: 'pulling manifest' }));
		});
		const c = config(s.url);
		expect(baixarModelo(c, folgado)).toEqual({ ok: true });
		expect(await baixa(c)).toMatchObject({ modelo: 'gemma4:e2b', etapa: 'comecando', total: 0 });
		await vi.waitFor(() => expect(res).toBeDefined());
		expect(s.pedidos.find((p) => p.caminho === '/api/pull')!.corpo).toEqual({
			model: 'gemma4:e2b',
			stream: true
		});

		res.write(camada('pesos', 7 * GB));
		res.write(camada('pesos', 7 * GB, 2 * GB));
		await vi.waitFor(async () =>
			expect(await baixa(c)).toMatchObject({ etapa: 'baixando', baixado: 2 * GB, total: 7 * GB })
		);
		res.write(camada('pesos', 7 * GB, 7 * GB));
		res.write(camada('licenca', 9000, 9000));
		res.write(linha({ status: 'verifying sha256 digest' }));
		await vi.waitFor(async () =>
			expect(await baixa(c)).toMatchObject({ etapa: 'conferindo', baixado: 7 * GB + 9000 })
		);
		res.end(linha({ status: 'success' }));
		await vi.waitFor(async () => expect(await baixa(c)).toMatchObject({ etapa: 'pronto' }));
	});

	it('um de cada vez; pedir o mesmo de novo só acompanha', async () => {
		const s = await subir((caminho, _, r) => {
			if (caminho === '/api/pull') r.write(linha({ status: 'pulling manifest' }));
			else r.end('{}');
		});
		expect(baixarModelo(config(s.url), folgado)).toEqual({ ok: true });
		expect(baixarModelo(config(s.url), folgado)).toEqual({ ok: true });
		expect(baixarModelo(config(s.url, { IA_MODELO: 'qwen3.5:2b' }), folgado)).toEqual({
			ok: false,
			ocupado: true,
			erro: 'O servidor ainda está baixando gemma4:e2b. Espere terminar ou pare antes.'
		});
		await vi.waitFor(() =>
			expect(s.pedidos.filter((p) => p.caminho === '/api/pull')).toHaveLength(1)
		);
	});

	it('parar solta o Ollama na hora', async () => {
		const s = await subir((caminho, _, r) => {
			if (caminho === '/api/pull') r.write(camada('pesos', 7 * GB, GB));
			else r.end('{}');
		});
		const c = config(s.url);
		baixarModelo(c, folgado);
		await vi.waitFor(async () => expect(await baixa(c)).toMatchObject({ baixado: GB }));
		pararBaixa();
		expect(await baixa(c)).toBeNull();
		await vi.waitFor(() =>
			expect(s.pedidos.find((p) => p.caminho === '/api/pull')!.fechou).toBe(true)
		);
		expect(await baixa(c)).toBeNull();
	});

	it('não cabe no disco com folga para o banco e as fotos: para antes de encher', async () => {
		const s = await subir((caminho, _, r) => {
			if (caminho === '/api/pull') r.write(camada('pesos', 7.2 * GB, 0.2 * GB));
			else r.end('{}');
		});
		const c = config(s.url);
		const apertado = async () => ({ ...(await folgado()), discoLivre: 10 * GB });
		baixarModelo(c, apertado);
		await vi.waitFor(async () =>
			expect(await baixa(c)).toMatchObject({
				etapa: 'erro',
				erro: 'Faltam 7 GB para baixar e o disco tem 10 GB livres. O app precisa de 5 GB de folga para o banco e as fotos. Libere espaço e tente de novo.'
			})
		);
		await vi.waitFor(() =>
			expect(s.pedidos.find((p) => p.caminho === '/api/pull')!.fechou).toBe(true)
		);
	});

	it.each([
		[
			'pull model manifest: file does not exist',
			'O Ollama não tem um modelo chamado “gemma4:e2b”. Confira o nome.'
		],
		[
			'pull model manifest: Get "https://registry.ollama.ai/v2/library/qwen3.5/manifests/2b": dial tcp: lookup registry.ollama.ai: no such host',
			'O servidor não conseguiu chegar ao site do Ollama. Confira se ele tem saída para a internet e tente de novo.'
		],
		[
			'write /root/.ollama/models/blobs/sha256-x-partial: no space left on device',
			'Acabou o espaço no disco do servidor. Libere espaço e tente de novo.'
		],
		['algo novo', 'O download falhou: algo novo']
	])('erro "%s"', async (error, esperado) => {
		const s = await subir((caminho, _, r) => {
			r.end(caminho === '/api/pull' ? linha({ error }) : '{}');
		});
		const c = config(s.url);
		baixarModelo(c, folgado);
		await vi.waitFor(async () =>
			expect(await baixa(c)).toMatchObject({ etapa: 'erro', erro: esperado })
		);
		// Depois do erro, dá para tentar de novo.
		expect(baixarModelo(c, folgado)).toEqual({ ok: true });
	});

	it('conexão que cai no meio vira erro, e não um "baixando" para sempre', async () => {
		const s = await subir((caminho, _, r) => {
			if (caminho === '/api/pull') {
				r.write(camada('pesos', 7 * GB, GB));
				setTimeout(() => r.destroy(), 30);
			} else r.end('{}');
		});
		const c = config(s.url);
		baixarModelo(c, folgado);
		await vi.waitFor(async () =>
			expect(await baixa(c)).toMatchObject({
				etapa: 'erro',
				erro: 'A conexão com o Ollama caiu. O que já baixou fica guardado: tente de novo.'
			})
		);
	});

	it('modelo da nuvem ou nome estranho nem começa', () => {
		expect(
			baixarModelo(config('http://ollama:11434', { IA_MODELO: 'gpt-oss:120b-cloud' }), folgado)
		).toMatchObject({ ok: false, erro: expect.stringContaining('nuvem do Ollama') });
		for (const IA_MODELO of ['', 'a b', '../x', 'http://site/x', 'x"y'])
			expect(baixarModelo(config('http://ollama:11434', { IA_MODELO }), folgado)).toEqual({
				ok: false,
				erro: 'Confira o nome do modelo. Exemplo: gemma4:e4b-it-qat.'
			});
	});
});

describe('medir no servidor de verdade', () => {
	it('faz uma pergunta como as da equipe e conta os tempos e a memória', async () => {
		const s = await subir(async (caminho, _, r) => {
			if (caminho === '/api/ps') {
				return void r.end(
					JSON.stringify({ models: [{ name: 'gemma4:e2b', size: 3_900_000_000 }] })
				);
			}
			r.write(linha({ message: { content: 'Receba com ' }, done: false }));
			await new Promise((ok) => setTimeout(ok, 60));
			r.end(
				linha({
					model: 'gemma4:e2b',
					message: { content: 'um sorriso.' },
					done: true,
					done_reason: 'stop',
					load_duration: 8_200_000_000
				})
			);
		});
		const r = await medirModeloLocal(config(s.url));
		expect(r).toMatchObject({
			ok: true,
			provedor: 'ollama',
			modelo: 'gemma4:e2b',
			resposta: 'Receba com um sorriso.',
			cargaMs: 8200,
			memoria: 3_900_000_000
		});
		if (!r.ok) throw new Error('não mediu');
		expect(r.primeiraMs!).toBeLessThan(r.latenciaMs);
		const { messages } = s.pedidos.find((p) => p.caminho === '/api/chat')!.corpo;
		expect(messages[0]).toEqual({ role: 'system', content: INSTRUCOES });
		expect(messages[1].content).toContain('Pergunta: ');
	});

	it('o motivo da falha vem junto', async () => {
		const s = await subir((_, __, r) => {
			r.statusCode = 404;
			r.end(JSON.stringify({ error: "model 'gemma4:e2b' not found" }));
		});
		expect(await medirModeloLocal(config(s.url))).toMatchObject({
			ok: false,
			erro: 'O modelo “gemma4:e2b” ainda não foi baixado neste servidor.'
		});
	});
});
