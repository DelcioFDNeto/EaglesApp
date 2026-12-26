/**
 * A conta por trás da luz do tour. Só números: quem mede a tela é `mira.ts`.
 */

export type Tamanho = { largura: number; altura: number };
export type Caixa = Tamanho & { x: number; y: number };
/** `junto`: em cima dos controles, quando o botão ocupa a tela toda. */
export type Lado = 'direita' | 'esquerda' | 'baixo' | 'cima' | 'centro' | 'junto';

/** A menor caixa que cabe todas. */
export function abracar(caixas: readonly Caixa[]): Caixa | null {
	if (caixas.length === 0) return null;
	const x = Math.min(...caixas.map((c) => c.x));
	const y = Math.min(...caixas.map((c) => c.y));
	return {
		x,
		y,
		largura: Math.max(...caixas.map((c) => c.x + c.largura)) - x,
		altura: Math.max(...caixas.map((c) => c.y + c.altura)) - y
	};
}

/** A parte de `c` que está dentro de `area`; `null` quando ela ficou toda de fora. */
export function recortar(c: Caixa, area: Caixa): Caixa | null {
	const x = Math.max(c.x, area.x);
	const y = Math.max(c.y, area.y);
	const largura = Math.min(c.x + c.largura, area.x + area.largura) - x;
	const altura = Math.min(c.y + c.altura, area.y + area.altura) - y;
	return largura > 0 && altura > 0 ? { x, y, largura, altura } : null;
}

/** Um respiro em volta, sem passar da borda da tela. */
export function comFolga(c: Caixa, folga: number, tela: Tamanho): Caixa {
	const maior = {
		x: c.x - folga,
		y: c.y - folga,
		largura: c.largura + folga * 2,
		altura: c.altura + folga * 2
	};
	return recortar(maior, { x: 0, y: 0, ...tela }) ?? maior;
}

/**
 * As quatro faixas escuras em volta do recorte: cima, baixo, esquerda e
 * direita. As dos lados entram 1 px por baixo das outras, para não abrir uma
 * fresta quando a tela arredonda os números.
 */
export function faixas(r: Caixa, tela: Tamanho): [Caixa, Caixa, Caixa, Caixa] {
	const baixo = r.y + r.altura;
	const direita = r.x + r.largura;
	return [
		{ x: 0, y: 0, largura: tela.largura, altura: Math.max(0, r.y) },
		{ x: 0, y: baixo, largura: tela.largura, altura: Math.max(0, tela.altura - baixo) },
		{ x: 0, y: r.y - 1, largura: Math.max(0, r.x), altura: r.altura + 2 },
		{ x: direita, y: r.y - 1, largura: Math.max(0, tela.largura - direita), altura: r.altura + 2 }
	];
}

/**
 * Quanto rolar para o botão aparecer entre `topo` e `base`; 0 quando ele já
 * está à vista. Ele para acima do meio, para dar para ver o que vem depois, e o
 * que não cabe aparece pelo começo.
 */
export function quantoRolar(alvo: Caixa, livre: { topo: number; base: number }): number {
	const respiro = 16;
	const cabe = livre.base - livre.topo - respiro * 2;
	if (alvo.y >= livre.topo + respiro && alvo.y + alvo.altura <= livre.base - respiro) return 0;
	if (alvo.altura >= cabe) return alvo.y - livre.topo - respiro;
	return alvo.y - livre.topo - respiro - (cabe - alvo.altura) * 0.38;
}

const LONGE = 14;
const BORDA = 12;

const cruza = (a: Caixa, b: Caixa) => recortar(a, b) !== null;

/** O lado do número de cada botão, e a largura dele com dois algarismos. */
export const NUMERO = 22;
const DOIS_ALGARISMOS = 26;

export type Ponto = { x: number; y: number };

const noLugar = (botao: Caixa, p: Ponto): Caixa => ({
	x: botao.x + p.x,
	y: botao.y + p.y,
	largura: NUMERO,
	altura: NUMERO
});

/**
 * Onde o número cabe sem cobrir nada do que está escrito em volta, do melhor
 * lugar para o pior, contando do canto do botão. Sem lugar livre, sobra o canto.
 */
