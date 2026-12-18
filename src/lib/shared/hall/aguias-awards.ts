/**
 * Catálogo das águias temáticas e efeitos sonoros do Eagles Awards.
 *
 * Para adicionar uma nova águia no futuro (depois de recortar o fundo e gerar o WebP
 * com `node deploy/recortar-aguia-award.mjs`), basta incluir uma entrada em `AGUIAS_AWARDS`:
 * ela passa a aparecer automaticamente no seletor do cadastro, no pré-carregamento da
 * cerimônia, no palco da categoria e nos cards do Hall da Fama — sem precisar alterar o banco.
 */

export type MovimentoAguia =
	'brasao' | 'flutuar' | 'pulsar' | 'balancar' | 'pousar' | 'brilhar' | 'pular' | 'tremer';

export type AguiaAward = {
	chave: string;
	rotulo: string;
	/** Caminho em `static/` para o telão (`null` = usa o `<BrasaoAguia>` animado clássico). */
	src: string | null;
	/** Miniatura leve para o seletor; se omitida, usa `src`. */
	miniatura?: string | null;
	/** Comportamento de entrada e movimento vivo no palco da categoria. */
	movimento: MovimentoAguia;
};

export const AGUIAS_AWARDS = [
	{
		chave: 'padrao',
		rotulo: 'Brasão clássico',
		src: null,
		miniatura: '/arte/p/aguia-logo-56.webp',
		movimento: 'brasao'
	},
	{
		chave: 'dorminhoca',
		rotulo: 'Águia dorminhoca',
		src: '/arte/awards/dorminhoca.webp',
		miniatura: '/arte/awards/p/dorminhoca.webp',
		movimento: 'balancar'
	},
	{
		chave: 'tora',
		rotulo: 'Carregou tora',
		src: '/arte/awards/tora.webp',
		miniatura: '/arte/awards/p/tora.webp',
		movimento: 'pulsar'
	},
	{
		chave: 'animada',
		rotulo: 'Mais animada',
		src: '/arte/awards/animada.webp',
		miniatura: '/arte/awards/p/animada.webp',
		movimento: 'pular'
	},
	{
		chave: 'chorona',
		rotulo: 'Águia chorona',
		src: '/arte/awards/chorona.webp',
		miniatura: '/arte/awards/p/chorona.webp',
		movimento: 'balancar'
	},
	{
		chave: 'revelacao',
		rotulo: 'Águia revelação',
		src: '/arte/awards/revelacao.webp',
		miniatura: '/arte/awards/p/revelacao.webp',
		movimento: 'brilhar'
	},
	{
		chave: 'resgatada',
		rotulo: 'Águia resgatada',
		src: '/arte/awards/resgatada.webp',
		miniatura: '/arte/awards/p/resgatada.webp',
		movimento: 'flutuar'
	},
	{
		chave: 'lion',
		rotulo: 'Finge que é Lion',
		src: '/arte/awards/lion.webp',
		miniatura: '/arte/awards/p/lion.webp',
		movimento: 'balancar'
	},
	{
		chave: 'biblia',
		rotulo: 'Prova bíblica',
		src: '/arte/awards/biblia.webp',
		miniatura: '/arte/awards/p/biblia.webp',
		movimento: 'brilhar'
	},
	{
		chave: 'criativa',
		rotulo: 'Águia criativa',
		src: '/arte/awards/criativa.webp',
		miniatura: '/arte/awards/p/criativa.webp',
		movimento: 'flutuar'
	},
	{
		chave: 'cranio',
		rotulo: 'Águia crânio',
		src: '/arte/awards/cranio.webp',
		miniatura: '/arte/awards/p/cranio.webp',
		movimento: 'flutuar'
	},
	{
		chave: 'fisico',
		rotulo: 'Prova física',
		src: '/arte/awards/fisico.webp',
		miniatura: '/arte/awards/p/fisico.webp',
		movimento: 'pulsar'
	},
	{
		chave: 'passou-mal',
		rotulo: 'Passou mal no DRAFT',
		src: '/arte/awards/passou-mal.webp',
		miniatura: '/arte/awards/p/passou-mal.webp',
		movimento: 'tremer'
	},
	{
		chave: 'atenta',
		rotulo: 'Águia atenta',
		src: '/arte/awards/atenta.webp',
		miniatura: '/arte/awards/p/atenta.webp',
		movimento: 'brilhar'
	},
	{
		chave: 'lanches',
		rotulo: 'Águia dos lanches',
		src: '/arte/awards/lanches.webp',
		miniatura: '/arte/awards/p/lanches.webp',
		movimento: 'pular'
	},
	{
		chave: 'turista',
		rotulo: 'Águia turista',
		src: '/arte/awards/turista.webp',
		miniatura: '/arte/awards/p/turista.webp',
		movimento: 'balancar'
	},
	{
		chave: 'zen',
		rotulo: 'Águia zen',
		src: '/arte/awards/zen.webp',
		miniatura: '/arte/awards/p/zen.webp',
		movimento: 'flutuar'
	},
	{
		chave: 'estrela',
		rotulo: 'Águia com estrelas',
		src: '/arte/aguia-com-estrela.webp',
		miniatura: '/arte/p/aguia-com-estrela-176.webp',
		movimento: 'brilhar'
	},
	{
		chave: 'mergulho',
		rotulo: 'Águia em mergulho',
		src: '/arte/aguia-mergulho.webp',
		miniatura: '/arte/p/aguia-mergulho-160.webp',
		movimento: 'pousar'
	},
	{
		chave: 'asas',
		rotulo: 'Asas abertas',
		src: '/arte/aguia-asas-abertas.webp',
		miniatura: '/arte/p/aguia-asas-abertas-240.webp',
		movimento: 'flutuar'
	},
	{
		chave: 'tres-estrelas',
		rotulo: 'Quatro estrelas (2 ouro)',
		src: '/arte/aguia-tres-estrelas.webp',
		miniatura: '/arte/p/aguia-tres-estrelas-240.webp',
		movimento: 'pulsar'
	},
	{
		chave: 'jedi',
		rotulo: 'Águia Jedi',
		src: '/arte/awards/jedi.webp',
		miniatura: '/arte/awards/p/jedi.webp',
		movimento: 'brilhar'
	},
	{
		chave: 'resistencia',
		rotulo: 'Resistência dos Eagles',
		src: '/arte/awards/resistencia.webp',
		miniatura: '/arte/awards/p/resistencia.webp',
		movimento: 'pulsar'
	}
] as const satisfies readonly AguiaAward[];

