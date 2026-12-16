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

/**
 * Posição e tamanho de cada card individual na revelação do(s) vencedor(es).
 * Um vencedor ocupa o centro clássico (ampliado por escala no CSS); de 2 a 5 vencedores
 * aparecem lado a lado em uma fileira generosa para preservar fotos detalhadas; 6 ou mais
 * se distribuem em duas fileiras equilibradas sem sobreposição.
 */
export function arranjoDosVencedores(n: number): LugarDoIndicado[] {
	if (n <= 0) return [];
	if (n === 1) return [{ x: 640, y: 361, largura: 200, altura: 250, linha: 0 }];
	if (n === 2) return fileira(2, 382, 304, 236, 288, 0);
	if (n === 3) return fileira(3, 382, 266, 218, 272, 0);
	if (n === 4) return fileira(4, 382, 240, 204, 256, 0);
	if (n === 5) return fileira(5, 382, 208, 184, 232, 0);
	const emCima = Math.ceil(n / 2);
	const largura = Math.max(108, Math.min(164, Math.floor((1120 - (emCima - 1) * 20) / emCima)));
	const altura = Math.min(166, Math.round(largura * 1.15));
	const distancia = largura + 22;
	return [
		...fileira(emCima, 304, distancia, largura, altura, 0),
		...fileira(n - emCima, 486, distancia, largura, altura, 1)
	];
}

/** Colunas da grade de categorias (painel "Categorias da noite" e créditos parados): de 1 a 5. */
export function colunasDaGrade(n: number): number {
	if (n <= 4) return Math.max(1, n);
	if (n <= 6) return 3;
	if (n <= 12) return 4;
	return 5;
}
