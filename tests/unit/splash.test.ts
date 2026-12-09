import { describe, expect, it } from 'vitest';
import { deveMostrarSplash, rotaDispensaSplash } from '../../src/lib/splash';

describe('regras da splash screen de abertura', () => {
	it('mostra na primeira abertura da sessão em rotas comuns (/, /inicio, /entrar)', () => {
		for (const pathname of ['/', '/inicio', '/entrar', '/eventos']) {
			expect(
				deveMostrarSplash({
					pathname,
					jaViuNaSessao: false,
					movimentoReduzido: false,
					webdriver: false
				}),
				pathname
			).toBe(true);
		}
	});

	it('não repete depois de já vista na sessão, com movimento reduzido ou em webdriver', () => {
		expect(
			deveMostrarSplash({ pathname: '/inicio', jaViuNaSessao: true, movimentoReduzido: false })
		).toBe(false);
		expect(
			deveMostrarSplash({ pathname: '/inicio', jaViuNaSessao: false, movimentoReduzido: true })
		).toBe(false);
		expect(
			deveMostrarSplash({
				pathname: '/inicio',
				jaViuNaSessao: false,
				movimentoReduzido: false,
				webdriver: true
			})
		).toBe(false);
	});

	it('dispensa a splash nas rotas de cadastro público e cerimônia em tela cheia', () => {
		expect(rotaDispensaSplash('/cadastro')).toBe(true);
		expect(rotaDispensaSplash('/cadastro/abc123')).toBe(true);
		expect(rotaDispensaSplash('/hall-da-fama/cerimonia/2026')).toBe(true);
		expect(rotaDispensaSplash('/hall-da-fama')).toBe(false);
		expect(
			deveMostrarSplash({
				pathname: '/hall-da-fama/cerimonia/2026',
				jaViuNaSessao: false,
				movimentoReduzido: false
			})
		).toBe(false);
	});
});
