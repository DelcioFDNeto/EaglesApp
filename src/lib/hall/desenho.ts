/**
 * O traço dos troféus, portado do protótipo `EstanteGeral.dc.html` (grade 64×80). As cores
 * fixas do protótipo viraram papéis, para o mesmo desenho servir aos três metais:
 * - `metal`: o gradiente do metal (o corpo do troféu);
 * - `acento` e `sombra`: os tons médio e escuro do metal;
 * - `vermelho`: a fita da medalha;
 * - `pedestal`: a base escura, igual em todos os metais.
 */
import type { Emblema, FormaGenerica, Metal } from '$shared/hall/colecao';

export type Parte = {
	d: string;
	preenchimento: 'metal' | 'acento' | 'vermelho' | 'pedestal' | 'nenhum';
	traco: 'nenhum' | 'acento' | 'sombra' | 'pedestal';
};

export const PARTES_DA_FORMA: Record<FormaGenerica, Parte[]> = {
	taca: [
		{
			d: 'M17 12H9c0 9 4 14 10 15M47 12h8c0 9-4 14-10 15',
			preenchimento: 'nenhum',
			traco: 'acento'
		},
		{ d: 'M16 8h32v14c0 11-7 20-16 20S16 33 16 22z', preenchimento: 'metal', traco: 'nenhum' },
		{ d: 'M28 42h8v8h-8zM20 50h24l3 8H17z', preenchimento: 'acento', traco: 'nenhum' },
		{ d: 'M14 58h36v20H14z', preenchimento: 'pedestal', traco: 'pedestal' }
	],
	medalha: [
		{ d: 'M20 2h11l3 22-11-1zM33 2h11l-9 21-4-1z', preenchimento: 'vermelho', traco: 'nenhum' },
		{ d: 'M32 24a22 22 0 1 0 .01 0z', preenchimento: 'metal', traco: 'nenhum' },
		{ d: 'M32 30a16 16 0 1 0 .01 0z', preenchimento: 'nenhum', traco: 'sombra' },
		{ d: 'M22 68h20l4 10H18z', preenchimento: 'pedestal', traco: 'pedestal' }
	],
	escudo: [
		{
			d: 'M32 6l24 9v17c0 18-11 30-24 38C19 62 8 50 8 32V15z',
			preenchimento: 'metal',
			traco: 'nenhum'
		},
		{
			d: 'M32 13l17 6v13c0 13-8 22-17 28-9-6-17-15-17-28V19z',
			preenchimento: 'nenhum',
			traco: 'sombra'
		},
		{ d: 'M20 70h24l3 8H17z', preenchimento: 'pedestal', traco: 'pedestal' }
	]
};

/** Onde o emblema fica no corpo de cada forma. */
export const DESLOCAMENTO_DA_FORMA: Record<FormaGenerica, string> = {
	taca: 'translate(0,0)',
	medalha: 'translate(0,24)',
	escudo: 'translate(0,12)'
};

export const CAMINHO_DO_EMBLEMA: Record<Emblema, string> = {
	barraca: 'M23 30l9-16 9 16zM32 14v16M28 30l4-6 4 6',
	igreja: 'M25 31v-9l7-6 7 6v9zM32 9v7M29 12h6M30 31v-5h4v5',
	estrela: 'M32 13l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z',
	chama: 'M32 12c5 6 7 9 7 13a7 7 0 0 1-14 0c0-3 2-6 4-8 1 2 2 4 4 4 0-3-1-6-1-9z'
};

/**
 * `gravura` é o traço do emblema: no ouro, o `#5c3a0c` do protótipo; na prata e no bronze, a
 * `sombra` do metal a 75%, a mesma relação que o ouro tem com a sua.
 */
export const CORES_DO_METAL: Record<
	Metal,
	{ paradas: [number, string][]; acento: string; sombra: string; gravura: string }
> = {
	ouro: {
		paradas: [
			[0, '#fff1b8'],
			[0.35, '#f2c14e'],
			[0.72, '#c8902a'],
			[1, '#7a4f10']
		],
		acento: '#c8902a',
		sombra: '#7a4f10',
		gravura: '#5c3a0c'
	},
	prata: {
		paradas: [
			[0, '#ffffff'],
			[0.35, '#dfe3e8'],
			[0.72, '#a7b0ba'],
			[1, '#59626c']
		],
		acento: '#a7b0ba',
		sombra: '#59626c',
		gravura: '#434a51'
	},
	bronze: {
		paradas: [
			[0, '#ffe0c2'],
			[0.35, '#e0a06a'],
			[0.72, '#a8642e'],
			[1, '#5c3215']
		],
		acento: '#a8642e',
		sombra: '#5c3215',
		gravura: '#452610'
	}
};

/** A fita da medalha e a base escura: iguais em todos os metais. */
export const COR_VERMELHA = '#a91825';
export const CORES_DO_PEDESTAL = { preenchimento: '#3b1e25', traco: '#5c3a0c' } as const;
