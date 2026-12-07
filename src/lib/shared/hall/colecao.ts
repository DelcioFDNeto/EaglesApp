/**
 * Coleção de troféus do Hall da Fama: as formas, os emblemas e os metais que dá para
 * desenhar, e o formato do quadro da arte do evento. Coisa nova na coleção entra aqui e no
 * desenho (`src/lib/hall/desenho.ts`), no mesmo traço.
 */

export const FORMAS = ['taca', 'medalha', 'escudo'] as const;
export const EMBLEMAS = ['barraca', 'igreja', 'estrela', 'chama'] as const;
export const METAIS = ['ouro', 'prata', 'bronze'] as const;
export const FORMATOS_ARTE = ['retrato', 'quadrado', 'paisagem'] as const;

export type Forma = (typeof FORMAS)[number];
export type Emblema = (typeof EMBLEMAS)[number];
export type Metal = (typeof METAIS)[number];
export type FormatoArte = (typeof FORMATOS_ARTE)[number];

export const ROTULO_FORMA: Record<Forma, string> = {
	taca: 'Taça',
	medalha: 'Medalha',
	escudo: 'Escudo'
};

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
