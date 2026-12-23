/**
 * A conta do enquadramento da foto: um quadrado que anda e aproxima sobre a
 * imagem, sem nunca sair dela.
 *
 * Tudo em fração, para não depender do tamanho da foto nem do da tela. O
 * quadro começa onde a carta sempre cortou (25% de cima), que é onde o rosto
 * costuma estar num retrato.
 */

/** Centro do quadro em fração da foto (0 a 1), e o quanto está aproximado. */
export type Enquadramento = { x: number; y: number; zoom: number };
export type Medidas = { largura: number; altura: number };
/** Ponto do quadro a partir do centro dele, de −0,5 a 0,5. */
export type Ponto = { x: number; y: number };

export const ZOOM_MAX = 3;
const CORTE_DA_CARTA = 0.25;
const CENTRO: Ponto = { x: 0, y: 0 };

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Lado do quadrado recortado, em px da foto. */
const ladoEm = (zoom: number, m: Medidas) => Math.min(m.largura, m.altura) / zoom;

/** Traz o quadro de volta para dentro da foto. */
function limitar(e: Enquadramento, m: Medidas): Enquadramento {
	const zoom = entre(e.zoom, 1, ZOOM_MAX);
	const lado = ladoEm(zoom, m);
	const margemX = lado / 2 / m.largura;
	const margemY = lado / 2 / m.altura;
	return {
		x: entre(e.x, margemX, 1 - margemX),
		y: entre(e.y, margemY, 1 - margemY),
		zoom
	};
}

export function enquadramentoInicial(m: Medidas): Enquadramento {
	const lado = ladoEm(1, m);
	const y = ((m.altura - lado) * CORTE_DA_CARTA + lado / 2) / m.altura;
	return limitar({ x: 0.5, y, zoom: 1 }, m);
}

/** O dedo andou `d` px num quadro de `ladoNaTela` px: a foto vai junto. */
export function mover(e: Enquadramento, d: Ponto, ladoNaTela: number, m: Medidas): Enquadramento {
	const escala = ladoEm(e.zoom, m) / ladoNaTela;
	return limitar(
		{ ...e, x: e.x - (d.x * escala) / m.largura, y: e.y - (d.y * escala) / m.altura },
		m
	);
}

/** Aproxima ou afasta sem tirar do lugar o ponto sob `foco` (o meio dos dedos). */
export function aproximar(
	e: Enquadramento,
	zoom: number,
	m: Medidas,
	foco: Ponto = CENTRO
): Enquadramento {
	const novo = entre(zoom, 1, ZOOM_MAX);
	const sobra = ladoEm(e.zoom, m) - ladoEm(novo, m);
	return limitar(
		{
			x: e.x + (foco.x * sobra) / m.largura,
			y: e.y + (foco.y * sobra) / m.altura,
			zoom: novo
		},
		m
	);
}

/** Traz para o centro o ponto tocado. */
export function centralizarEm(e: Enquadramento, foco: Ponto, m: Medidas): Enquadramento {
	const lado = ladoEm(e.zoom, m);
	return limitar(
		{ ...e, x: e.x + (foco.x * lado) / m.largura, y: e.y + (foco.y * lado) / m.altura },
		m
	);
}

/** O quadrado a cortar, em px inteiros da foto. */
export function recorte(e: Enquadramento, m: Medidas): { x: number; y: number; lado: number } {
	const lado = Math.floor(ladoEm(e.zoom, m));
	return {
		x: entre(Math.round(e.x * m.largura - lado / 2), 0, m.largura - lado),
		y: entre(Math.round(e.y * m.altura - lado / 2), 0, m.altura - lado),
		lado
	};
}

/** Tamanho da imagem em % do quadro, sem aproximar: o lado menor o preenche. */
export function tamanhoBase(m: Medidas): Medidas {
	const menor = Math.min(m.largura, m.altura);
	return { largura: (m.largura / menor) * 100, altura: (m.altura / menor) * 100 };
}

/** O `transform` da imagem (com `transform-origin: 0 0`) para a prévia ser o recorte. */
export function transformacao(e: Enquadramento, m: Medidas): string {
	const lado = ladoEm(e.zoom, m);
	const pct = (centro: number, tamanho: number) =>
		Number((-(centro - lado / 2 / tamanho) * e.zoom * 100).toFixed(4)) || 0;
	return `translate(${pct(e.x, m.largura)}%, ${pct(e.y, m.altura)}%) scale(${e.zoom})`;
}
