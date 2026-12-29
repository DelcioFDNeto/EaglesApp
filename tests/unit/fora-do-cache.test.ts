import { describe, expect, it } from 'vitest';
import { foraDoCache, vaiNaInstalacao } from '../../src/lib/cache/fora-do-cache';
import { ROSTO_DO_ASA } from '../../src/lib/ui/arte';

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
	it('as respostas e as sugestões da IA, que ficariam no aparelho', () => {
		expect(foraDoCache('/api/ia/status')).toBe(true);
		expect(foraDoCache('/api/ia/conversa')).toBe(true);
	});
	it('os resultados publicados, os troféus e as telas continuam disponíveis sem internet', () => {
		for (const caminho of ['/api/hall/resultados/2026', '/api/hall/trofeus', '/hall-da-fama']) {
			expect(foraDoCache(caminho), caminho).toBe(false);
		}
	});
});

describe('o que o app baixa ao instalar', () => {
	it('o rosto do Asa vai junto, porque está em toda tela', () => {
		expect(vaiNaInstalacao(ROSTO_DO_ASA)).toBe(true);
	});
	it('a marca-d’água da saudação também: ela está no menu e no Início', () => {
		expect(vaiNaInstalacao('/arte/aguia-marca-dagua.svg')).toBe(true);
	});
	it('as outras artes e a prévia de links ficam para quando aparecem', () => {
		for (const caminho of [
			'/arte/asa.webp',
			'/arte/p/asa-320.webp',
			'/arte/pena.webp',
			'/og-eagles.jpg'
		]) {
			expect(vaiNaInstalacao(caminho), caminho).toBe(false);
		}
		expect(vaiNaInstalacao('/icone-192.png')).toBe(true);
	});
});