export type ChaveAguiaAward = (typeof AGUIAS_AWARDS)[number]['chave'];

export const CHAVES_AGUIA_AWARD = AGUIAS_AWARDS.map((a) => a.chave) as [
	ChaveAguiaAward,
	...ChaveAguiaAward[]
];

export const AGUIA_AWARD_PADRAO: ChaveAguiaAward = 'padrao';

export function buscarAguiaAward(chave: string | null | undefined): AguiaAward {
	return AGUIAS_AWARDS.find((a) => a.chave === chave) ?? AGUIAS_AWARDS[0];
}

export function miniaturaDaAguia(item: AguiaAward): string | null {
	return item.miniatura ?? item.src;
}

export const EFEITOS_SOM_AWARD = [
	{ chave: 'fanfarra', rotulo: 'Fanfarra clássica', descricao: 'Acorde dourado solene' },
	{ chave: 'aplausos', rotulo: 'Aplausos e festa', descricao: 'Palmas calorosas com brilho' },
	{ chave: 'epico', rotulo: 'Épico / Campeão', descricao: 'Entrada triunfal marcante' },
	{ chave: 'risadas', rotulo: 'Comédia (Ba-dum-tss)', descricao: 'Virada engraçada pra zoeira' },
	{ chave: 'dramatico', rotulo: 'Drama (Womp-womp)', descricao: 'Trombone triste bem-humorado' },
	{ chave: 'misterio', rotulo: 'Plot twist (Dun-dun-duuun)', descricao: 'Virada de surpresa' },
	{ chave: 'hype', rotulo: 'Hype / Corneta', descricao: 'Explosão de festa na plateia' },
	{ chave: 'emocao', rotulo: 'Emocionante / Sinos', descricao: 'Acorde quente e tocante' },
	{ chave: 'nenhum', rotulo: 'Silencioso', descricao: 'Sem efeito extra ao revelar' }
] as const;

export type EfeitoSomAward = (typeof EFEITOS_SOM_AWARD)[number]['chave'];

export const CHAVES_EFEITO_SOM_AWARD = EFEITOS_SOM_AWARD.map((e) => e.chave) as [
	EfeitoSomAward,
	...EfeitoSomAward[]
];

export const EFEITO_SOM_PADRAO: EfeitoSomAward = 'fanfarra';

export const AUDIO_CUSTOM_PREFIXO = 'custom:';
export const AUDIO_CUSTOM_RE =
	/^custom:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type EfeitoSomCategoria = EfeitoSomAward | `custom:${string}`;

export function ehEfeitoSomCustom(valor: string | null | undefined): valor is `custom:${string}` {
	return typeof valor === 'string' && AUDIO_CUSTOM_RE.test(valor);
}

