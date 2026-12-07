import { describe, expect, it } from 'vitest';
import { foraDoCache } from '../../src/lib/cache/fora-do-cache';

describe('o que o service worker nunca guarda', () => {
	it('a autenticação', () => {
		for (const caminho of ['/entrar', '/convite/abc', '/sair', '/api/health']) {
			expect(foraDoCache(caminho), caminho).toBe(true);
		}
	});
	it('a gestão do Eagles Awards, que traz os vencedores antes da cerimônia', () => {
		expect(foraDoCache('/api/hall/premiacoes')).toBe(true);
		expect(foraDoCache('/api/hall/premiacoes/2026')).toBe(true);
		expect(foraDoCache('/api/hall/premiacoes/2026/publicar')).toBe(true);
	});
	it('os resultados publicados, os troféus e as telas continuam disponíveis sem internet', () => {
		for (const caminho of ['/api/hall/resultados/2026', '/api/hall/trofeus', '/hall-da-fama']) {
			expect(foraDoCache(caminho), caminho).toBe(false);
		}
	});
});
