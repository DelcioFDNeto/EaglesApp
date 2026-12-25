/**
 * O desenho dos emblemas: patches costurados, montados de forma, cor e símbolo. As formas estão numa
 * grade de 48; os símbolos, na de 24 dos ícones do cadastro, só traço.
 */
import { ICONES } from '$lib/cadastro/icones';
import type { Cor, Forma, Simbolo } from '$shared/emblemas';

/** A linha do símbolo e da costura. */
export const LINHA = '#fff6ea';

/** O pano e o acabamento da borda. */
export const COR: Record<Cor, { fundo: string; borda: string }> = {
	vermelho: { fundo: '#a91825', borda: '#ef5a66' },
	laranja: { fundo: '#a03e0b', borda: '#f0883e' },
	dourado: { fundo: '#7a5410', borda: '#e8b93f' },
	verde: { fundo: '#1f6b3d', borda: '#58bd80' },
	turquesa: { fundo: '#0e6470', borda: '#43b8c8' },
	azul: { fundo: '#234f9d', borda: '#74a4ee' },
	roxo: { fundo: '#5b3698', borda: '#a98ae4' },
	rosa: { fundo: '#98265e', borda: '#e87bae' },
	grafite: { fundo: '#41434c', borda: '#a0a4b1' }
};

export const CONTORNO: Record<Forma, string> = {
	redondo: 'M24 2a22 22 0 1 1 0 44a22 22 0 0 1 0-44Z',
	escudo:
		'M24 2.5c5.5 3.2 11.4 4.8 18 5a.9.9 0 0 1 .9.9v15c0 10.5-7.1 18.3-18.9 22.3C12.2 41.7 5.1 33.9 5.1 23.4v-15a.9.9 0 0 1 .9-.9c6.6-.2 12.5-1.8 18-5Z',
	hexagono:
		'M21.5 2.9a5 5 0 0 1 5 0l14.5 8.4a5 5 0 0 1 2.5 4.3v16.8a5 5 0 0 1-2.5 4.3l-14.5 8.4a5 5 0 0 1-5 0L7 36.7a5 5 0 0 1-2.5-4.3V15.6A5 5 0 0 1 7 11.3Z',
	losango:
		'M20.5 3.2a5 5 0 0 1 7 0l17.3 17.3a5 5 0 0 1 0 7L27.5 44.8a5 5 0 0 1-7 0L3.2 27.5a5 5 0 0 1 0-7Z',
	selo: 'M24 3.6A5.91 5.91 0 0 1 34.2 6.33A5.91 5.91 0 0 1 41.67 13.8A5.91 5.91 0 0 1 44.4 24A5.91 5.91 0 0 1 41.67 34.2A5.91 5.91 0 0 1 34.2 41.67A5.91 5.91 0 0 1 24 44.4A5.91 5.91 0 0 1 13.8 41.67A5.91 5.91 0 0 1 6.33 34.2A5.91 5.91 0 0 1 3.6 24A5.91 5.91 0 0 1 6.33 13.8A5.91 5.91 0 0 1 13.8 6.33A5.91 5.91 0 0 1 24 3.6Z',
	flamula:
		'M8 2.5h32a3 3 0 0 1 3 3v37a2.2 2.2 0 0 1-3.3 1.9L25.1 36a2.2 2.2 0 0 0-2.2 0L8.3 44.4A2.2 2.2 0 0 1 5 42.5v-37a3 3 0 0 1 3-3Z'
};

/** Onde o símbolo cabe: a altura do centro e o lado do quadro. */
const LUGAR: Record<Forma, { meio: number; lado: number }> = {
	redondo: { meio: 24, lado: 24 },
	escudo: { meio: 22, lado: 23 },
	hexagono: { meio: 24, lado: 23 },
	losango: { meio: 24, lado: 20 },
	selo: { meio: 24, lado: 23 },
	flamula: { meio: 19.5, lado: 22 }
};

