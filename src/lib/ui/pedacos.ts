/**
 * O movimento de cada pedaço de confete ou pena, por fórmula: a posição depende só do tempo, então
 * um celular lento pula quadros mas a festa dura o mesmo.
 */

export type ModoDaFesta =
	/** Um jorro que sai de um ponto, sobe e cai. */
	| 'jorro'
	/** Cai do alto, em toda a largura. */
	| 'chuva';

export type Pedaco = {
	x: number;
	y: number;
	/** Velocidade de saída, em px por segundo. */
	vx: number;
	vy: number;
	/** Queda com o ar segurando, em px por segundo. */
	queda: number;
	balanco: number;
	fase: number;
	giro: number;
	giroPorSegundo: number;
	/** Quantas vezes por segundo o pedaço mostra o verso. */
	tombo: number;
	tamanho: number;
	/** Escolhe a cor (ou a imagem). */
	sorte: number;
};

export const DURACAO_DA_FESTA = 3600;
/** O quanto o ar segura a saída: em 1/ATRITO de segundo sobra um terço da velocidade. */
const ATRITO = 2.4;
const DESAPARECER = 900;

export function criarPedacos(
	modo: ModoDaFesta,
	quantidade: number,
	cena: { largura: number; altura: number },
	origem: { x: number; y: number },
	sorteio: () => number = Math.random
): Pedaco[] {
	const entre = (a: number, b: number) => a + (b - a) * sorteio();
	// Numa tela grande a festa precisa ir mais longe para encher.
	const forca = Math.min(1.7, Math.max(0.8, Math.max(cena.largura, cena.altura) / 900));
	return Array.from({ length: quantidade }, () => {
		const jorro = modo === 'jorro';
		const angulo = entre(-Math.PI * 0.94, -Math.PI * 0.06);
		const impulso = entre(500, 1500) * forca;
		return {
			x: jorro ? origem.x * cena.largura : sorteio() * cena.largura,
			y: jorro ? origem.y * cena.altura : -entre(10, cena.altura * 0.45),
			vx: jorro ? Math.cos(angulo) * impulso * 0.8 : entre(-30, 30),
			vy: jorro ? Math.sin(angulo) * impulso : 0,
			queda: entre(120, 230) * forca * (jorro ? 1 : 1.7),
			balanco: entre(6, 22),
			fase: sorteio() * Math.PI * 2,
			giro: sorteio() * Math.PI * 2,
			giroPorSegundo: entre(-2.4, 2.4),
			tombo: entre(0.5, 1.5),
			tamanho: entre(0.7, 1.25),
			sorte: sorteio()
		};
	});
}

/** Onde o pedaço está depois de `ms`. `tombo` vai de -1 a 1: a largura que aparece dele. */
export function ondeEsta(p: Pedaco, ms: number) {
	const t = ms / 1000;
	const saida = (1 - Math.exp(-ATRITO * t)) / ATRITO;
	return {
		x: p.x + p.vx * saida + p.balanco * (Math.sin(p.fase + t * 2.6) - Math.sin(p.fase)),
		y: p.y + p.queda * t + (p.vy - p.queda) * saida,
		angulo: p.giro + p.giroPorSegundo * t,
		tombo: Math.cos(p.fase + t * Math.PI * 2 * p.tombo),
		opacidade: Math.min(1, Math.max(0, (DURACAO_DA_FESTA - ms) / DESAPARECER))
	};
}
