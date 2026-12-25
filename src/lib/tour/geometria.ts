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
