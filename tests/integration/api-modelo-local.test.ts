/**
 * O modelo do nosso servidor, para quem configura: situação, download e medição. O Ollama aqui é
 * falso e fala como o 0.40.25; o que se prova é quem pode, o que fica registrado e o que volta.
 */

import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	auditLog,
	featureFlag,
	person as personTable,
	personRole as personRoleTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { resetEnvCache } from '../../src/lib/server/env';
import { pararBaixa } from '../../src/lib/server/ia/local';

import * as localRoute from '../../src/routes/api/admin/integracoes/ia/local/+server';
import * as baixarRoute from '../../src/routes/api/admin/integracoes/ia/baixar/+server';
import * as testarRoute from '../../src/routes/api/admin/integracoes/ia/testar/+server';
import * as iaRoute from '../../src/routes/api/admin/integracoes/ia/+server';
import * as healthRoute from '../../src/routes/api/health/+server';

let ctx: BancoDeTeste;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};

let ollama: Server;
let endereco = '';
let puxando: ServerResponse[] = [];
let puxou: string[] = [];

const linha = (corpo: unknown) => `${JSON.stringify(corpo)}\n`;

function req(token: string | null, method: 'POST' | 'PUT' | 'DELETE', body?: unknown) {
	const url = new URL('https://app.eagles.test/api/admin/integracoes/ia');
	return {
		request: new Request(url, {
			method,
			headers: {
				'Content-Type': 'application/json',
				...(token ? { Authorization: `Bearer ${token}` } : {})
			},
			body: body !== undefined ? JSON.stringify(body) : undefined
		}),
		url,
		params: {},
		locals: {},
		getClientAddress: () => '127.0.0.1'
	} as any;
}

const local = (extra: object = {}) => ({
	provedor: 'ollama',
	modelo: 'gemma4:e2b',
	baseUrl: endereco,
	...extra
});

async function criarPessoa(nome: string, papel: string, escopo: 'global' | 'self') {
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome, birthDate: '1995-05-05' })
		.returning({ id: personTable.id });
	await ctx.db.insert(userAccountTable).values({
		personId: p!.id,
		email: `${papel}@eagles.test`,
		passwordHash: await hashPassword('Senha12345')
	});
	await ctx.db
		.insert(personRoleTable)
		.values({ personId: p!.id, roleId: ctx.papeis[papel]!, scopeType: escopo, scopeId: null });
	return p!.id;
}

