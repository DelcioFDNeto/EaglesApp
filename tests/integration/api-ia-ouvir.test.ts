/**
 * O Asa ouve: a voz vira texto num modelo do nosso servidor, qualquer que seja o provedor das
 * respostas, e nada dela fica guardado. O Ollama aqui é falso e fala como o 0.40.25.
 */
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { cenario } from './helpers/equipe';
import { tabelasCom } from './helpers/iscas';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { aiInteractionLog, featureFlag, setting } from '../../src/lib/server/db/schema';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	LIMITE_DIARIO_AUDIOS,
	MAX_SEGUNDOS,
	NAO_DEU_PARA_OUVIR,
	TAXA,
	montarWav
} from '../../src/lib/shared/audio-ia';
import * as ouvirRoute from '../../src/routes/api/ia/ouvir/+server';

type Chamada = { caminho: string; corpo: any; fechou: boolean };
type Modelo = { name: string; size?: number; capabilities?: string[] };

let ctx: BancoDeTeste;
let ollama: Server;
let endereco = '';
let chamadas: Chamada[] = [];
let modelos: Modelo[] = [];
let responder: (res: ServerResponse) => void;
const tk: Record<string, string> = {};
const { id, pessoa } = cenario(() => ctx);

const linha = (corpo: unknown) => `${JSON.stringify(corpo)}\n`;
const dizer = (texto: string) => (res: ServerResponse) => {
	for (const parte of texto.match(/.{1,5}/gs) ?? []) {
		res.write(linha({ model: 'm', message: { content: parte }, done: false }));
	}
	res.end(linha({ message: { content: '' }, done: true, done_reason: 'stop', eval_count: 9 }));
};
const OUVE = ['completion', 'vision', 'audio', 'tools', 'thinking'];

/** Dois segundos de um tom: para o servidor, voz. */
const voz = (segundos = 2, altura = 0.3) =>
	montarWav(
		Int16Array.from({ length: segundos * TAXA }, (_, i) =>
			Math.round(altura * 32767 * Math.sin((2 * Math.PI * 220 * i) / TAXA))
		)
	);

function pedido(quem: string | null, corpo?: BodyInit, extra: Record<string, string> = {}) {
	const url = new URL(`https://app.eagles.test/api/ia/ouvir${corpo ? '' : (extra.busca ?? '')}`);
	return {
		request: new Request(url, {
			method: corpo ? 'POST' : 'GET',
			headers: {
				...(quem ? { Authorization: `Bearer ${tk[quem]}` } : {}),
				...(corpo ? { 'Content-Type': extra.tipo ?? 'audio/wav' } : {})
			},
			body: corpo
		}),
		url,
		locals: {}
	} as never;
}

/** O último evento da resposta, ou o corpo de quem foi recusado antes. */
async function falar(quem: string | null, corpo: BodyInit = voz(), tipo?: string) {
	const r = await ouvirRoute.POST(pedido(quem, corpo, tipo ? { tipo } : {}));
	const bruto = await r.text();
	if (!r.headers.get('content-type')?.includes('event-stream')) {
		return { status: r.status, ...(JSON.parse(bruto) as { erro: string }) };
	}
	const eventos = bruto
		.split('\n')
		.filter((l) => l.startsWith('data: '))
		.map((l) => JSON.parse(l.slice(6)) as { tipo: string; texto?: string; erro?: string });
	return { status: r.status, ...eventos.at(-1)! };
}

const ouve = async (quem: string, busca = '') => {
	const r = await ouvirRoute.GET(pedido(quem, undefined, { busca }));
	return { status: r.status, ...((await r.json()) as { ouve?: boolean; erro?: string }) };
};

async function ligar(enabled: boolean) {
	await ctx.db
		.insert(featureFlag)
		.values({ teamId: ctx.teamId, key: 'ia_assistente', enabled })
		.onConflictDoUpdate({ target: [featureFlag.teamId, featureFlag.key], set: { enabled } });
}

async function configurar(value: Record<string, unknown> | null) {
	await ctx.db.delete(setting).where(eq(setting.key, 'ia_config'));
	if (value) {
		await ctx.db
			.insert(setting)
			.values({ teamId: ctx.teamId, key: 'ia_config', scopeType: 'global', value });
	}
}

const pediuParaOuvir = () => chamadas.filter((c) => c.corpo?.messages?.[0]?.images);
const usos = () => ctx.db.select().from(aiInteractionLog);

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	await pessoa('membro', 'Fulano de Tal', 'membro');
	await pessoa('visita', 'Ciclano Souza', 'visitante');
	for (const quem of Object.keys(id)) tk[quem] = await tokenPara(ctx.db, id[quem]!);
});

