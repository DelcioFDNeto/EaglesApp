/** A conta por trás da luz do tour: o recorte, a rolagem e o lugar do balão. */
import { describe, expect, it } from 'vitest';
import {
	abracar,
	comFolga,
	escolherLugar,
	faixas,
	lugarDoBalao,
	lugaresDoNumero,
	NUMERO,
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

describe('o número de cada botão', () => {
	const botao = caixa(100, 100, 200, 44);
	const canto = { x: -13, y: -11 };
	const onde = (p: { x: number; y: number }, b = botao) =>
		caixa(b.x + p.x, b.y + p.y, NUMERO, NUMERO);
	const primeiro = (linhas: Caixa[], b = botao) => onde(lugaresDoNumero(b, linhas, TELA)[0]!, b);

	it('fica no canto quando não há nada escrito ali', () => {
		expect(lugaresDoNumero(botao, [], TELA)[0]).toEqual(canto);
	});

	it('não cobre o título que está logo acima do botão', () => {
		const titulo = caixa(100, 80, 90, 14);
		expect(cobre(onde(canto), titulo)).toBe(true);
		expect(cobre(primeiro([titulo]), titulo)).toBe(false);
	});

	it('não cobre o nome que começa no canto do botão', () => {
		const nome = caixa(100, 100, 80, 14);
		expect(cobre(primeiro([nome]), nome)).toBe(false);
	});

	it('no link do fim de uma frase, vai para depois dele', () => {
		const link = caixa(100, 100, 96, 14);
		const frase = [caixa(24, 80, 260, 14), caixa(24, 100, 72, 14), link];
		const numero = primeiro(frase, link);
		expect(frase.filter((l) => cobre(numero, l))).toEqual([]);
		expect(numero.x).toBeGreaterThan(link.x + link.largura);
	});

	it('na beira da tela, não sai dela', () => {
		const naBeira = caixa(5, 100, 200, 44);
		expect(primeiro([], naBeira).x).toBeGreaterThanOrEqual(3);
		// No celular, uma seção que vai de ponta a ponta, com o título no canto.
		const secao = caixa(16, 100, 358, 200);
		for (const p of lugaresDoNumero(secao, [caixa(16, 100, 120, 20)], { ...TELA, largura: 390 })) {
			expect(onde(p, secao).x).toBeGreaterThanOrEqual(3);
			expect(onde(p, secao).x + 26).toBeLessThanOrEqual(387);
		}
	});

	it('sem lugar livre em volta, fica no canto', () => {
		expect(lugaresDoNumero(botao, [caixa(0, 0, 600, 400)], TELA)).toEqual([canto]);
	});

	it('sai de baixo da moldura quando o vizinho está aceso', () => {
		const lugares = lugaresDoNumero(botao, [], TELA);
		const deCima = caixa(90, 40, 220, 62);
		const doLado = caixa(20, 90, 82, 64);
		for (const quadro of [deCima, doLado]) {
			expect(cobre(onde(canto), quadro)).toBe(true);
			expect(cobre(onde(escolherLugar(lugares, botao, quadro)), quadro)).toBe(false);
		}
	});

	it('no topo da tela, só serve o lugar em que ele aparece inteiro', () => {
		// Um link encostado no topo, com o nome no meio da área de toque.
		const link = caixa(840, 0, 149, 38);
		const nome = caixa(843, 10, 149, 11);
		const lugares = lugaresDoNumero(link, [nome], TELA);
		const lugar = escolherLugar(lugares, link, null);
		const numero = caixa(link.x + lugar.x, link.y + lugar.y, NUMERO, NUMERO);
		expect(numero.y).toBeGreaterThanOrEqual(3);
		expect(cobre(numero, nome)).toBe(false);
	});

	it('longe da luz, ou dentro dela, não sai do canto', () => {
		const lugares = lugaresDoNumero(botao, [], TELA);
		for (const quadro of [null, caixa(100, 300, 200, 60), caixa(90, 90, 230, 200)]) {
			expect(escolherLugar(lugares, botao, quadro)).toEqual(canto);
		}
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

	it('junto dos controles, nunca passa do topo da tela, e o texto rola na altura que sobra', () => {
		const alto = { largura: 320, altura: 700 };
		const l = lugarDoBalao(caixa(256, 0, 1024, 800), alto, area, controles);
		expect(l.y).toBe(12);
		expect(l.y + l.alto!).toBe(controles.y - 12);
	});

	describe('na janela baixa de um notebook, com os controles perto do botão', () => {
		const janela = caixa(256, 0, 1110, 625);
		const canto = caixa(974, 491, 372, 114);
		const texto = { largura: 336, altura: 260 };
		const aponta = (l: { x: number; y: number; seta: number }, alvo: Caixa, deLado: boolean) => {
			const ponta = l.seta + (deLado ? l.y : l.x);
			const [de, ate] = deLado ? [alvo.y, alvo.y + alvo.altura] : [alvo.x, alvo.x + alvo.largura];
			return ponta >= de && ponta <= ate;
		};

		it('embaixo de uma barra larga, vai para o lado em vez de cobrir a barra', () => {
			const barra = caixa(272, 180, 1060, 44);
			const l = lugarDoBalao(barra, texto, janela, canto);
			const onde = caixa(l.x, l.y, texto.largura, texto.altura);
			expect(l.lado).toBe('baixo');
			expect(cobre(onde, barra)).toBe(false);
			expect(cobre(onde, canto)).toBe(false);
			expect(aponta(l, barra, false)).toBe(true);
		});

		it('ao lado de um botão, sobe até passar dos controles', () => {
			const botao = caixa(620, 400, 200, 70);
			const l = lugarDoBalao(botao, texto, janela, canto);
			const onde = caixa(l.x, l.y, texto.largura, texto.altura);
			expect(l.lado).toBe('direita');
			expect(cobre(onde, canto)).toBe(false);
			expect(aponta(l, botao, true)).toBe(true);
		});

		it('não vai tão longe que a seta deixe de alcançar o botão', () => {
			for (let x = 270; x <= 1300; x += 30) {
				for (let y = 10; y <= 580; y += 30) {
					const botao = caixa(x, y, 60, 36);
					const l = lugarDoBalao(botao, texto, janela, canto);
					const onde = caixa(l.x, l.y, texto.largura, texto.altura);
					expect(cobre(onde, canto), `${x},${y}`).toBe(false);
					if (l.lado === 'junto') continue;
					expect(cobre(onde, botao), `${x},${y}`).toBe(false);
					const deLado = l.lado === 'direita' || l.lado === 'esquerda';
					expect(aponta(l, botao, deLado), `${x},${y} ${l.lado}`).toBe(true);
				}
			}
		});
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
			expect(l.alto).toBeUndefined();
		}
	});

	it('no meio de uma janela pequena, sem lugar ao lado dos controles, o texto rola em cima deles', () => {
		const pequena = caixa(256, 0, 768, 600);
		const canto = caixa(632, 466, 372, 114);
		const l = lugarDoBalao(null, { largura: 520, altura: 480 }, pequena, canto);
		expect(l.x).toBeGreaterThanOrEqual(pequena.x + 12);
		expect(l.x + 520).toBeLessThanOrEqual(1024 - 12);
		expect(l.y).toBeGreaterThanOrEqual(12);
		expect(l.y + l.alto!).toBeLessThanOrEqual(canto.y - 12);
		expect(l.alto).toBeGreaterThan(400);
	});

	it('a seta aponta para o meio do botão', () => {
		const alvo = caixa(300, 100, 80, 40);
		const l = lugarDoBalao(alvo, balao, area);
		if (l.lado === 'direita' || l.lado === 'esquerda') expect(l.y + l.seta).toBeCloseTo(120, 0);
		else expect(l.x + l.seta).toBeCloseTo(340, 0);
	});
});
