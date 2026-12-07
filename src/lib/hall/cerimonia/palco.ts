/**
 * O palco da cerimônia tem 1280×720 e é desenhado nessas medidas; na tela ele é ampliado ou
 * reduzido para caber inteiro, com faixas pretas nas outras proporções.
 */
export const PALCO = { largura: 1280, altura: 720 } as const;

export function ajustarPalco(
	largura: number,
	altura: number
): { escala: number; x: number; y: number } {
	const escala = Math.min(largura / PALCO.largura, altura / PALCO.altura);
	return {
		escala,
		x: (largura - PALCO.largura * escala) / 2,
		y: (altura - PALCO.altura * escala) / 2
	};
}

/** O centro e o tamanho do card de um indicado, nas medidas do palco. */
export type LugarDoIndicado = {
	x: number;
	y: number;
	largura: number;
	altura: number;
	linha: 0 | 1;
};

function fileira(
	quantos: number,
	y: number,
	distancia: number,
	largura: number,
	altura: number,
	linha: 0 | 1
): LugarDoIndicado[] {
	const primeiro = PALCO.largura / 2 - ((quantos - 1) * distancia) / 2;
	return Array.from({ length: quantos }, (_, i) => ({
		x: primeiro + i * distancia,
		y,
		largura,
		altura,
		linha
	}));
}

/**
 * Até 3 indicados, uma fileira de cards grandes (como no protótipo); de 4 a 6, duas fileiras de
 * cards menores, com a metade maior em cima. Os cards começam em y 236, nas duas formas: acima
 * deles ficam o nome da categoria e a chamada, abaixo da franja do bandô.
 */
export function arranjoDosIndicados(n: number): LugarDoIndicado[] {
	if (n <= 0) return [];
	if (n <= 3) return fileira(n, 361, 248, 200, 250, 0);
	const emCima = Math.ceil(n / 2);
	return [...fileira(emCima, 316, 220, 128, 160, 0), ...fileira(n - emCima, 496, 220, 128, 160, 1)];
}
