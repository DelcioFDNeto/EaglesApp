/**
 * Quem usa o app não digita a senha de novo: ele renova a sessão sozinho, uma vez por dia em cada
 * aparelho, e nunca traz de volta quem saiu.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const HORA = 3_600_000;
const DIA = 24 * HORA;
const AGORA = new Date(2026, 11, 23, 15, 0).getTime();

const jwt = (emitidoEm: number, extra: object = {}) =>
	`cab.${Buffer.from(
		JSON.stringify({ personId: 'p-1', iat: Math.floor(emitidoEm / 1000), ...extra })
	).toString('base64url')}.ass`;

const DE_ONTEM = jwt(AGORA - DIA);
const DE_HOJE = jwt(AGORA);

let guardado: string | null;
let pedidos: string[];
/** O que a API responde. Cada teste põe a sua. */
let resposta: () => Promise<Response>;

const comToken = (token: string | null) => async () => Response.json({ token });

/** Módulo novo a cada teste: ele lembra em memória quando tentou pela última vez. */
async function abrirApp() {
	vi.resetModules();
	return (await import('../../src/lib/renovar-sessao')).renovarSessao;
}

beforeEach(() => {
	guardado = DE_ONTEM;
	pedidos = [];
	resposta = comToken(DE_HOJE);
	vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
	vi.stubGlobal('localStorage', {
		getItem: () => guardado,
		setItem: (_chave: string, valor: string) => void (guardado = valor),
		removeItem: () => void (guardado = null)
	});
	vi.stubGlobal('fetch', (url: string, opts: RequestInit) => {
		pedidos.push(`${opts.method} ${url}`);
		return resposta();
	});
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('renovar a sessão de quem usa o app', () => {
	it('no primeiro uso do dia, troca o token pelo novo', async () => {
		const renovarSessao = await abrirApp();
		await renovarSessao();
		expect(pedidos).toEqual(['POST /api/auth/renovar']);
		expect(guardado).toBe(DE_HOJE);

		await renovarSessao();
		expect(pedidos).toHaveLength(1);
	});

	it('conta por dia, e não por 24 horas: quem abriu ontem à noite renova hoje cedo', async () => {
		guardado = jwt(new Date(2026, 11, 22, 22, 0).getTime());
		vi.setSystemTime(new Date(2026, 11, 23, 7, 0));
		await (
			await abrirApp()
		)();
		expect(guardado).toBe(DE_HOJE);
	});

	it.each([
		['token de hoje', DE_HOJE],
		['ninguém entrou', null],
		['token que não dá para ler', 'estragado']
	])('%s: não pede nada', async (_caso, token) => {
		guardado = token;
		await (
			await abrirApp()
		)();
		expect(pedidos).toEqual([]);
		expect(guardado).toBe(token);
	});

	it('duas telas pedindo ao mesmo tempo fazem um pedido só', async () => {
		const renovarSessao = await abrirApp();
		await Promise.all([renovarSessao(), renovarSessao()]);
		expect(pedidos).toHaveLength(1);
	});

	it('sem internet, tenta de novo na próxima vez', async () => {
		const renovarSessao = await abrirApp();
		resposta = () => Promise.reject(new TypeError('Failed to fetch'));
		await renovarSessao();
		expect(guardado).toBe(DE_ONTEM);

		resposta = comToken(DE_HOJE);
		await renovarSessao();
		expect(guardado).toBe(DE_HOJE);
	});

	it.each([
		['senha provisória', comToken(null)],
		['API antiga, sem a rota', async () => new Response('Not Found', { status: 404 })]
	])('%s: segue com o que tem e só tenta de novo uma hora depois', async (_caso, responder) => {
		const renovarSessao = await abrirApp();
		resposta = responder;
		await renovarSessao();
		await renovarSessao();
		expect(guardado).toBe(DE_ONTEM);
		expect(pedidos).toHaveLength(1);

		vi.setSystemTime(AGORA + HORA);
		await renovarSessao();
		expect(pedidos).toHaveLength(2);
	});

	it.each([
		['saiu', null],
		['deu lugar a outra pessoa', jwt(AGORA, { personId: 'p-2' })]
	])('quem %s enquanto a resposta vinha não volta a entrar', async (_caso, depois) => {
		resposta = async () => {
			guardado = depois;
			return Response.json({ token: DE_HOJE });
		};
		await (
			await abrirApp()
		)();
		expect(guardado).toBe(depois);
	});
});
