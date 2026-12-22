/**
 * Os modelos 3D dos troféus exclusivos baixam uma vez, têm prazo para chegar e não guardam a
 * falha: na próxima vez que o troféu aparece, baixam de novo, sem recarregar a página.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	carregarModeloExclusivo,
	PRAZO_MODELO_MS
} from '../../src/lib/hall/three/modelo-exclusivo';
import { MODELOS_EXCLUSIVOS } from '../../src/lib/shared/hall/colecao';

const arquivo = (url: string) => new Uint8Array(readFileSync(join('static', url)));
const enigma = MODELOS_EXCLUSIVOS[0]!.glbUrl;
const modeloPronto = async () => new Response(arquivo(enigma));

/** Troca a rede por respostas em ordem: cada pedido consome uma. */
function rede(...respostas: ((url: string, opcoes?: RequestInit) => Promise<Response>)[]) {
	const pedidos = vi.fn((url: string, opcoes?: RequestInit) => {
		const responder = respostas[pedidos.mock.calls.length - 1];
		if (!responder) throw new Error(`pedido a mais: ${url}`);
		return responder(url, opcoes);
	});
	vi.stubGlobal('fetch', pedidos);
	return pedidos;
}

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('modelo 3D do troféu exclusivo', () => {
	it('cada modelo do catálogo abre com as peças dele', async () => {
		rede(...MODELOS_EXCLUSIVOS.map(() => async (url: string) => new Response(arquivo(url))));
		for (const { chave, glbUrl } of MODELOS_EXCLUSIVOS) {
			const modelo = await carregarModeloExclusivo(glbUrl);
			let malhas = 0;
			modelo?.traverse((parte) => {
				if ('isMesh' in parte) malhas += 1;
			});
			expect(malhas, chave).toBeGreaterThan(0);
		}
	});

	it('dois troféus com o mesmo modelo baixam uma vez só', async () => {
		const pedidos = rede(modeloPronto);
		const [um, outro] = await Promise.all([
			carregarModeloExclusivo('/repetido.glb'),
			carregarModeloExclusivo('/repetido.glb')
		]);
		expect(um).not.toBeNull();
		expect(outro).toBe(um);
		expect(await carregarModeloExclusivo('/repetido.glb')).toBe(um);
		expect(pedidos).toHaveBeenCalledTimes(1);
	});

	it.each([
		['a rede cai', async () => Promise.reject(new TypeError('Failed to fetch'))],
		['o servidor recusa', async () => new Response(arquivo(enigma), { status: 503 })],
		['vem a página do app no lugar do modelo', async () => new Response('<!doctype html>')]
	])('quando %s, não há modelo, e o próximo pedido tenta de novo', async (caso, falha) => {
		const url = `/${encodeURIComponent(caso)}.glb`;
		const pedidos = rede(falha, modeloPronto);
		expect(await carregarModeloExclusivo(url)).toBeNull();
		expect(await carregarModeloExclusivo(url)).not.toBeNull();
		expect(pedidos).toHaveBeenCalledTimes(2);
	});

	it('quando o leitor de modelos não baixa, o próximo pedido tenta de novo', async () => {
		const leitor = 'three/examples/jsm/loaders/GLTFLoader.js';
		vi.resetModules();
		vi.doMock(leitor, () => {
			throw new TypeError('Failed to fetch dynamically imported module');
		});
		const recarregado = await import('../../src/lib/hall/three/modelo-exclusivo');
		rede(modeloPronto, modeloPronto);
		expect(await recarregado.carregarModeloExclusivo(enigma)).toBeNull();
		vi.doUnmock(leitor);
		expect(await recarregado.carregarModeloExclusivo(enigma)).not.toBeNull();
	});

	it('quando o Three.js não baixa, a próxima cena tenta de novo', async () => {
		vi.resetModules();
		vi.doMock('three', () => {
			throw new TypeError('Failed to fetch dynamically imported module');
		});
		const { carregarThree } = await import('../../src/lib/hall/three/ambiente');
		await expect(carregarThree()).rejects.toThrow();
		vi.doUnmock('three');
		expect(await carregarThree()).toHaveProperty('WebGLRenderer');
	});

	it.each([
		['não responde', () => new Promise<Response>(() => {})],
		[
			'para no meio do download',
			async () => new Response(new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(4)) }))
		]
	])('quando o servidor %s, desiste no prazo e cancela o pedido', async (caso, parado) => {
		// O leitor de modelos é baixado sob demanda: deixa pronto antes de trocar o relógio.
		rede(modeloPronto);
		await carregarModeloExclusivo('/aquecimento.glb');

		vi.useFakeTimers();
		const url = `/${encodeURIComponent(caso)}.glb`;
		const pedidos = rede(parado, modeloPronto);
		let resultado: unknown = 'esperando';
		void carregarModeloExclusivo(url).then((modelo) => (resultado = modelo));

		await vi.advanceTimersByTimeAsync(PRAZO_MODELO_MS - 1);
		expect(resultado).toBe('esperando');
		await vi.advanceTimersByTimeAsync(1);
		expect(resultado).toBeNull();
		expect(pedidos.mock.calls[0]![1]?.signal?.aborted).toBe(true);

		vi.useRealTimers();
		expect(await carregarModeloExclusivo(url)).not.toBeNull();
	});
});
