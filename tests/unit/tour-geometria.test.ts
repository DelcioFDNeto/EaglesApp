/** A conta por trás da luz do tour: o recorte, a rolagem e o lugar do balão. */
import { describe, expect, it } from 'vitest';
import {
	abracar,
	comFolga,
	faixas,
	lugarDoBalao,
	quantoRolar,
	recortar,
	type Caixa
} from '../../src/lib/tour/geometria';

const caixa = (x: number, y: number, largura: number, altura: number): Caixa => ({
	x,
	y,
	largura,
	altura
});
const TELA = { largura: 1280, altura: 800 };
const cobre = (a: Caixa, b: Caixa) =>
	a.x < b.x + b.largura && b.x < a.x + a.largura && a.y < b.y + b.altura && b.y < a.y + a.altura;

describe('abraçar', () => {
	it('junta vários botões na menor caixa que cabe todos', () => {
		expect(abracar([caixa(10, 20, 30, 40), caixa(100, 10, 20, 20)])).toEqual(
			caixa(10, 10, 110, 50)
		);
	});

	it('sem nada para juntar, não há caixa', () => {
		expect(abracar([])).toBeNull();
	});
});

describe('folga e recorte', () => {
	it('a folga cresce para os quatro lados, sem sair da tela', () => {
		expect(comFolga(caixa(100, 100, 50, 20), 8, TELA)).toEqual(caixa(92, 92, 66, 36));
		expect(comFolga(caixa(2, 3, 50, 20), 8, TELA)).toEqual(caixa(0, 0, 60, 31));
		expect(comFolga(caixa(1260, 790, 20, 10), 8, TELA)).toEqual(caixa(1252, 782, 28, 18));
	});

	it('uma parte maior que a área livre é cortada nela, para os cantos ficarem à vista', () => {
		expect(recortar(caixa(0, -200, 400, 2000), caixa(0, 60, 400, 500))).toEqual(
			caixa(0, 60, 400, 500)
		);
	});

	it('o que está fora da área não sobra nada', () => {
		expect(recortar(caixa(0, 900, 10, 10), caixa(0, 0, 400, 800))).toBeNull();
	});
});

describe('faixas do véu', () => {
	const recorte = caixa(300, 200, 120, 40);
	const quatro = faixas(recorte, TELA);

	it('cobrem a tela inteira, menos o recorte', () => {
		// Um ponto a cada 10 px: dentro do recorte nenhuma faixa, fora ao menos uma.
		for (let x = 5; x < TELA.largura; x += 10) {
			for (let y = 5; y < TELA.altura; y += 10) {
				const dentro = x > 300 && x < 420 && y > 200 && y < 240;
				const cobertas = quatro.filter((f) => cobre(f, caixa(x, y, 0.1, 0.1))).length;
				expect(cobertas > 0, `${x},${y}`).toBe(!dentro);
			}
		}
	});

	it('se encostam com sobra, sem fresta entre uma e outra', () => {
		const [cima, baixo, esquerda, direita] = quatro;
		expect(cima.y + cima.altura).toBe(200);
		expect(baixo.y).toBe(240);
		expect(esquerda.y).toBeLessThan(200);
		expect(esquerda.y + esquerda.altura).toBeGreaterThan(240);
		expect(direita.x).toBe(420);
		expect(direita.x + direita.largura).toBe(TELA.largura);
	});

	it('com o recorte na borda da tela, nenhuma fica com tamanho negativo', () => {
		for (const f of faixas(caixa(0, 0, 1280, 800), TELA)) {
			expect(f.largura).toBeGreaterThanOrEqual(0);
			expect(f.altura).toBeGreaterThanOrEqual(0);
		}
	});
});

