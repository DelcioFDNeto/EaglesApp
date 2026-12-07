import { afterEach, describe, expect, it, vi } from 'vitest';
import { aoMudarConexao, limparCacheLocal } from '../../src/lib/cache/sync';

describe('cache/sync', () => {
	const originalCaches = globalThis.caches;
	const originalWindow = globalThis.window;

	afterEach(() => {
		Object.defineProperty(globalThis, 'caches', {
			value: originalCaches,
			configurable: true,
			writable: true
		});
		Object.defineProperty(globalThis, 'window', {
			value: originalWindow,
			configurable: true,
			writable: true
		});
	});

	it('limparCacheLocal remove apenas caches de dados do Service Worker (eagles-dados-*)', async () => {
		const apagados: string[] = [];
		Object.defineProperty(globalThis, 'caches', {
			configurable: true,
			writable: true,
			value: {
				keys: vi.fn(async () => [
					'eagles-app-v1',
					'eagles-dados-v1',
					'eagles-dados-v2',
					'outro-cache'
				]),
				delete: vi.fn(async (chave: string) => {
					apagados.push(chave);
					return true;
				})
			}
		});

		await limparCacheLocal();
		expect(apagados).toEqual(['eagles-dados-v1', 'eagles-dados-v2']);
	});

	it('aoMudarConexao registra ouvintes globais na janela no máximo uma vez', () => {
		const addEventListener = vi.fn();
		Object.defineProperty(globalThis, 'window', {
			configurable: true,
			writable: true,
			value: { addEventListener }
		});

		const off1 = aoMudarConexao(() => {});
		const off2 = aoMudarConexao(() => {});
		off1();
		off2();

		expect(addEventListener).toHaveBeenCalledTimes(2);
		expect(addEventListener.mock.calls.map((c) => c[0])).toEqual(['online', 'offline']);
	});
});
