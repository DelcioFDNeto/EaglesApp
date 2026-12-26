import { describe, expect, it } from 'vitest';
import { velocidadeDoGesto } from '../../src/lib/ui/velocidade';

/** Um gesto: cada par é a posição e o tempo, em px e ms. */
function gesto(...pontos: Array<[number, number]>) {
	const { marcar, aoSoltar } = velocidadeDoGesto();
	for (const [y, t] of pontos) marcar(y, t);
	return aoSoltar;
}

/** Devagar: 40 px em 1,2 s. */
const devagar = Array.from({ length: 11 }, (_, i): [number, number] => [i * 4, i * 120]);

describe('velocidade do gesto ao soltar', () => {
	it('peteleco no fim de um arraste lento é rápido', () => {
		const soltar = gesto(...devagar, [84, 1216], [128, 1232]);
		// A média do gesto inteiro daria 0,10 px/ms.
		expect(soltar(1236)).toBeGreaterThan(0.8);
	});

	it('peteleco direto, mais curto que a janela, também', () => {
		expect(gesto([0, 0], [30, 16], [70, 32])(35)).toBeCloseTo(2, 1);
	});

	it('segurar parado antes de soltar zera, mesmo depois de descer rápido', () => {
		expect(gesto([0, 0], [60, 16], [130, 32])(400)).toBe(0);
	});

	it('o tremor de um toque demorado não vira peteleco', () => {
		expect(gesto([0, 0], [2, 185], [5, 195])(200)).toBeLessThan(0.1);
	});

	it('para cima é negativa', () => {
		expect(gesto([100, 0], [40, 30])(30)).toBeLessThan(-1);
	});

	it('cada gesto começa do zero', () => {
		const { marcar, aoSoltar } = velocidadeDoGesto();
		marcar(0, 0);
		marcar(200, 20);
		expect(aoSoltar(20)).toBe(10);
		marcar(500, 40);
		expect(aoSoltar(60)).toBe(0);
	});
});
