/**
 * Coleção de troféus do Hall da Fama:
 * - Modelos genéricos (`FORMAS_GENERICAS`): combinam forma, emblema e metal livremente.
 * - Modelos exclusivos (`FORMAS_EXCLUSIVAS`): peças oficiais específicas de premiações da equipe,
 *   com arte 2D dedicada e modelo 3D `.glb` esculpido no Sculta.
 */

export const FORMAS_GENERICAS = ['taca', 'medalha', 'escudo'] as const;
export const FORMAS_EXCLUSIVAS = ['enigma', 'bible_games'] as const;
export const FORMAS = [...FORMAS_GENERICAS, ...FORMAS_EXCLUSIVAS] as const;
export const EMBLEMAS = ['barraca', 'igreja', 'estrela', 'chama'] as const;
export const METAIS = ['ouro', 'prata', 'bronze'] as const;
export const FORMATOS_ARTE = ['retrato', 'quadrado', 'paisagem'] as const;

export type FormaGenerica = (typeof FORMAS_GENERICAS)[number];
export type FormaExclusiva = (typeof FORMAS_EXCLUSIVAS)[number];
export type Forma = (typeof FORMAS)[number];
export type Emblema = (typeof EMBLEMAS)[number];
export type Metal = (typeof METAIS)[number];
export type FormatoArte = (typeof FORMATOS_ARTE)[number];

export type ModeloTrofeuExclusivo = {
	chave: FormaExclusiva;
	rotulo: string;
	subtitulo: string;
	emblemaPadrao: Emblema;
	metalPadrao: Metal;
	/** Caminho em `static/` para o modelo 3D GLB esculpido no Sculta. */
	glbUrl: string;
};

export const MODELOS_EXCLUSIVOS: readonly ModeloTrofeuExclusivo[] = [
	{
		chave: 'enigma',
		rotulo: 'Enigma',
		subtitulo: 'Medalhão geométrico oficial em prata, grafite e esmalte verde-petróleo',
		emblemaPadrao: 'estrela',
		metalPadrao: 'prata',
		glbUrl: '/arte/trofeus/enigma.glb'
	},
	{
		chave: 'bible_games',
		rotulo: 'Bible Games',
		subtitulo: 'Medalhão oficial em prata, esmalte turquesa, Bíblia aberta e cruz em alto-relevo',
		emblemaPadrao: 'igreja',
		metalPadrao: 'prata',
		glbUrl: '/arte/trofeus/bible-games.glb'
	}
] as const;

export const ROTULO_FORMA: Record<Forma, string> = {
	taca: 'Taça',
	medalha: 'Medalha',
	escudo: 'Escudo',
	enigma: 'Enigma',
	bible_games: 'Bible Games'
};

export function ehFormaExclusiva(forma: string | null | undefined): forma is FormaExclusiva {
	return (FORMAS_EXCLUSIVAS as readonly string[]).includes(forma ?? '');
}

export function modeloExclusivoDaForma(
	forma: string | null | undefined
): ModeloTrofeuExclusivo | null {
	return MODELOS_EXCLUSIVOS.find((m) => m.chave === forma) ?? null;
}

export const ROTULO_EMBLEMA: Record<Emblema, string> = {
	barraca: 'Barraca',
	igreja: 'Igreja',
	estrela: 'Estrela',
	chama: 'Chama'
};

export const ROTULO_METAL: Record<Metal, string> = {
	ouro: 'Ouro',
	prata: 'Prata',
	bronze: 'Bronze'
};

/** O quadro acompanha a arte (em pé, quadrado ou deitado), para a arte nunca ser cortada. */
export function formatoDaArte(largura: number, altura: number): FormatoArte {
	const razao = largura / altura;
	if (razao < 0.9) return 'retrato';
	if (razao > 1.1) return 'paisagem';
	return 'quadrado';
}
