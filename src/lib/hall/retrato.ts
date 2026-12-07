/** Num grupo, cada rosto fica pelo menos 70% à vista: a inicial, no meio dele, também. */
const A_VISTA = 0.7;

/**
 * As medidas dos rostos de um registro: `lado`, o diâmetro de cada rosto; `passo`, a distância
 * entre o começo de um e o do seguinte (menor que o lado: eles se cobrem). Num grupo, cada rosto
 * tem até 70% do tamanho e a fila não passa de 1,5 vez o tamanho: com mais gente, os rostos
 * encolhem em vez de se cobrirem mais.
 */
export function medidasDoRetrato(
	quantos: number,
	tamanho: number
): { lado: number; passo: number } {
	if (quantos <= 1) return { lado: tamanho, passo: tamanho };
	const fila = tamanho * 1.5;
	const lado = Math.min(tamanho * 0.7, fila / (1 + A_VISTA * (quantos - 1)));
	return { lado, passo: Math.min(lado * 0.8, (fila - lado) / (quantos - 1)) };
}
