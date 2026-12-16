import { nomeDoRegistro } from '$shared/hall/regras';
import type { CategoriaApi } from '$shared/hall/tipos';
import { nomeDaCategoria } from './textos';

/** Uma linha dos créditos: o título temático (se houver), a categoria e quem venceu. */
export type CreditoCategoria = { tituloTematico: string; nome: string; vencedores: string[] };

/** O que os créditos mostram numa categoria sem vencedor marcado. */
export const SEM_VENCEDOR = '—';

/**
 * Os créditos da noite: todas as categorias, na ordem, com quem venceu, nomeado como a
 * cerimônia nomeia (pessoa, nome digitado ou grupo).
 */
export function creditosDaEdicao(categorias: CategoriaApi[]): CreditoCategoria[] {
	return categorias.map((c, indice) => {
		const vencedores = c.registros.filter((r) => r.venceu).map(nomeDoRegistro);
		return {
			tituloTematico: c.tituloTematico.trim(),
			nome: nomeDaCategoria(c, indice),
			vencedores: vencedores.length > 0 ? vencedores : [SEM_VENCEDOR]
		};
	});
}

/** Velocidade dos créditos, em pixels do palco por segundo, com a velocidade geral 1. */
export const VELOCIDADE_CREDITOS_PX_S = 48;

/** A velocidade geral do estúdio dentro dos limites dos créditos: de 0,5 a 2. */
function velocidadeDosCreditos(velocidadeGeral: number): number {
	return Math.max(0.5, Math.min(2, velocidadeGeral));
}

/** Quanto os créditos levam para percorrer a distância, na velocidade geral do estúdio (0,5 a 2). */
export function duracaoDaRolagemMs(distanciaPx: number, velocidadeGeral: number): number {
	const velocidade = velocidadeDosCreditos(velocidadeGeral);
	return Math.round((Math.max(0, distanciaPx) / (VELOCIDADE_CREDITOS_PX_S * velocidade)) * 1000);
}

/**
 * O ritmo do rolo quando a velocidade geral muda com os créditos andando: a duração foi medida
 * na velocidade inicial, e o rolo segue de onde está, mais rápido ou mais devagar.
 */
export function taxaDaRolagem(velocidadeInicial: number, velocidadeAtual: number): number {
	return velocidadeDosCreditos(velocidadeAtual) / velocidadeDosCreditos(velocidadeInicial);
}

/** Uma explosão dos fogos do encerramento: quando sai e onde, em pixels do palco de 1280×720. */
export type FogoEncerramento = { atrasoMs: number; x: number; y: number };

/**
 * Os quatro fogos dourados do encerramento, a cada 0,7 s, nos lados da metade de cima,
 * longe do centro, onde a águia pousa.
 */
export function fogosDoEncerramento(): FogoEncerramento[] {
	return [
		{ atrasoMs: 0, x: 330, y: 220 },
		{ atrasoMs: 700, x: 950, y: 190 },
		{ atrasoMs: 1400, x: 200, y: 320 },
		{ atrasoMs: 2100, x: 1080, y: 300 }
	];
}
