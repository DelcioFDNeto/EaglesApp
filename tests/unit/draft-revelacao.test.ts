import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarRelogio } from '../../src/lib/draft/relogio';
import { draftsVistos, marcarDraftVisto } from '../../src/lib/draft/vistos';

describe('relógio da revelação', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	/** Conta em que ponto está um roteiro de três esperas de 100 ms. */
	function roteiro(relogio: ReturnType<typeof criarRelogio>) {
		const passos: string[] = [];
		void (async () => {
			for (const passo of ['um', 'dois', 'três']) {
				if (!(await relogio.esperar(100))) return passos.push('parou');
				passos.push(passo);
			}
		})();
		return passos;
	}

	it('espera o tempo pedido', async () => {
		const passos = roteiro(criarRelogio());
		await vi.advanceTimersByTimeAsync(99);
		expect(passos).toEqual([]);
		await vi.advanceTimersByTimeAsync(101);
		expect(passos).toEqual(['um', 'dois']);
	});

	it('pausado, não anda; ao seguir, espera só o que faltava', async () => {
		const relogio = criarRelogio();
		const passos = roteiro(relogio);
		await vi.advanceTimersByTimeAsync(60);
		relogio.pausar();
		await vi.advanceTimersByTimeAsync(5000);
		expect(passos).toEqual([]);
		relogio.seguir();
		await vi.advanceTimersByTimeAsync(39);
		expect(passos).toEqual([]);
		await vi.advanceTimersByTimeAsync(1);
		expect(passos).toEqual(['um']);
	});

	it('quem começa a esperar com o relógio pausado também aguarda', async () => {
		const relogio = criarRelogio();
		relogio.pausar();
		const passos = roteiro(relogio);
		await vi.advanceTimersByTimeAsync(500);
		expect(passos).toEqual([]);
		relogio.seguir();
		await vi.advanceTimersByTimeAsync(100);
		expect(passos).toEqual(['um']);
	});

	it('adiantar solta a espera de agora, mesmo pausado', async () => {
		const relogio = criarRelogio();
		const passos = roteiro(relogio);
		relogio.pausar();
		relogio.adiantar();
		await vi.advanceTimersByTimeAsync(0);
		expect(passos).toEqual(['um']);
	});

	it('parar encerra o roteiro, e nada mais acontece', async () => {
		const relogio = criarRelogio();
		const passos = roteiro(relogio);
		await vi.advanceTimersByTimeAsync(100);
		relogio.parar();
		await vi.advanceTimersByTimeAsync(1000);
		expect(passos).toEqual(['um', 'parou']);
		expect(await relogio.esperar(1)).toBe(false);
		expect(vi.getTimerCount()).toBe(0);
	});
});

describe('Drafts que a pessoa já viu neste aparelho', () => {
	function guarda(inicial: Record<string, string> = {}) {
		const dados = new Map(Object.entries(inicial));
		return {
			getItem: (k: string) => dados.get(k) ?? null,
			setItem: (k: string, v: string) => void dados.set(k, v)
		};
	}

	it('guarda por pessoa', () => {
		const g = guarda();
		marcarDraftVisto(g, 'ana', 'd1');
		marcarDraftVisto(g, 'ana', 'd2');
		marcarDraftVisto(g, 'ana', 'd1');
		expect([...draftsVistos(g, 'ana')].sort()).toEqual(['d1', 'd2']);
		expect(draftsVistos(g, 'bia').size).toBe(0);
	});

	it('esquece os mais antigos, para não crescer sem fim', () => {
		const g = guarda();
		for (let i = 0; i < 45; i++) marcarDraftVisto(g, 'ana', `d${i}`);
		const vistos = draftsVistos(g, 'ana');
		expect(vistos.size).toBe(30);
		expect(vistos.has('d44')).toBe(true);
		expect(vistos.has('d0')).toBe(false);
	});

	it('texto estragado ou guarda bloqueada não derruba a tela', () => {
		expect(draftsVistos(guarda({ 'eagles:draft-visto:ana': '{' }), 'ana').size).toBe(0);
		expect(draftsVistos(guarda({ 'eagles:draft-visto:ana': '{"a":1}' }), 'ana').size).toBe(0);
		const bloqueada = {
			getItem: () => {
				throw new Error('bloqueado');
			},
			setItem: () => {
				throw new Error('bloqueado');
			}
		};
		expect(draftsVistos(bloqueada, 'ana').size).toBe(0);
		expect(() => marcarDraftVisto(bloqueada, 'ana', 'd1')).not.toThrow();
	});
});
