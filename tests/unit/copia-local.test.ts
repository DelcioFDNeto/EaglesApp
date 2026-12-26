import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** O IndexedDB do aparelho, na memória. */
const guardado = new Map<string, { dado: unknown; atualizadoEm: number }>();
vi.mock('../../src/lib/cache/indexeddb', () => ({
	cacheSalvar: async (_store: string, chave: string, dado: unknown) =>
		void guardado.set(chave, { dado, atualizadoEm: Date.now() }),
	cacheLer: async (_store: string, chave: string) => guardado.get(chave) ?? null,
	cacheLimparTudo: async () => guardado.clear()
}));

const apiFetch = vi.fn<(caminho: string) => Promise<Response>>();
vi.mock('$lib/api', () => ({ apiFetch: (caminho: string) => apiFetch(caminho) }));

import {
	buscarComCache,
	limparCacheLocal,
	mesmaPessoa,
	sincronizarEspecialidades
} from '../../src/lib/cache/sync';

const FULANO = { nome: 'Fulano de Tal' };
const BELTRANA = { nome: 'Beltrana Moura' };

const internet = (onLine: boolean) => vi.stubGlobal('navigator', { onLine });
const responde = (dados: unknown) => async () => Response.json(dados);
/** A resposta que só chega quando o teste manda. */
function respostaPresa(dados: unknown): () => void {
	let entregar = () => {};
	apiFetch.mockImplementationOnce(
		() => new Promise((ok) => (entregar = () => ok(Response.json(dados))))
	);
	return () => entregar();
}

const SABADO = new Date('2026-12-19T10:00:00Z');
const OUTRO_SABADO = new Date('2026-12-26T18:00:00Z');

beforeEach(() => {
	vi.useFakeTimers({ now: SABADO });
	internet(true);
	guardado.clear();
	apiFetch.mockReset();
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('sem internet, a última cópia', () => {
	it('vale mesmo dias depois, e diz de quando é', async () => {
		apiFetch.mockImplementation(responde(FULANO));
		expect(await buscarComCache('/api/inicio')).toEqual({ dados: FULANO });

		vi.setSystemTime(OUTRO_SABADO);
		internet(false);
		expect(await buscarComCache('/api/inicio')).toEqual({ dados: FULANO, copiaDe: +SABADO });
	});

	it('serve também quando a rede cai no meio ou o servidor falha', async () => {
		apiFetch.mockImplementation(responde(FULANO));
		await buscarComCache('/api/pessoas/me');
		apiFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
		expect(await buscarComCache('/api/pessoas/me')).toEqual({ dados: FULANO, copiaDe: +SABADO });
		apiFetch.mockResolvedValueOnce(new Response('', { status: 503 }));
		expect(await buscarComCache('/api/pessoas/me')).toEqual({ dados: FULANO, copiaDe: +SABADO });
	});

	it('sem cópia nenhuma, diz se faltou a internet ou o servidor', async () => {
		apiFetch.mockRejectedValue(new TypeError('Failed to fetch'));
		await expect(buscarComCache('/api/inicio')).rejects.toThrow('erro_ao_buscar');
		internet(false);
		await expect(buscarComCache('/api/inicio')).rejects.toThrow('sem_conexao');
	});
});

describe('quem sai da conta não deixa nada', () => {
	it('a resposta que chega depois da saída não é guardada nem devolvida', async () => {
		const entregar = respostaPresa(FULANO);
		const pedido = buscarComCache('/api/inicio');
		const aindaVale = mesmaPessoa();
		await limparCacheLocal();
		entregar();
		await expect(pedido).rejects.toThrow();
		expect(guardado.size).toBe(0);
		expect(aindaVale()).toBe(false);
		expect(mesmaPessoa()()).toBe(true);
	});

	it('o pedido de quem saiu também não recebe a cópia de quem entrou', async () => {
		let falhar = () => {};
		apiFetch.mockImplementationOnce(
			() => new Promise((_, erro) => (falhar = () => erro(new TypeError('Failed to fetch'))))
		);
		const pedido = buscarComCache('/api/inicio');
		await limparCacheLocal();
		apiFetch.mockImplementation(responde(BELTRANA));
		await buscarComCache('/api/inicio');
		falhar();
		await expect(pedido).rejects.toThrow();
		expect(guardado.get('/api/inicio')?.dado).toEqual(BELTRANA);
	});

	it('a renovação de quando a internet volta também não guarda', async () => {
		const entregas = ['perfil', 'aparelhos', 'início'].map((dado) => respostaPresa({ dado }));
		const renovacao = sincronizarEspecialidades();
		await limparCacheLocal();
		entregas.forEach((entregar) => entregar());
		await renovacao;
		expect(guardado.size).toBe(0);
	});
});