export const TRACO: Record<Simbolo, string> = {
	aguia:
		'M10.3 8.6C8 8.3 5.1 7 2 4.5c-.3 3.4.6 6.1 2.6 8l-1.1.4c1.4 1.7 3.2 2.5 5.3 2.6l-1.3 4.5 4.5-1.3 4.5 1.3-1.3-4.5c2.1-.1 3.9-.9 5.3-2.6l-1.1-.4c2-1.9 2.9-4.6 2.6-8-3.1 2.5-6 3.8-8.3 4.1M10.3 8.6V7.2a1.7 1.7 0 0 1 3.4 0v1.4',
	asas: 'M12 15.5c-1.2-4.7-4.2-8-10-9 .3 2.5 1.2 4.3 2.7 5.5-.6.1-1.2 0-1.8-.2.8 2.1 2.3 3.4 4.5 3.8-.4.5-.9.8-1.5 1 2.3.8 4.4.4 6.1-1.1ZM12 15.5c1.2-4.7 4.2-8 10-9-.3 2.5-1.2 4.3-2.7 5.5.6.1 1.2 0 1.8-.2-.8 2.1-2.3 3.4-4.5 3.8.4.5.9.8 1.5 1-2.3.8-4.4.4-6.1-1.1Z',
	pena: 'M20.5 3.5c-7.5 0-13 4-13.5 11.5l-3.5 5.5M20.5 3.5c0 7.5-4.5 12.5-13.5 11.5M15.5 8.5 7 15M14.5 12.5l-3.5-.5M11.5 8l.3 3.3',
	ninho:
		'M2.5 12.5h19M4 12.5c.3 4.5 3.4 7.5 8 7.5s7.7-3 8-7.5M7 12.5c0-3 1.1-5.5 2.5-5.5S12 9.5 12 12.5M12 12.5c0-3 1.1-5.5 2.5-5.5S17 9.5 17 12.5M8.5 16h7',
	estrela: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8Z',
	coracao:
		'M12 20.5S3.5 15.7 3.5 9.4A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 8.5 2.7c0 6.3-8.5 11.1-8.5 11.1Z',
	chama:
		'M12 21.5a7 7 0 0 1-7-7c0-4.5 3.9-6 4.8-12 3.9 2.1 4.3 5 4.2 7.1 1.1-.4 1.9-1.3 2.2-2.6 1.8 1.9 2.8 4.6 2.8 7.5a7 7 0 0 1-7 7ZM12 21.5a3 3 0 0 1-3-3c0-2 1.6-2.6 3-4.8 1.4 2.2 3 2.8 3 4.8a3 3 0 0 1-3 3Z',
	luz: 'M9.3 17.5h5.4M10.2 20.5h3.6M12 3.5a6 6 0 0 0-3.7 10.7c.6.5 1 1.2 1 2v1.3h5.4v-1.3c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5ZM12 14v-3.5',
	cruz: 'M10 2.5h4V8h5.5v4H14v9.5h-4V12H4.5V8H10Z',
	biblia:
		'M6.5 3H18a1 1 0 0 1 1 1v17H7a2 2 0 0 1-2-2V4.5A1.5 1.5 0 0 1 6.5 3ZM5 19a2 2 0 0 1 2-2h12M12 6v7M9.5 8.5h5',
	oracao: ICONES.oracao!,
	igreja: ICONES.igreja!,
	maos: 'M12 9S8.5 7 8.5 4.9A1.9 1.9 0 0 1 12 3.9a1.9 1.9 0 0 1 3.5 1C15.5 7 12 9 12 9ZM2.5 13.5h2.3c1.4-1.3 3.2-1.6 5-.8l2.5 1.1h2.5a1.6 1.6 0 0 1 0 3.2h-4M16 14.8l3.3-2.1a1.5 1.5 0 0 1 1.9 2.3l-4.3 4.1a4 4 0 0 1-2.8 1.1H9.5L5 18.8H2.5',
	amigos: ICONES.amigo!,
	joinha: ICONES.joinha!,
	retrato: ICONES.retrato!,
	casa: 'M4 10.8 12 3.5l8 7.3V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19ZM9.5 20.5V15a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v5.5',
	porta: ICONES.recepcao!,
	calendario: ICONES.agenda!,
	prancheta: ICONES.organizacao!,
	celular:
		'M8 2.5h8A1.5 1.5 0 0 1 17.5 4v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5ZM10.5 18.5h3M9.3 10.5l1.9 1.9 3.5-3.9',
	sino: 'M12 3a5.7 5.7 0 0 0-5.7 5.7v4.2L4 17h16l-2.3-4.1V8.7A5.7 5.7 0 0 0 12 3ZM9.5 19.8a2.7 2.7 0 0 0 5 0',
	camera: ICONES.camera!,
	musica: ICONES.musica!,
	microfone:
		'M12 2.5a3 3 0 0 1 3 3V11a3 3 0 0 1-6 0V5.5a3 3 0 0 1 3-3ZM5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4M8.5 21h7',
	cozinha: ICONES.cozinha!,
	artes: ICONES.artes!,
	carro: ICONES.carro!,
	bussola: ICONES.outro!,
	barraca: ICONES.outside!,
	montanha: 'M2 19.5 9 6l4.3 8.2L15.5 11l6.5 8.5ZM6.7 10.5l2 1.5 2.2-1.9',
	arvore:
		'M12 14.5V9.5M12 12l2.3-2M7.5 14.5a3.7 3.7 0 0 1-2.2-6.4A4 4 0 0 1 8.5 4.3a4 4 0 0 1 7 0 4 4 0 0 1 3.2 3.8 3.7 3.7 0 0 1-2.2 6.4ZM12 14.5V22M12 17c-1.7 0-3.4.8-4.5 3M12 17c1.7 0 3.4.8 4.5 3',
	camisa: 'M8.5 3.5 3 6.5l1.8 4.7 2.7-.9v10.2h9V10.3l2.7.9L21 6.5l-5.5-3a3.6 3.6 0 0 1-7 0Z',
	trofeu: ICONES.esporte!,
	coroa: 'M4.3 17 3 7.5l5 4L12 5l4 6.5 5-4L19.7 17ZM4.8 20.5h14.4',
	raio: 'M13.5 2.5 5 13.5h6L10.5 21.5 19 10.5h-6Z'
};

export type Desenho = {
	contorno: string;
	traco: string;
	cor: { fundo: string; borda: string };
	/** Centro do símbolo, na altura, e o quanto a grade de 24 encolhe. */
	meio: number;
	escala: number;
};

/** O que esta versão do app não conhece (a API é publicada antes) vira a estrela redonda. */
export function desenhoDe(e: { simbolo: string; forma: string; cor: string }): Desenho {
	const forma = e.forma in CONTORNO ? (e.forma as Forma) : 'redondo';
	const { meio, lado } = LUGAR[forma];
	return {
		contorno: CONTORNO[forma],
		traco: TRACO[e.simbolo as Simbolo] ?? TRACO.estrela,
		cor: COR[e.cor as Cor] ?? COR.vermelho,
		meio,
		escala: lado / 24
	};
}
