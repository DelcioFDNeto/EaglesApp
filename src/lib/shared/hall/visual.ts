/**
 * Motor de configuração visual 100% customizável do Hall da Fama e da Cerimônia
 * do Eagles Awards: cores, materiais PBR, iluminação volumétrica, efeitos 3D,
 * partículas, tempos de palco, curvas de animação e qualidade adaptativa.
 *
 * O mesmo esquema Zod valida na tela, na API (`GET/PUT /api/hall/visual`) e no
 * armazenamento local, garantindo compatibilidade total mesmo após atualizações.
 */
import { z } from 'zod';

const COR_HEX = z
	.string()
	.trim()
	.regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor hexadecimal válida (ex.: #f2c14e).')
	.transform((v) => v.toLowerCase());

export const PRESETS_VISUAIS_IDS = [
	'gala-eagles',
	'star-wars',
	'oscar-noir',
	'aurora-celestial',
	'fogo-fenix',
	'esmeralda-real',
	'cristal-platina',
	'personalizado'
] as const;

export type PresetVisualId = (typeof PRESETS_VISUAIS_IDS)[number];

export const CENARIOS_TEMA = ['teatro', 'star-wars'] as const;
export type CenarioTema = (typeof CENARIOS_TEMA)[number];

export const ROTULO_CENARIO_TEMA: Record<CenarioTema, string> = {
	teatro: 'Teatro Clássico',
	'star-wars': 'Star Wars · Galáxia'
};

/** Assets temáticos locais (otimizados em WebP e 100% offline/PWA) do template Star Wars. */
export const ASSETS_TEMA_STAR_WARS = {
	fundo: '/arte/temas/star-wars/fundo-galaxia.webp',
	fundoMini: '/arte/temas/star-wars/fundo-galaxia-mini.webp',
	portaEsquerda: '/arte/temas/star-wars/porta-esquerda.webp',
	portaDireita: '/arte/temas/star-wars/porta-direita.webp',
	brasao: '/arte/temas/star-wars/brasao-galatico.webp',
	simboloResistencia: '/arte/awards/resistencia.webp',
	mascote: '/arte/awards/jedi.webp',
	mascoteMini: '/arte/awards/p/jedi.webp'
} as const;

export const MODOS_3D = ['completo', 'hibrido', 'classico'] as const;
export type Modo3D = (typeof MODOS_3D)[number];

export const FORMATOS_FOTO_CARD = ['inteira', 'preencher', 'circulo'] as const;
export type FormatoFotoCard = (typeof FORMATOS_FOTO_CARD)[number];

export const ROTULO_FORMATO_FOTO_CARD: Record<FormatoFotoCard, string> = {
	inteira: 'Foto inteira',
	preencher: 'Pôster cheio',
	circulo: 'Círculo clássico'
};

export const MODOS_TROFEUS_CERIMONIA = ['vitrine', 'individual-3d'] as const;
export type ModoTrofeusCerimonia = (typeof MODOS_TROFEUS_CERIMONIA)[number];

export const ROTULO_MODO_TROFEUS_CERIMONIA: Record<ModoTrofeusCerimonia, string> = {
	vitrine: 'Todos juntos',
	'individual-3d': 'Um por um em 3D'
};

export const ESTILOS_INTRODUCAO = ['crawl-star-wars', 'narrativa-cinema', 'holonet'] as const;
export type EstiloIntroducao = (typeof ESTILOS_INTRODUCAO)[number];

export const ROTULO_ESTILO_INTRODUCAO: Record<EstiloIntroducao, string> = {
	'crawl-star-wars': 'Crawl 3D (Star Wars)',
	'narrativa-cinema': 'Cinema clássico',
	holonet: 'Holonet (Transmissão)'
};

export const HISTORIA_PADRAO_INTRO =
	'Depois de um ano inteiro de batalhas, acampamentos, missões e histórias inesquecíveis, a Resistência dos Eagles se reúne mais uma vez.\n\nDas madrugadas de preparo aos momentos mais marcantes do último PG do ano, cada integrante deixou sua marca nessa galáxia.\n\nHoje as comportas se abrem para celebrar quem fez história nesta temporada. Que a Força esteja com todos os indicados — começa agora o Eagles Awards!';

export const QUALIDADES_GRAFICAS = ['auto', 'ultra', 'equilibrado', 'leve'] as const;
export type QualidadeGrafica = (typeof QUALIDADES_GRAFICAS)[number];

export const ESTILOS_PARTICULAS = [
	'estrelas-ouro',
	'hiperespaco',
	'brasas',
	'aurora-bokeh',
	'penas-e-ouro',
	'neve-cristal'
] as const;
export type EstiloParticulas = (typeof ESTILOS_PARTICULAS)[number];

export const CURVAS_ANIMACAO = ['cinematica', 'elastica', 'suave', 'instantanea'] as const;
export type CurvaAnimacao = (typeof CURVAS_ANIMACAO)[number];

export const coresHallSchema = z.object({
	fundoPrimario: COR_HEX.default('#120508'),
	fundoSecundario: COR_HEX.default('#3a1219'),
	cortina: COR_HEX.default('#8c1420'),
	destaque: COR_HEX.default('#f2c14e'),
	brilho: COR_HEX.default('#fff1b8'),
	acento: COR_HEX.default('#ef5a66'),
	metalicidade: z.number().min(0).max(1).default(0.92),
	rugosidade: z.number().min(0.05).max(0.95).default(0.2),
	intensidadeReflexo: z.number().min(0).max(2).default(1.15)
});

export const luzesHallSchema = z.object({
	ambiente: z.number().min(0.1).max(2).default(0.85),
	holofotes: z.number().min(0).max(2.5).default(1.35),
	corLuz: COR_HEX.default('#ffe6b3'),
	corRecorte: COR_HEX.default('#ff9e6b'),
	feixesVolumetricos: z.boolean().default(true),
	quantidadeFeixes: z.number().int().min(0).max(6).default(4),
	nevoaVolumetrica: z.number().min(0).max(1).default(0.55),
	bloom: z.number().min(0).max(1.5).default(0.85),
	velocidadeLuzes: z.number().min(0.2).max(3).default(1.0),
	graoCinema: z.number().min(0).max(1).default(0.32)
});

export const efeitos3dHallSchema = z.object({
	cenarioTema: z.enum(CENARIOS_TEMA).default('teatro'),
	usarAssetsTematicos: z.boolean().default(true),
	formatoFotoCard: z.enum(FORMATOS_FOTO_CARD).default('inteira'),
	exibicaoTrofeus: z.enum(MODOS_TROFEUS_CERIMONIA).default('vitrine'),
	hiperespaco: z.number().min(0).max(2).default(1.25),
	sabresCruzados: z.boolean().default(true),
	holograma: z.number().min(0).max(1.5).default(0.95),
	modo: z.enum(MODOS_3D).default('completo'),
	qualidade: z.enum(QUALIDADES_GRAFICAS).default('auto'),
	profundidade: z.number().min(0).max(2).default(1.15),
	inclinacaoMax: z.number().min(0).max(24).default(12),
	rotacaoAutomatica: z.boolean().default(true),
	velocidadeRotacao: z.number().min(0).max(2.5).default(0.55),
	orbitarTrofeu: z.boolean().default(true),
	cameraDinamica: z.number().min(0).max(1.5).default(0.85),
	cortina3D: z.boolean().default(true),
	audioReativo: z.boolean().default(true)
});

export const introducaoHallSchema = z.object({
	ativa: z.boolean().default(false),
	mostrarCategorias: z.boolean().default(false),
	estilo: z.enum(ESTILOS_INTRODUCAO).default('narrativa-cinema'),
	fraseAbertura: z
		.string()
		.trim()
		.max(140)
		.default('Há muito tempo, numa galáxia muito, muito distante…'),
	subtitulo: z.string().trim().max(60).default('EPISÓDIO ESPECIAL'),
	tituloHistoria: z.string().trim().max(90).default('A RESISTÊNCIA DOS EAGLES'),
	historia: z.string().trim().max(1600).default(HISTORIA_PADRAO_INTRO),
	duracaoCrawlSeg: z.number().min(12).max(60).default(28)
});

/** Despedida do encerramento quando a equipe não escreveu outra (ou apagou o campo). */
export const DESPEDIDA_PADRAO = 'Fim da premiação';

/** Textos da noite: o fim da cerimônia e o rodapé das telas. Valem para a equipe toda. */
export const encerramentoHallSchema = z.object({
	despedida: z.string().trim().max(60).default(DESPEDIDA_PADRAO),
	mensagem: z.string().trim().max(200).default(''),
	rodape: z.string().trim().max(80).default(''),
	creditos: z.boolean().default(true)
});

export const particulasHallSchema = z.object({
	estilo: z.enum(ESTILOS_PARTICULAS).default('estrelas-ouro'),
	densidade: z.number().min(0).max(2).default(1.0),
	explosao: z.number().min(0).max(2).default(1.25),
	chuvaPenas: z.boolean().default(true),
	ondaChoque: z.boolean().default(true)
});

export const temposHallSchema = z.object({
	velocidadeGeral: z.number().min(0.5).max(2).default(1.0),
	curva: z.enum(CURVAS_ANIMACAO).default('cinematica'),
	cortinaMs: z.number().int().min(600).max(4000).default(1800),
	aberturaMs: z.number().int().min(600).max(3500).default(1200),
	trofeusMs: z.number().int().min(1000).max(4500).default(2200),
	categoriaMs: z.number().int().min(800).max(4000).default(1800),
	indicadosMs: z.number().int().min(600).max(3500).default(1400),
	intervaloIndicadoMs: z.number().int().min(150).max(1000).default(450),
	suspenseMs: z.number().int().min(1200).max(8000).default(3800),
	vencedorMs: z.number().int().min(800).max(4500).default(1600),
	encerramentoMs: z.number().int().min(600).max(3500).default(1600)
});

/** `prefault`, não `default`: o grupo que falta (tema salvo antes dele existir) ganha os padrões de dentro. */
export const configVisualHallSchema = z.object({
	preset: z.enum(PRESETS_VISUAIS_IDS).default('gala-eagles'),
	cores: coresHallSchema.prefault({}),
	luzes: luzesHallSchema.prefault({}),
	efeitos3d: efeitos3dHallSchema.prefault({}),
	particulas: particulasHallSchema.prefault({}),
	tempos: temposHallSchema.prefault({}),
	introducao: introducaoHallSchema.prefault({}),
	encerramento: encerramentoHallSchema.prefault({})
});

export type ConfigVisualHall = z.infer<typeof configVisualHallSchema>;
export type TemposHall = ConfigVisualHall['tempos'];

export const CONFIG_VISUAL_PADRAO: ConfigVisualHall = configVisualHallSchema.parse({});

export type PresetVisualCatalogo = {
	id: Exclude<PresetVisualId, 'personalizado'>;
	nome: string;
	descricao: string;
	amostras: [string, string, string];
	/** Miniatura temática opcional exibida no card do Estúdio 3D. */
	miniatura?: string;
	/** Brasão/emblema temático opcional exibido no card do Estúdio 3D. */
	emblema?: string;
	/** Selo especial para templates completos com assets + shaders exclusivos. */
	selo?: string;
	config: ConfigVisualHall;
};

export const PRESETS_VISUAIS: readonly PresetVisualCatalogo[] = [
	{
		id: 'star-wars',
		nome: 'Star Wars · Galáxia',
		descricao:
			'Resistência dos Eagles em carmesim & ouro 24k, comportas em beskar, hiperespaço 3D, sabres e Águia Jedi.',
		amostras: ['#14050a', '#ff334b', '#ffd447'],
		miniatura: ASSETS_TEMA_STAR_WARS.fundoMini,
		emblema: ASSETS_TEMA_STAR_WARS.brasao,
		selo: 'Template 3D + Assets',
		config: configVisualHallSchema.parse({
			preset: 'star-wars',
			cores: {
				fundoPrimario: '#090306',
				fundoSecundario: '#260912',
				cortina: '#1a0b10',
				destaque: '#ffd447',
				brilho: '#fff4d4',
				acento: '#ff334b',
				metalicidade: 0.95,
				rugosidade: 0.16,
				intensidadeReflexo: 1.45
			},
			luzes: {
				ambiente: 0.88,
				holofotes: 1.65,
				corLuz: '#ffd27a',
				corRecorte: '#ff2e46',
				feixesVolumetricos: true,
				quantidadeFeixes: 6,
				nevoaVolumetrica: 0.6,
				bloom: 1.2,
				velocidadeLuzes: 1.2,
				graoCinema: 0.25
			},
			efeitos3d: {
				cenarioTema: 'star-wars',
				usarAssetsTematicos: true,
				formatoFotoCard: 'inteira',
				hiperespaco: 1.35,
				sabresCruzados: true,
				holograma: 1.0,
				profundidade: 1.35,
				inclinacaoMax: 14,
				rotacaoAutomatica: true,
				velocidadeRotacao: 0.62,
				orbitarTrofeu: true,
				cameraDinamica: 1.0,
				cortina3D: true,
				audioReativo: true
			},
			particulas: {
				estilo: 'hiperespaco',
				densidade: 1.4,
				explosao: 1.65,
				chuvaPenas: true,
				ondaChoque: true
			},
			introducao: {
				ativa: true,
				mostrarCategorias: true,
				estilo: 'crawl-star-wars',
				fraseAbertura: 'Há muito tempo, numa galáxia muito, muito distante…',
				subtitulo: 'EPISÓDIO ESPECIAL',
				tituloHistoria: 'A RESISTÊNCIA DOS EAGLES',
				historia: HISTORIA_PADRAO_INTRO,
				duracaoCrawlSeg: 28
			}
		})
	},
	{
		id: 'gala-eagles',
		nome: 'Gala Eagles',
		descricao: 'Veludo carmesim imperial, ouro 24k e holofotes quentes de teatro.',
		amostras: ['#8c1420', '#f2c14e', '#120508'],
		config: CONFIG_VISUAL_PADRAO
	},
	{
		id: 'oscar-noir',
		nome: 'Obsidiana & Ouro',
		descricao: 'Preto profundo OLED, ouro champanhe espelhado e luz de estúdio dramática.',
		amostras: ['#08080c', '#f6d365', '#fff4cf'],
		config: configVisualHallSchema.parse({
			preset: 'oscar-noir',
			cores: {
				fundoPrimario: '#060609',
				fundoSecundario: '#1a1510',
				cortina: '#1b1619',
				destaque: '#f6d365',
				brilho: '#fff8db',
				acento: '#d4af37',
				metalicidade: 0.98,
				rugosidade: 0.14,
				intensidadeReflexo: 1.4
			},
			luzes: {
				ambiente: 0.72,
				holofotes: 1.65,
				corLuz: '#fff2cc',
				corRecorte: '#f6d365',
				feixesVolumetricos: true,
				quantidadeFeixes: 4,
				nevoaVolumetrica: 0.48,
				bloom: 1.05,
				velocidadeLuzes: 0.85,
				graoCinema: 0.28
			},
			particulas: {
				estilo: 'estrelas-ouro',
				densidade: 1.15,
				explosao: 1.35,
				chuvaPenas: true,
				ondaChoque: true
			}
		})
	},
	{
		id: 'aurora-celestial',
		nome: 'Aurora Celestial',
		descricao: 'Safira cósmica com feixes astrais em ciano, violeta e ouro estelar.',
		amostras: ['#0b1533', '#63d2ff', '#ffd166'],
		config: configVisualHallSchema.parse({
			preset: 'aurora-celestial',
			cores: {
				fundoPrimario: '#060919',
				fundoSecundario: '#17234d',
				cortina: '#162457',
				destaque: '#ffd166',
				brilho: '#e0f7ff',
				acento: '#63d2ff',
				metalicidade: 0.9,
				rugosidade: 0.18,
				intensidadeReflexo: 1.35
			},
			luzes: {
				ambiente: 0.95,
				holofotes: 1.55,
				corLuz: '#9be7ff',
				corRecorte: '#a78bfa',
				feixesVolumetricos: true,
				quantidadeFeixes: 5,
				nevoaVolumetrica: 0.72,
				bloom: 1.15,
				velocidadeLuzes: 1.15,
				graoCinema: 0.2
			},
			particulas: {
				estilo: 'aurora-bokeh',
				densidade: 1.3,
				explosao: 1.4,
				chuvaPenas: true,
				ondaChoque: true
			}
		})
	},
	{
		id: 'fogo-fenix',
		nome: 'Brasa Imperial',
		descricao: 'Vulcão rubi, cobre incandescente e faíscas ascendentes de alto impacto.',
		amostras: ['#b81d24', '#ff8c38', '#1c0606'],
		config: configVisualHallSchema.parse({
			preset: 'fogo-fenix',
			cores: {
				fundoPrimario: '#140404',
				fundoSecundario: '#471010',
				cortina: '#7d1118',
				destaque: '#ff9e3d',
				brilho: '#ffe8b6',
				acento: '#ff3b5c',
				metalicidade: 0.94,
				rugosidade: 0.22,
				intensidadeReflexo: 1.3
			},
			luzes: {
				ambiente: 0.82,
				holofotes: 1.75,
				corLuz: '#ffbc6b',
				corRecorte: '#ff3b5c',
				feixesVolumetricos: true,
				quantidadeFeixes: 5,
				nevoaVolumetrica: 0.65,
				bloom: 1.2,
				velocidadeLuzes: 1.35,
				graoCinema: 0.36
			},
			particulas: {
				estilo: 'brasas',
				densidade: 1.45,
				explosao: 1.6,
				chuvaPenas: true,
				ondaChoque: true
			}
		})
	},
	{
		id: 'esmeralda-real',
		nome: 'Esmeralda Real',
		descricao: 'Veludo esmeralda nobre, ouro antigo polido e atmosfera de galeria real.',
		amostras: ['#0c4235', '#e8c468', '#051410'],
		config: configVisualHallSchema.parse({
			preset: 'esmeralda-real',
			cores: {
				fundoPrimario: '#051410',
				fundoSecundario: '#0f382d',
				cortina: '#0d4a3a',
				destaque: '#e8c468',
				brilho: '#f4ffdb',
				acento: '#38d39f',
				metalicidade: 0.9,
				rugosidade: 0.22,
				intensidadeReflexo: 1.15
			},
			luzes: {
				ambiente: 0.88,
				holofotes: 1.35,
				corLuz: '#e6ffd6',
				corRecorte: '#38d39f',
				feixesVolumetricos: true,
				quantidadeFeixes: 4,
				nevoaVolumetrica: 0.58,
				bloom: 0.9,
				velocidadeLuzes: 0.9,
				graoCinema: 0.26
			},
			particulas: {
				estilo: 'penas-e-ouro',
				densidade: 1.05,
				explosao: 1.25,
				chuvaPenas: true,
				ondaChoque: true
			}
		})
	},
	{
		id: 'cristal-platina',
		nome: 'Cristal & Platina',
		descricao: 'Estúdio contemporâneo em grafite ártico, prata líquida e reflexos prismáticos.',
		amostras: ['#1c2538', '#dbeafe', '#8ec5fc'],
		config: configVisualHallSchema.parse({
			preset: 'cristal-platina',
			cores: {
				fundoPrimario: '#090d16',
				fundoSecundario: '#1c263b',
				cortina: '#1f2b44',
				destaque: '#d8e4f5',
				brilho: '#ffffff',
				acento: '#7cc4ff',
				metalicidade: 1.0,
				rugosidade: 0.1,
				intensidadeReflexo: 1.5
			},
			luzes: {
				ambiente: 1.0,
				holofotes: 1.5,
				corLuz: '#e6f2ff',
				corRecorte: '#7cc4ff',
				feixesVolumetricos: true,
				quantidadeFeixes: 4,
				nevoaVolumetrica: 0.45,
				bloom: 1.0,
				velocidadeLuzes: 1.0,
				graoCinema: 0.16
			},
			particulas: {
				estilo: 'neve-cristal',
				densidade: 1.2,
				explosao: 1.3,
				chuvaPenas: false,
				ondaChoque: true
			}
		})
	}
];

export const ROTULO_ESTILO_PARTICULAS: Record<EstiloParticulas, string> = {
	'estrelas-ouro': 'Poeira e estrelas douradas',
	hiperespaco: 'Salto hiperespacial & sabres',
	brasas: 'Brasas e faíscas vivas',
	'aurora-bokeh': 'Orbes bokeh celestiais',
	'penas-e-ouro': 'Penas e brilho imperial',
	'neve-cristal': 'Cristais prismáticos'
};

export const ROTULO_CURVA_ANIMACAO: Record<
	CurvaAnimacao,
	{ rotulo: string; css: string; gsap: string }
> = {
	cinematica: {
		rotulo: 'Cinemática (Expo)',
		css: 'cubic-bezier(0.19, 1, 0.22, 1)',
		gsap: 'expo.out'
	},
	elastica: {
		rotulo: 'Elástica (Spring)',
		css: 'cubic-bezier(0.22, 1.24, 0.36, 1)',
		gsap: 'back.out(1.65)'
	},
	suave: {
		rotulo: 'Suave (Apple)',
		css: 'cubic-bezier(0.32, 0.72, 0, 1)',
		gsap: 'power3.out'
	},
	instantanea: {
		rotulo: 'Direta (Ágil)',
		css: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
		gsap: 'power2.out'
	}
};

/** Mescla com segurança qualquer entrada parcial/antiga sobre a configuração padrão. */
export function normalizarConfigVisual(entrada: unknown): ConfigVisualHall {
	if (!entrada || typeof entrada !== 'object') return structuredClone(CONFIG_VISUAL_PADRAO);
	const obj = entrada as Record<string, unknown>;
	const mesclado = {
		preset: obj.preset ?? CONFIG_VISUAL_PADRAO.preset,
		cores: {
			...CONFIG_VISUAL_PADRAO.cores,
			...(typeof obj.cores === 'object' && obj.cores ? obj.cores : {})
		},
		luzes: {
			...CONFIG_VISUAL_PADRAO.luzes,
			...(typeof obj.luzes === 'object' && obj.luzes ? obj.luzes : {})
		},
		efeitos3d: {
			...CONFIG_VISUAL_PADRAO.efeitos3d,
			...(typeof obj.efeitos3d === 'object' && obj.efeitos3d ? obj.efeitos3d : {})
		},
		particulas: {
			...CONFIG_VISUAL_PADRAO.particulas,
			...(typeof obj.particulas === 'object' && obj.particulas ? obj.particulas : {})
		},
		tempos: {
			...CONFIG_VISUAL_PADRAO.tempos,
			...(typeof obj.tempos === 'object' && obj.tempos ? obj.tempos : {})
		},
		introducao: {
			...CONFIG_VISUAL_PADRAO.introducao,
			...(typeof obj.introducao === 'object' && obj.introducao ? obj.introducao : {})
		},
		encerramento: {
			...CONFIG_VISUAL_PADRAO.encerramento,
			...(typeof obj.encerramento === 'object' && obj.encerramento ? obj.encerramento : {})
		}
	};
	const parsed = configVisualHallSchema.safeParse(mesclado);
	return parsed.success ? parsed.data : structuredClone(CONFIG_VISUAL_PADRAO);
}

/**
 * Aplica um tema pronto mantendo (opcionalmente) tempos, qualidade e textos customizados da introdução.
 * Os textos da noite (encerramento e rodapé) são da equipe, não do tema: ficam sempre.
 */
export function aplicarPresetVisual(
	presetId: Exclude<PresetVisualId, 'personalizado'>,
	atual?: ConfigVisualHall,
	preservarTemposEQualidade = true
): ConfigVisualHall {
	const encontrado =
		PRESETS_VISUAIS.find((p) => p.id === presetId) ??
		PRESETS_VISUAIS.find((p) => p.id === 'gala-eagles') ??
		PRESETS_VISUAIS[0]!;
	const base = structuredClone(encontrado.config);
	if (atual && preservarTemposEQualidade) {
		base.tempos = structuredClone(atual.tempos);
		base.efeitos3d.qualidade = atual.efeitos3d.qualidade;
		base.efeitos3d.modo = atual.efeitos3d.modo;
		base.efeitos3d.formatoFotoCard = atual.efeitos3d.formatoFotoCard;
		base.efeitos3d.exibicaoTrofeus = atual.efeitos3d.exibicaoTrofeus;
		// Preserva a história personalizada caso a equipe já tenha escrito o próprio roteiro
		if (atual.introducao.historia !== HISTORIA_PADRAO_INTRO) {
			base.introducao.historia = atual.introducao.historia;
			base.introducao.tituloHistoria = atual.introducao.tituloHistoria;
			base.introducao.subtitulo = atual.introducao.subtitulo;
			base.introducao.fraseAbertura = atual.introducao.fraseAbertura;
		}
	}
	if (atual) base.encerramento = structuredClone(atual.encerramento);
	return base;
}

/** Nome legível do tema ativo (para selos de edição, cabeçalho do Estúdio 3D e histórico anual). */
export function nomeDoTemaVisual(cfg: ConfigVisualHall): string {
	if (cfg.preset !== 'personalizado') {
		return PRESETS_VISUAIS.find((p) => p.id === cfg.preset)?.nome ?? 'Personalizado';
	}
	if (cfg.efeitos3d.cenarioTema === 'star-wars') return 'Star Wars (personalizado)';
	return 'Personalizado';
}

/**
 * Resolve o visual efetivo de uma edição do Eagles Awards: quando a edição tem tema próprio
 * salvo, ele prevalece sempre, independente de alterações feitas no Estúdio 3D global.
 */
export function resolverVisualEdicao(
	visualEdicao: ConfigVisualHall | null | undefined,
	visualGlobal: ConfigVisualHall
): ConfigVisualHall {
	return visualEdicao ?? visualGlobal;
}

// ---- Utilitários de cor ---------------------------------------------------------

export function hexParaRgb(hex: string): [number, number, number] {
	const limpo = hex.replace('#', '');
	if (limpo.length !== 6) return [242, 193, 78];
	const r = parseInt(limpo.slice(0, 2), 16);
	const g = parseInt(limpo.slice(2, 4), 16);
	const b = parseInt(limpo.slice(4, 6), 16);
	return [Number.isFinite(r) ? r : 242, Number.isFinite(g) ? g : 193, Number.isFinite(b) ? b : 78];
}

export function rgbParaHex(r: number, g: number, b: number): string {
	const cl = (n: number) =>
		Math.max(0, Math.min(255, Math.round(n)))
			.toString(16)
			.padStart(2, '0');
	return `#${cl(r)}${cl(g)}${cl(b)}`;
}

/** Interpola duas cores hex (`t ∈ [0, 1]`). */
export function misturarHex(hexA: string, hexB: string, t: number): string {
	const [r1, g1, b1] = hexParaRgb(hexA);
	const [r2, g2, b2] = hexParaRgb(hexB);
	const k = Math.max(0, Math.min(1, t));
	return rgbParaHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

/** Formata `r, g, b` para uso direto em `rgba(var(--hall-ouro-rgb), 0.4)`. */
export function hexParaRgbCss(hex: string): string {
	const [r, g, b] = hexParaRgb(hex);
	return `${r}, ${g}, ${b}`;
}

// ---- Perfil de performance adaptativo (roda liso na maioria dos dispositivos) ----

export type PerfilGraficoResolvido = {
	tier: 'ultra' | 'equilibrado' | 'leve';
	dprMax: number;
	particulasMult: number;
	feixesMax: number;
	antialias: boolean;
	sombras: boolean;
	shaderQualidade: number;
};

export type CapacidadeDispositivo = {
	nucleos?: number;
	memoriaGb?: number;
	mobile?: boolean;
	economiaDados?: boolean;
};

export function resolverPerfilGrafico(
	qualidade: QualidadeGrafica,
	cap?: CapacidadeDispositivo
): PerfilGraficoResolvido {
	let tier: 'ultra' | 'equilibrado' | 'leve';
	if (qualidade === 'ultra' || qualidade === 'equilibrado' || qualidade === 'leve') {
		tier = qualidade;
	} else {
		const nucleos = cap?.nucleos ?? 4;
		const memoria = cap?.memoriaGb ?? 4;
		const mobile = cap?.mobile ?? false;
		if (cap?.economiaDados || nucleos <= 2 || memoria <= 2) {
			tier = 'leve';
		} else if (mobile || nucleos <= 4 || memoria <= 4) {
			tier = 'equilibrado';
		} else {
			tier = 'ultra';
		}
	}

	if (tier === 'ultra') {
		return {
			tier,
			dprMax: 1.75,
			particulasMult: 1.2,
			feixesMax: 6,
			antialias: true,
			sombras: true,
			shaderQualidade: 1.0
		};
	}
	if (tier === 'equilibrado') {
		return {
			tier,
			dprMax: 1.25,
			particulasMult: 0.72,
			feixesMax: 4,
			antialias: true,
			sombras: false,
			shaderQualidade: 0.75
		};
	}
	return {
		tier,
		dprMax: 1.0,
		particulasMult: 0.42,
		feixesMax: 2,
		antialias: false,
		sombras: false,
		shaderQualidade: 0.5
	};
}

/** Detecta capacidades do navegador atual sem usar user-agent frágil. */
export function detectarCapacidadeNavegador(): CapacidadeDispositivo {
	if (typeof navigator === 'undefined') return {};
	const nav = navigator as Navigator & {
		deviceMemory?: number;
		connection?: { saveData?: boolean };
	};
	const mobile =
		typeof window !== 'undefined' &&
		(window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768);
	return {
		nucleos: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4,
		memoriaGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
		mobile,
		economiaDados: Boolean(nav.connection?.saveData)
	};
}

// ---- Mapeamento completo para variáveis CSS -------------------------------------

export function variaveisCssDoHall(cfg: ConfigVisualHall): Record<string, string> {
	const { cores, luzes, efeitos3d, tempos } = cfg;
	const ouroMedio = misturarHex(cores.destaque, '#000000', 0.22);
	const ouroEscuro = misturarHex(cores.destaque, '#000000', 0.54);
	const cortinaEscura = misturarHex(cores.cortina, '#000000', 0.56);
	const cortinaMedia = misturarHex(cores.cortina, '#000000', 0.24);
	const cortinaClara = misturarHex(cores.cortina, '#ffffff', 0.18);
	const gabineteTopo = misturarHex(cores.fundoSecundario, cores.cortina, 0.22);
	const velocidade = Math.max(0.5, Math.min(2, tempos.velocidadeGeral));
	const curva = ROTULO_CURVA_ANIMACAO[tempos.curva] ?? ROTULO_CURVA_ANIMACAO.cinematica;

	return {
		'--hall-fundo-1': cores.fundoPrimario,
		'--hall-fundo-2': cores.fundoSecundario,
		'--hall-gabinete-topo': gabineteTopo,
		'--hall-cortina': cores.cortina,
		'--hall-cortina-escura': cortinaEscura,
		'--hall-cortina-media': cortinaMedia,
		'--hall-cortina-clara': cortinaClara,
		'--hall-ouro': cores.destaque,
		'--hall-ouro-medio': ouroMedio,
		'--hall-ouro-escuro': ouroEscuro,
		'--hall-brilho': cores.brilho,
		'--hall-acento': cores.acento,
		'--hall-luz': luzes.corLuz,
		'--hall-recorte': luzes.corRecorte,
		'--hall-ouro-rgb': hexParaRgbCss(cores.destaque),
		'--hall-brilho-rgb': hexParaRgbCss(cores.brilho),
		'--hall-acento-rgb': hexParaRgbCss(cores.acento),
		'--hall-luz-rgb': hexParaRgbCss(luzes.corLuz),
		'--hall-recorte-rgb': hexParaRgbCss(luzes.corRecorte),
		'--hall-fundo-1-rgb': hexParaRgbCss(cores.fundoPrimario),
		'--hall-fundo-2-rgb': hexParaRgbCss(cores.fundoSecundario),
		'--hall-cortina-rgb': hexParaRgbCss(cores.cortina),
		'--hall-bloom': String(luzes.bloom),
		'--hall-holofotes': String(luzes.holofotes),
		'--hall-ambiente': String(luzes.ambiente),
		'--hall-reflexo': String(cores.intensidadeReflexo),
		'--hall-profundidade': String(efeitos3d.profundidade),
		'--hall-velocidade': String(velocidade),
		'--hall-vel-luzes': String(luzes.velocidadeLuzes),
		'--hall-grao': (luzes.graoCinema * 0.085).toFixed(4),
		'--hall-ease': curva.css,
		'--hall-dur-cortina': `${Math.round(tempos.cortinaMs / velocidade)}ms`,
		'--hall-dur-suspense': `${Math.round(tempos.suspenseMs / velocidade)}ms`,
		'--hall-perspectiva': `${Math.round(1150 - efeitos3d.profundidade * 220)}px`
	};
}

export function estiloCssDoHall(cfg: ConfigVisualHall): string {
	return Object.entries(variaveisCssDoHall(cfg))
		.map(([k, v]) => `${k}: ${v}`)
		.join('; ');
}