beforeEach(async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	chamadas = [];
	modelos = [{ name: 'gemma4:e4b-it-qat', size: 6_100_000_000, capabilities: OUVE }];
	responder = dizer('Quem vai no PG de sexta?');
	ollama = createServer((req, res) => {
		let corpo = '';
		req.on('data', (t: Buffer) => (corpo += t.toString()));
		req.on('end', () => {
			const chamada: Chamada = {
				caminho: req.url!,
				corpo: corpo ? JSON.parse(corpo) : null,
				fechou: false
			};
			chamadas.push(chamada);
			res.on('close', () => (chamada.fechou = !res.writableEnded));
			if (req.url === '/api/tags') return void res.end(JSON.stringify({ models: modelos }));
			if (chamada.corpo?.messages?.length === 0) {
				return void res.end(linha({ message: { content: '' }, done: true, done_reason: 'load' }));
			}
			responder(res);
		});
	});
	// Uma porta por teste: o que o servidor lembra de um não vale no outro.
	await new Promise<void>((ok) => ollama.listen(0, '127.0.0.1', ok));
	endereco = `http://127.0.0.1:${(ollama.address() as AddressInfo).port}`;
	process.env.OLLAMA_BASE_URL = endereco;
	await configurar({ provedor: 'ollama', modelo: 'gemma4:e4b-it-qat', baseUrl: endereco });
	await ligar(true);
	await ctx.db.delete(aiInteractionLog);
});

afterEach(async () => {
	vi.restoreAllMocks();
	delete process.env.OLLAMA_BASE_URL;
	ollama.closeAllConnections();
	await new Promise((ok) => ollama.close(ok));
});

afterAll(async () => {
	setTestDatabase(null);
	await ctx.fechar();
});

describe('quem pode falar com o Asa', () => {
	it('só quem pode usar o assistente, com ele ligado', async () => {
		expect((await falar(null)).status).toBe(401);
		expect((await falar('visita')).status).toBe(403);
		await ligar(false);
		expect((await falar('membro')).status).toBe(403);
		expect((await ouve('membro')).status).toBe(403);
		expect(chamadas).toEqual([]);
	});

	it('o microfone só aparece quando o modelo do nosso servidor ouve', async () => {
		expect(await ouve('membro')).toEqual({ status: 200, ouve: true });
		await ouve('membro');
		// A resposta vale por um minuto.
		expect(chamadas.map((c) => c.caminho)).toEqual(['/api/tags']);
	});

	it.each([
		['não ouve', () => (modelos = [{ name: 'gemma4:e4b-it-qat', capabilities: ['completion'] }])],
		['não foi baixado', () => (modelos = [])],
		['não diz o que sabe fazer', () => (modelos = [{ name: 'gemma4:e4b-it-qat' }])]
	])('nem com o modelo que %s', async (_, preparar) => {
		preparar();
		expect(await ouve('membro')).toEqual({ status: 200, ouve: false });
		expect(await falar('membro')).toMatchObject({ status: 503 });
		expect(pediuParaOuvir()).toEqual([]);
	});

	it('nem com o servidor do modelo desligado', async () => {
		await configurar({
			provedor: 'ollama',
			modelo: 'gemma4:e4b-it-qat',
			baseUrl: 'http://127.0.0.1:9'
		});
		expect(await ouve('membro')).toEqual({ status: 200, ouve: false });
	});

	it('ao tocar no microfone, o modelo já vai carregando', async () => {
		await ouve('membro', '?preparar=1');
		await vi.waitFor(() => expect(chamadas).toHaveLength(2));
		expect(chamadas[1]!.corpo).toMatchObject({
			model: 'gemma4:e4b-it-qat',
			messages: [],
			options: { num_ctx: 8192 }
		});
	});
});