export function lugaresDoNumero(
	botao: Caixa,
	linhas: readonly Caixa[],
	tela: Tamanho
): [Ponto, ...Ponto[]] {
	// Na beira da tela, ele entra em vez de ficar cortado.
	const x = Math.max(-13, 3 - botao.x);
	const canto = { x, y: -11 };
	// Desce até onde o botão ainda está ao lado: embaixo de um link, já parece de outra coisa.
	const abaixo = [4, 14].filter((y) => y + NUMERO <= botao.altura + 6);
	const lugares = [
		canto,
		...abaixo.map((y) => ({ x, y })),
		{ x: 4, y: -11 },
		{ x: 14, y: -11 },
		// Antes do botão, em cima, no outro canto, depois e embaixo.
		{ x: -26, y: -1 },
		{ x: -6, y: -20 },
		{ x: botao.largura - 13, y: -11 },
		{ x: botao.largura - 13, y: 4 },
		{ x: botao.largura + 4, y: (botao.altura - NUMERO) / 2 },
		{ x: -6, y: botao.altura - 2 }
	];
	const [melhor, ...outros] = lugares.filter((p) => {
		const numero = noLugar(botao, p);
		const naTela = numero.x >= 3 && numero.x + DOIS_ALGARISMOS <= tela.largura - 3;
		return naTela && !linhas.some((l) => cruza(numero, l));
	});
	return melhor ? [melhor, ...outros] : [canto];
}

/** Dos lugares em que o número cabe, o primeiro que a luz do vizinho não alcança. */
export function escolherLugar(
	lugares: readonly [Ponto, ...Ponto[]],
	botao: Caixa,
	luz: Caixa | null
): Ponto {
	const [melhor] = lugares;
	if (!luz || !cruza(noLugar(botao, melhor), luz)) return melhor;
	const meio = { x: botao.x + botao.largura / 2, y: botao.y + botao.altura / 2 };
	// O botão que está dentro da luz fica com o número onde sempre esteve.
	if (cruza({ ...meio, largura: 1, altura: 1 }, luz)) return melhor;
	return lugares.find((p) => !cruza(noLugar(botao, p), luz)) ?? melhor;
}

/**
 * Onde a explicação fica no computador: ao lado do botão, na ordem que mais
 * ajuda a ler, sem cobrir o botão nem os controles do tour. Sem botão, ela vai
 * para o meio. `seta` diz em que ponto da borda do balão ela sai, para apontar
 * o meio do botão.
 */
export function lugarDoBalao(
	alvo: Caixa | null,
	balao: Tamanho,
	area: Caixa,
	controles?: Caixa
): { x: number; y: number; lado: Lado; seta: number } {
	const ocupado = controles && {
		x: controles.x - BORDA,
		y: controles.y - BORDA,
		largura: controles.largura + BORDA * 2,
		altura: controles.altura + BORDA * 2
	};
	if (!alvo) return { ...noMeio(balao, area, ocupado), lado: 'centro', seta: 0 };

	const meioX = alvo.x + alvo.largura / 2;
	const meioY = alvo.y + alvo.altura / 2;
	const limiteX = area.x + area.largura - balao.largura - BORDA;
	const limiteY = area.y + area.altura - balao.altura - BORDA;
	const prender = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
	const x = prender(meioX - balao.largura / 2, area.x + BORDA, limiteX);
	const y = prender(meioY - balao.altura / 2, area.y + BORDA, limiteY);

	const lugares: { x: number; y: number; lado: Lado }[] = [
		{ x: alvo.x + alvo.largura + LONGE, y, lado: 'direita' },
		{ x, y: alvo.y + alvo.altura + LONGE, lado: 'baixo' },
		{ x: alvo.x - balao.largura - LONGE, y, lado: 'esquerda' },
		{ x, y: alvo.y - balao.altura - LONGE, lado: 'cima' }
	];
	for (const l of lugares) {
		const onde = { ...balao, x: l.x, y: l.y };
		const cabe =
			l.x >= area.x + (l.lado === 'direita' ? 0 : BORDA) &&
			l.y >= area.y &&
			l.x <= limiteX &&
			l.y <= limiteY;
		if (!cabe || cruza(onde, alvo) || (ocupado && cruza(onde, ocupado))) continue;
		const deLado = l.lado === 'direita' || l.lado === 'esquerda';
		const seta = deLado ? meioY - l.y : meioX - l.x;
		return { ...l, seta: prender(seta, 18, (deLado ? balao.altura : balao.largura) - 18) };
	}
	if (!controles) return { ...noMeio(balao, area), lado: 'centro', seta: 0 };
	return {
		x: controles.x,
		y: Math.max(area.y + BORDA, controles.y - BORDA - balao.altura),
		lado: 'junto',
		seta: 0
	};
}

function noMeio(balao: Tamanho, area: Caixa, ocupado?: Caixa): { x: number; y: number } {
	const x = area.x + (area.largura - balao.largura) / 2;
	const y = area.y + (area.altura - balao.altura) / 2;
	if (!ocupado || !cruza({ ...balao, x, y }, ocupado)) return { x, y };
	// Em cima dos controles, sobe; se não couber, vai para o lado deles.
	const acima = ocupado.y - balao.altura;
	if (acima >= area.y + BORDA) return { x, y: acima };
	return { x: Math.max(area.x + BORDA, ocupado.x - balao.largura), y };
}
