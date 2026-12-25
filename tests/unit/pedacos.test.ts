import { describe, expect, it } from 'vitest';
import { DURACAO_DA_FESTA, criarPedacos, ondeEsta } from '../../src/lib/ui/pedacos';

/** Sorteio que dá sempre a mesma sequência. */
function sorteio() {
	let n = 1;
	return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

describe('confete e penas', () => {
	const cena = { largura: 400, altura: 800 };

	it('o jorro sai de um ponto, sobe e depois cai', () => {
		const pedacos = criarPedacos('jorro', 60, cena, { x: 0.5, y: 0.6 }, sorteio());
		expect(pedacos).toHaveLength(60);
		for (const p of pedacos) {
			const inicio = ondeEsta(p, 0);
			expect(inicio.x).toBeCloseTo(200, 0);
			expect(inicio.y).toBeCloseTo(480, 0);
		}
		const media = (t: number) =>
			pedacos.reduce((soma, p) => soma + ondeEsta(p, t).y, 0) / pedacos.length;
		expect(media(500)).toBeLessThan(media(0));
		expect(media(DURACAO_DA_FESTA)).toBeGreaterThan(media(500));
	});

	it('a chuva começa acima da tela, espalhada por toda a largura', () => {
		const pedacos = criarPedacos('chuva', 80, cena, { x: 0.5, y: 0 }, sorteio());
		expect(pedacos.every((p) => ondeEsta(p, 0).y < 0)).toBe(true);
		const xs = pedacos.map((p) => ondeEsta(p, 0).x);
		expect(Math.min(...xs)).toBeLessThan(80);
		expect(Math.max(...xs)).toBeGreaterThan(320);
	});

	it('some aos poucos e termina: nada fica na tela', () => {
		for (const modo of ['jorro', 'chuva'] as const) {
			for (const p of criarPedacos(modo, 40, cena, { x: 0.5, y: 0.5 }, sorteio())) {
				expect(ondeEsta(p, DURACAO_DA_FESTA / 2).opacidade).toBeGreaterThan(0);
				expect(ondeEsta(p, DURACAO_DA_FESTA).opacidade).toBe(0);
			}
		}
	});
});