describe('modelo local (só o Master)', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
		for (const [papel, nome, escopo] of [
			['master', 'Fulano de Tal', 'global'],
			['lider', 'Ciclano Souza', 'global'],
			['membro', 'Beltrano', 'self']
		] as const) {
			id[papel] = await criarPessoa(nome, papel, escopo);
			tk[papel] = await tokenPara(ctx.db, id[papel]!);
		}

		ollama = createServer(async (r, res) => {
			let bruto = '';
			for await (const parte of r) bruto += String(parte);
			if (r.url === '/api/version') return void res.end(JSON.stringify({ version: '0.40.25' }));
			if (r.url === '/api/tags') {
				return void res.end(
					JSON.stringify({ models: [{ name: 'gemma4:e2b', size: 7_200_000_000 }] })
				);
			}
			if (r.url === '/api/ps') {
				return void res.end(
					JSON.stringify({ models: [{ name: 'gemma4:e2b', size: 3_900_000_000 }] })
				);
			}
			if (r.url === '/api/pull') {
				puxou.push(JSON.parse(bruto).model);
				puxando.push(res);
				return void res.write(linha({ status: 'pulling manifest' }));
			}
			res.end(
				linha({
					model: 'gemma4:e2b',
					message: { content: 'Receba com um sorriso.' },
					done: true,
					done_reason: 'stop',
					load_duration: 2_000_000_000
				})
			);
		});
		await new Promise<void>((ok) => ollama.listen(0, '127.0.0.1', ok));
		endereco = `http://127.0.0.1:${(ollama.address() as AddressInfo).port}`;
	}, 60_000);

	afterEach(() => {
		pararBaixa();
		puxando = [];
		puxou = [];
	});

	afterAll(async () => {
		ollama.closeAllConnections();
		await new Promise((ok) => ollama.close(ok));
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('sem entrar, 401; líder e membro, 403; nada chega ao Ollama', async () => {
		const pedir = (token: string | null) => [
			localRoute.POST(req(token, 'POST', local())),
			baixarRoute.POST(req(token, 'POST', local())),
			baixarRoute.DELETE(req(token, 'DELETE'))
		];
		for (const [token, status] of [
			[null, 401],
			[tk.lider!, 403],
			[tk.membro!, 403]
		] as const) {
			for (const res of await Promise.all(pedir(token))) expect(res.status).toBe(status);
		}
		expect(puxou).toEqual([]);
	});

	it('situação: modelos baixados, servidor e nenhum download', async () => {
		const res = await localRoute.POST(req(tk.master!, 'POST', local()));
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			ok: true,
			versao: '0.40.25',
			modelos: [{ nome: 'gemma4:e2b', tamanho: 7_200_000_000 }],
			servidor: { processadores: expect.any(Number), memoria: expect.any(Number) },
			baixa: null
		});
	});

	it('servidor desligado é uma resposta normal, com o motivo', async () => {
		const res = await localRoute.POST(
			req(tk.master!, 'POST', local({ baseUrl: 'http://127.0.0.1:9' }))
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			ok: false,
			erro: 'Nada respondeu em http://127.0.0.1:9.'
		});
	});

	it('baixa, acompanha, para, e registra quem pediu', async () => {
		const res = await baixarRoute.POST(req(tk.master!, 'POST', local()));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		await vi.waitFor(() => expect(puxou).toEqual(['gemma4:e2b']));

		const outro = await baixarRoute.POST(req(tk.master!, 'POST', local({ modelo: 'qwen3.5:2b' })));
		expect(outro.status).toBe(409);
		expect((await outro.json()).erro).toContain('ainda está baixando gemma4:e2b');

		puxando[0]!.write(
			linha({ status: 'pulling x', digest: 'sha256:x', total: 100_000, completed: 40_000 })
		);
		await vi.waitFor(async () => {
			const d = await (await localRoute.POST(req(tk.master!, 'POST', local()))).json();
			expect(d.baixa).toMatchObject({ etapa: 'baixando', baixado: 40_000, total: 100_000 });
		});

		expect((await baixarRoute.DELETE(req(tk.master!, 'DELETE'))).status).toBe(200);
		const depois = await (await localRoute.POST(req(tk.master!, 'POST', local()))).json();
		expect(depois.baixa).toBeNull();

		const registros = await ctx.db
			.select()
			.from(auditLog)
			.where(eq(auditLog.action, 'integracao.modelo_baixado'));
		expect(registros).toHaveLength(1);
		expect(registros[0]).toMatchObject({
			actorPersonId: id.master,
			after: { modelo: 'gemma4:e2b' }
		});
	});

	it('nome inválido, nuvem do Ollama e outro provedor não baixam nada', async () => {
		for (const corpo of [
			local({ modelo: 'nome com espaço' }),
			local({ modelo: 'gpt-oss:120b-cloud' }),
			{ provedor: 'deterministico' }
		]) {
			const res = await baixarRoute.POST(req(tk.master!, 'POST', corpo));
			expect(res.status).toBe(400);
			expect((await res.json()).erro).toBeTruthy();
		}
		expect((await localRoute.POST(req(tk.master!, 'POST', { provedor: 'groq' }))).status).toBe(400);
		expect(puxou).toEqual([]);
	});

	it('testar mede o tempo e a memória no servidor', async () => {
		const res = await testarRoute.POST(req(tk.master!, 'POST', local()));
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({
			ok: true,
			provedor: 'ollama',
			modelo: 'gemma4:e2b',
			resposta: 'Receba com um sorriso.',
			cargaMs: 2000,
			memoria: 3_900_000_000
		});
	});

	describe('o vigia pergunta pelo modelo sem entrar na conta', () => {
		const saude = async (consulta: string) => {
			const url = new URL(`https://app.eagles.test/api/health${consulta}`);
			const res = await healthRoute.GET({ request: new Request(url), url } as any);
			expect(res.status).toBe(200);
			return res.json();
		};
		const salvar = async (corpo: object) => {
			const res = await iaRoute.PUT(req(tk.master!, 'PUT', corpo));
			expect(res.status).toBe(200);
		};
		const ligar = (enabled: boolean) =>
			ctx.db
				.insert(featureFlag)
				.values({ teamId: ctx.teamId, key: 'ia_assistente', enabled })
				.onConflictDoUpdate({
					target: [featureFlag.teamId, featureFlag.key],
					set: { enabled }
				});

		it('diz se ele está pronto, e só quando perguntam', async () => {
			await ligar(true);
			await salvar(local());
			expect(await saude('?ia=1')).toMatchObject({ status: 'ok', banco: true, ia: true });
			expect(Object.keys(await saude('')).sort()).toEqual(['banco', 'latenciaMs', 'status']);
		});

		it('modelo que ninguém baixou, ou Ollama parado, conta como fora', async () => {
			await ligar(true);
			await salvar(local({ modelo: 'gemma4:e4b-it-qat' }));
			expect((await saude('?ia=1')).ia).toBe(false);
			await salvar(local({ baseUrl: 'http://127.0.0.1:9' }));
			expect((await saude('?ia=1')).ia).toBe(false);
		});

		it('não vigia o que ninguém usa', async () => {
			await ligar(true);
			await salvar({ provedor: 'deterministico' });
			expect((await saude('?ia=1')).ia).toBeNull();
			await salvar(local({ baseUrl: 'http://127.0.0.1:9' }));
			await ligar(false);
			expect((await saude('?ia=1')).ia).toBeNull();
		});
	});
});