export function idDoAudioCustom(valor: string | null | undefined): string | null {
	return ehEfeitoSomCustom(valor) ? valor.slice(AUDIO_CUSTOM_PREFIXO.length) : null;
}

export function chaveAudioCustom(id: string): `custom:${string}` {
	return `${AUDIO_CUSTOM_PREFIXO}${id}`;
}

export function normalizarEfeitoSom(valor: string | null | undefined): EfeitoSomCategoria {
	if (ehEfeitoSomCustom(valor)) return valor;
	const achado = EFEITOS_SOM_AWARD.find((e) => e.chave === valor);
	return achado ? achado.chave : EFEITO_SOM_PADRAO;
}

export const LIMITE_AUDIOS_AWARD = 30;
/** Limite por arquivo de áudio do Eagles Awards (12 MB — comporta trilhas sonoras completas). */
export const MAX_BYTES_AUDIO_AWARD = 12 * 1024 * 1024;

export const TIPOS_AUDIO_AWARD = [
	{ chave: 'trilha', rotulo: 'Trilha sonora' },
	{ chave: 'aplausos', rotulo: 'Aplausos' },
	{ chave: 'suspense', rotulo: 'Suspense' },
	{ chave: 'tambores', rotulo: 'Tambores' },
	{ chave: 'fanfarra', rotulo: 'Fanfarra / Vitória' },
	{ chave: 'comedia', rotulo: 'Comédia / Zoeira' },
	{ chave: 'drama', rotulo: 'Drama / Plot twist' },
	{ chave: 'reacao', rotulo: 'Reação livre' }
] as const;

export type TipoAudioAward = (typeof TIPOS_AUDIO_AWARD)[number]['chave'];
export const CHAVES_TIPO_AUDIO_AWARD = TIPOS_AUDIO_AWARD.map((t) => t.chave) as [
	TipoAudioAward,
	...TipoAudioAward[]
];

export const SLOTS_AUDIO_AWARD = [
	{ chave: 'trilha', rotulo: 'Trilha sonora de fundo (em loop)' },
	{ chave: 'suspense', rotulo: 'Suspense (“E o vencedor é…”)' },
	{ chave: 'cortina', rotulo: 'Abertura da cortina' },
	{ chave: 'vencedor', rotulo: 'Vencedor (padrão geral)' }
] as const;

export type SlotAudioAward = (typeof SLOTS_AUDIO_AWARD)[number]['chave'];
export const CHAVES_SLOT_AUDIO_AWARD = SLOTS_AUDIO_AWARD.map((s) => s.chave) as [
	SlotAudioAward,
	...SlotAudioAward[]
];

export function rotuloTipoAudio(tipo: TipoAudioAward): string {
	return TIPOS_AUDIO_AWARD.find((t) => t.chave === tipo)?.rotulo ?? 'Reação livre';
}

export function rotuloSlotAudio(slot: SlotAudioAward | null): string | null {
	if (!slot) return null;
	return SLOTS_AUDIO_AWARD.find((s) => s.chave === slot)?.rotulo ?? null;
}

export function pulsoDoTipoAudio(tipo: TipoAudioAward): PulsoPalco | undefined {
	switch (tipo) {
		case 'aplausos':
		case 'fanfarra':
			return 'ouro';
		case 'comedia':
			return 'comedia';
		case 'drama':
			return 'drama';
		case 'reacao':
			return 'festa';
		case 'suspense':
		case 'tambores':
		case 'trilha':
		default:
			return undefined;
	}
}

export type ReacaoPalcoId =
	'aplausos' | 'fanfarra' | 'risadas' | 'dramatico' | 'rufar' | 'misterio' | 'hype' | 'emocao';

export type PulsoPalco = 'ouro' | 'festa' | 'drama' | 'comedia';

export const REACOES_PALCO: readonly {
	id: ReacaoPalcoId;
	tecla: string;
	rotulo: string;
	pulso?: PulsoPalco;
}[] = [
	{ id: 'aplausos', tecla: '1', rotulo: 'Aplausos', pulso: 'ouro' },
	{ id: 'fanfarra', tecla: '2', rotulo: 'Fanfarra', pulso: 'ouro' },
	{ id: 'risadas', tecla: '3', rotulo: 'Ba-dum-tss', pulso: 'comedia' },
	{ id: 'dramatico', tecla: '4', rotulo: 'Womp-womp', pulso: 'drama' },
	{ id: 'rufar', tecla: '5', rotulo: 'Tambores' },
	{ id: 'misterio', tecla: '6', rotulo: 'Plot twist', pulso: 'drama' },
	{ id: 'hype', tecla: '7', rotulo: 'Hype!', pulso: 'festa' },
	{ id: 'emocao', tecla: '8', rotulo: 'Emocionante', pulso: 'ouro' }
];
