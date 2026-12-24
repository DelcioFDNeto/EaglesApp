import { describe, expect, it } from 'vitest';
import {
	ZOOM_MAX,
	aproximar,
	centralizarEm,
	enquadramentoInicial,
	levarPara,
	mover,
	posicaoNaFoto,
	recorte,
	tamanhoBase,
	transformacao,
	type Enquadramento,
	type Medidas
} from '../../src/lib/cadastro/enquadrar';

const RETRATO: Medidas = { largura: 600, altura: 800 };
const PAISAGEM: Medidas = { largura: 800, altura: 600 };
/** Lado do quadro na tela, em px. */
const LADO = 300;

/** O ponto da foto que está sob um ponto do quadro (−0,5 a 0,5 a partir do centro). */
const pontoSob = (e: Enquadramento, m: Medidas, foco: { x: number; y: number }) => {
	const lado = Math.min(m.largura, m.altura) / e.zoom;
	return { x: e.x * m.largura + foco.x * lado, y: e.y * m.altura + foco.y * lado };
};

describe('enquadrar a foto', () => {
	it('começa onde a carta corta: 25% de cima no retrato, no meio na paisagem', () => {
		expect(recorte(enquadramentoInicial(RETRATO), RETRATO)).toEqual({ x: 0, y: 50, lado: 600 });
		expect(recorte(enquadramentoInicial(PAISAGEM), PAISAGEM)).toEqual({ x: 100, y: 0, lado: 600 });
	});

	it('arrastar leva a foto junto com o dedo', () => {
		const e = enquadramentoInicial(RETRATO);
		// 30 px num quadro de 300 px = um décimo do recorte (60 px da foto).
		expect(recorte(mover(e, { x: 0, y: -30 }, LADO, RETRATO), RETRATO).y).toBe(110);
		expect(recorte(mover(e, { x: 0, y: 10 }, LADO, RETRATO), RETRATO).y).toBe(30);
		const perto = aproximar(e, 2, RETRATO);
		const antes = recorte(perto, RETRATO);
		// Mais perto, o mesmo gesto anda menos na foto: a imagem segue o dedo.
		expect(recorte(mover(perto, { x: 30, y: 0 }, LADO, RETRATO), RETRATO).x).toBe(antes.x - 30);
	});

	it('pelo teclado: cada controle vai de ponta a ponta, e some no eixo que não anda', () => {
		const e = enquadramentoInicial(RETRATO);
		// Retrato sem aproximar: a largura já está inteira no quadro.
		expect(posicaoNaFoto(e, RETRATO)).toEqual({ x: null, y: 0.25 });
		expect(recorte(levarPara(e, { y: 1 }, RETRATO), RETRATO)).toEqual({ x: 0, y: 200, lado: 600 });
		expect(recorte(levarPara(e, { y: 0 }, RETRATO), RETRATO).y).toBe(0);
		expect(posicaoNaFoto(aproximar(e, 2, RETRATO), RETRATO).x).toBeCloseTo(0.5);
		const canto = levarPara(aproximar(e, 2, RETRATO), { x: 1, y: 1 }, RETRATO);
		expect(recorte(canto, RETRATO)).toEqual({ x: 300, y: 500, lado: 300 });
	});

	it('nunca deixa um pedaço vazio no quadro', () => {
		let e = enquadramentoInicial(RETRATO);
		for (const [x, y] of [
			[900, 900],
			[-900, -900],
			[0, 4000]
		] as const) {
			for (const zoom of [1, 1.7, 3]) {
				e = mover(aproximar(e, zoom, RETRATO), { x, y }, LADO, RETRATO);
				const r = recorte(e, RETRATO);
				expect(r.x).toBeGreaterThanOrEqual(0);
				expect(r.y).toBeGreaterThanOrEqual(0);
				expect(r.x + r.lado).toBeLessThanOrEqual(RETRATO.largura);
				expect(r.y + r.lado).toBeLessThanOrEqual(RETRATO.altura);
			}
		}
	});

	it('aproximar mantém no lugar o ponto entre os dedos', () => {
		const e = aproximar(enquadramentoInicial(RETRATO), 1.5, RETRATO);
		const foco = { x: 0.2, y: -0.1 };
		const depois = aproximar(e, 2.4, RETRATO, foco);
		const a = pontoSob(e, RETRATO, foco);
		const b = pontoSob(depois, RETRATO, foco);
		expect(b.x).toBeCloseTo(a.x, 6);
		expect(b.y).toBeCloseTo(a.y, 6);
	});

	it('aproxima de 1 a 3 vezes', () => {
		const e = enquadramentoInicial(RETRATO);
		expect(aproximar(e, 0.2, RETRATO).zoom).toBe(1);
		expect(aproximar(e, 9, RETRATO).zoom).toBe(ZOOM_MAX);
		expect(ZOOM_MAX).toBe(3);
	});

	it('tocar no rosto o traz para o centro', () => {
		const e = aproximar(enquadramentoInicial(RETRATO), 2, RETRATO);
		const foco = { x: 0.2, y: 0.3 };
		const alvo = pontoSob(e, RETRATO, foco);
		const depois = centralizarEm(e, foco, RETRATO);
		expect(depois.x * RETRATO.largura).toBeCloseTo(alvo.x, 6);
		expect(depois.y * RETRATO.altura).toBeCloseTo(alvo.y, 6);
		expect(depois.zoom).toBe(2);
	});

	it('a prévia mostra exatamente o recorte', () => {
		const e = enquadramentoInicial(RETRATO);
		expect(tamanhoBase(RETRATO)).toEqual({ largura: 100, altura: (800 / 600) * 100 });
		// 50 px de 800 acima do recorte.
		expect(transformacao(e, RETRATO)).toBe('translate(0%, -6.25%) scale(1)');
		const perto = centralizarEm(aproximar(e, 2, RETRATO), { x: 0, y: 0 }, RETRATO);
		const r = recorte(perto, RETRATO);
		const [, x, y] = /translate\((.+)%, (.+)%\) scale\(2\)/.exec(transformacao(perto, RETRATO))!;
		expect(-Number(x)).toBeCloseTo((r.x / 600) * 2 * 100, 1);
		expect(-Number(y)).toBeCloseTo((r.y / 800) * 2 * 100, 1);
	});
});