describe('da voz para o texto', () => {
	it('manda só o som ao modelo e devolve o que foi dito', async () => {
		const wav = voz();
		expect(await falar('membro', wav)).toEqual({
			status: 200,
			tipo: 'fim',
			texto: 'Quem vai no PG de sexta?'
		});
		const [chamada] = pediuParaOuvir();
		expect(chamada!.caminho).toBe('/api/chat');
		expect(chamada!.corpo).toEqual({
			model: 'gemma4:e4b-it-qat',
			messages: [
				{
					role: 'user',
					content: expect.stringMatching(/^Transcribe the following speech segment in Portuguese/),
					images: [Buffer.from(wav).toString('base64')]
				}
			],
			stream: true,
			think: false,
			truncate: false,
			// O mesmo contexto da conversa: outro faria o modelo recarregar a cada troca.
			options: { num_ctx: 8192, num_predict: 128, temperature: 0 }
		});
	});

	it('com um serviço de fora respondendo à conversa, quem ouve continua sendo o nosso servidor', async () => {
		modelos = [
			{ name: 'outro:1b', size: 1_000_000_000, capabilities: ['completion'] },
			{ name: 'gemma4:e2b-it-qat', size: 4_300_000_000, capabilities: OUVE },
			{ name: 'gemma4:e4b-it-qat', size: 6_100_000_000, capabilities: OUVE }
		];
		process.env.IA_API_KEY = 'chave-do-servico-de-fora';
		try {
			await configurar({ provedor: 'gemini', modelo: 'gemini-flash-latest' });
			const saidas = vi.spyOn(globalThis, 'fetch');
			expect(await ouve('membro')).toEqual({ status: 200, ouve: true });
			expect(await falar('membro')).toMatchObject({ tipo: 'fim' });
			// O mais leve dos que ouvem.
			expect(pediuParaOuvir()[0]!.corpo.model).toBe('gemma4:e2b-it-qat');
			expect(saidas.mock.calls.length).toBeGreaterThan(1);
			for (const [url, opcoes] of saidas.mock.calls) {
				expect(String(url).startsWith(`${endereco}/`)).toBe(true);
				expect(JSON.stringify(opcoes?.headers)).not.toContain('chave-do-servico-de-fora');
			}
		} finally {
			delete process.env.IA_API_KEY;
		}
	});

	it('a nuvem do Ollama não ouve', async () => {
		modelos = [{ name: 'gemma4:cloud', capabilities: OUVE }];
		await configurar({ provedor: 'gemini', modelo: 'gemini-flash-latest' });
		expect(await ouve('membro')).toMatchObject({ ouve: false });
	});

	it('quem desiste libera o modelo', async () => {
		responder = () => {};
		const r = await ouvirRoute.POST(pedido('membro', voz()));
		await vi.waitFor(() => expect(pediuParaOuvir()).toHaveLength(1));
		await r.body!.cancel();
		await vi.waitFor(() => expect(pediuParaOuvir()[0]!.fechou).toBe(true));
	});

	it('o modelo falhou: diz o que fazer, e a tentativa não conta', async () => {
		responder = (res) => {
			res.writeHead(500);
			res.end(JSON.stringify({ error: 'falha de teste' }));
		};
		const r = await falar('membro');
		expect(r).toMatchObject({ status: 200, tipo: 'erro' });
		expect(r.erro).toMatch(/tente de novo/i);
		expect(await usos()).toEqual([]);
	});
});

describe('o que não chega ao modelo', () => {
	const recusado = async (corpo: BodyInit, status: number, tipo?: string) => {
		const r = await falar('membro', corpo, tipo);
		expect(r.status).toBe(status);
		expect(r.erro).toBeTruthy();
		expect(pediuParaOuvir()).toEqual([]);
		expect(await usos()).toEqual([]);
	};

	it('outro tipo de arquivo, mesmo com nome de áudio', async () => {
		await recusado(voz(), 400, 'audio/mpeg');
		await recusado(new Uint8Array(5000).fill(7), 400);
		await recusado('<html>oi</html>', 400);
	});

	it('mais de 30 segundos', async () => {
		await recusado(montarWav(new Int16Array(MAX_SEGUNDOS * TAXA + 1)), 413);
	});

	it('silêncio e chiado', async () => {
		await recusado(montarWav(new Int16Array(3 * TAXA)), 422);
		await recusado(voz(3, 0.002), 422);
	});
});

describe('quando não há fala', () => {
	it.each([
		['nada', ''],
		['as próprias instruções', 'Follow these specific instructions for formatting the answer:'],
		[
			'as instruções, de outro jeito',
			'* Only output the transcription, with no newlines.\n* When transcribing numbers, write the digits'
		]
	])('o modelo devolve %s, e a pessoa lê que não deu para ouvir', async (_, texto) => {
		responder = dizer(texto);
		expect(await falar('membro')).toEqual({ status: 200, tipo: 'erro', erro: NAO_DEU_PARA_OUVIR });
		// O modelo trabalhou: conta no limite do dia.
		expect(await usos()).toHaveLength(1);
	});
});

describe('o que fica guardado', () => {
	it('só que alguém usou o áudio, nunca o que foi dito', async () => {
		responder = dizer('O girassol da Beltrana floresceu');
		await falar('membro');
		const [uso] = await usos();
		expect(uso).toMatchObject({
			actorPersonId: id.membro,
			kind: 'audio',
			permissionUsed: 'ai.use_basic',
			provider: 'ollama',
			promptSummary: 'Áudio'
		});
		expect(await tabelasCom(ctx.cliente, 'girassol')).toEqual([]);
	});

	it(`cada pessoa fala até ${LIMITE_DIARIO_AUDIOS} vezes por dia, sem gastar as mensagens`, async () => {
		const usar = (kind: string, quantos: number) =>
			ctx.db.insert(aiInteractionLog).values(
				Array.from({ length: quantos }, () => ({
					teamId: ctx.teamId,
					actorPersonId: id.membro!,
					kind,
					permissionUsed: 'ai.use_basic',
					promptSummary: 'x'
				}))
			);
		await usar('pergunta', 30);
		await usar('audio', LIMITE_DIARIO_AUDIOS - 1);
		expect(await falar('membro')).toMatchObject({ tipo: 'fim' });
		expect(await falar('membro')).toMatchObject({ status: 429 });
		expect(pediuParaOuvir()).toHaveLength(1);
	});
});