describe('quanto rolar', () => {
	const livre = { topo: 60, base: 500 };

	it('não mexe na tela quando o botão já está à vista', () => {
		expect(quantoRolar(caixa(0, 100, 100, 40), livre)).toBe(0);
	});

	it('o que está abaixo sobe, com espaço para ver o que vem em volta', () => {
		const d = quantoRolar(caixa(0, 900, 100, 40), livre);
		const novo = 900 - d;
		expect(novo).toBeGreaterThan(livre.topo);
		expect(novo + 40).toBeLessThan(livre.base);
	});

	it('o que está acima desce', () => {
		const d = quantoRolar(caixa(0, -300, 100, 40), livre);
		expect(d).toBeLessThan(0);
		expect(-300 - d).toBeGreaterThan(livre.topo);
	});

	it('o que não cabe aparece pelo começo', () => {
		const d = quantoRolar(caixa(0, 700, 100, 900), livre);
		expect(700 - d).toBeGreaterThanOrEqual(livre.topo);
		expect(700 - d).toBeLessThan(livre.topo + 40);
	});
});

describe('lugar do balão', () => {
	const area = caixa(256, 0, 1024, 800);
	const balao = { largura: 320, altura: 200 };

	it('fica do lado que tem espaço, sem cobrir o botão', () => {
		for (const alvo of [
			caixa(300, 100, 80, 40),
			caixa(1150, 100, 80, 40),
			caixa(600, 20, 300, 60),
			caixa(300, 380, 900, 60),
			caixa(300, 700, 900, 60)
		]) {
			const l = lugarDoBalao(alvo, balao, area);
			const onde = caixa(l.x, l.y, balao.largura, balao.altura);
			expect(cobre(onde, alvo), JSON.stringify(alvo)).toBe(false);
			expect(l.lado).not.toBe('centro');
			// E inteiro dentro da área.
			expect(l.x).toBeGreaterThanOrEqual(area.x);
			expect(l.y).toBeGreaterThanOrEqual(area.y);
			expect(l.x + balao.largura).toBeLessThanOrEqual(area.x + area.largura);
			expect(l.y + balao.altura).toBeLessThanOrEqual(area.y + area.altura);
		}
	});

	it('desvia do comando, que fica parado no canto', () => {
		const comando = caixa(900, 640, 360, 140);
		const l = lugarDoBalao(caixa(700, 560, 120, 40), balao, area, comando);
		expect(cobre(caixa(l.x, l.y, balao.largura, balao.altura), comando)).toBe(false);
	});

	const controles = caixa(888, 640, 372, 140);

	it('sem lugar em volta do botão, encosta nos controles em vez de tapar o meio dele', () => {
		const l = lugarDoBalao(caixa(256, 0, 1024, 800), balao, area, controles);
		expect(l.lado).toBe('junto');
		expect(l.x).toBe(controles.x);
		expect(l.y + balao.altura).toBe(controles.y - 12);
	});

	it('junto dos controles, nunca passa do topo da tela', () => {
		const alto = { largura: 320, altura: 700 };
		expect(lugarDoBalao(caixa(256, 0, 1024, 800), alto, area, controles).y).toBe(12);
	});

	it('sem botão para apontar, fica no meio da área livre', () => {
		const l = lugarDoBalao(null, balao, area, controles);
		expect(l).toMatchObject({ lado: 'centro', x: 256 + (1024 - 320) / 2, y: 300 });
	});

	it('no meio, um balão grande desvia dos controles', () => {
		for (const altura of [480, 620, 760]) {
			const grande = { largura: 520, altura };
			const l = lugarDoBalao(null, grande, area, controles);
			expect(cobre(caixa(l.x, l.y, 520, altura), controles), `${altura}`).toBe(false);
			expect(l.x).toBeGreaterThanOrEqual(area.x);
			expect(l.y).toBeGreaterThanOrEqual(0);
		}
	});

	it('a seta aponta para o meio do botão', () => {
		const alvo = caixa(300, 100, 80, 40);
		const l = lugarDoBalao(alvo, balao, area);
		if (l.lado === 'direita' || l.lado === 'esquerda') expect(l.y + l.seta).toBeCloseTo(120, 0);
		else expect(l.x + l.seta).toBeCloseTo(340, 0);
	});
});
