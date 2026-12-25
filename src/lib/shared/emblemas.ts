/**
 * Emblemas: patches que a pessoa ganha por algo que fez, no app ou fora dele. A liderança cria, muda
 * e entrega. Os que têm regra o app confere sozinho. Sem pontos, níveis nem comparação entre pessoas.
 */

export const SIMBOLOS = {
	aguia: 'Águia',
	asas: 'Asas',
	pena: 'Pena',
	ninho: 'Ninho',
	estrela: 'Estrela',
	coracao: 'Coração',
	chama: 'Chama',
	luz: 'Luz',
	cruz: 'Cruz',
	biblia: 'Bíblia',
	oracao: 'Oração',
	igreja: 'Igreja',
	maos: 'Mãos',
	amigos: 'Amigos',
	joinha: 'Joinha',
	retrato: 'Retrato',
	casa: 'Casa',
	porta: 'Porta',
	calendario: 'Calendário',
	prancheta: 'Prancheta',
	celular: 'Celular',
	sino: 'Sino',
	camera: 'Câmera',
	musica: 'Música',
	microfone: 'Microfone',
	cozinha: 'Cozinha',
	artes: 'Artes',
	carro: 'Carro',
	bussola: 'Bússola',
	barraca: 'Barraca',
	montanha: 'Montanha',
	arvore: 'Árvore',
	camisa: 'Camisa',
	trofeu: 'Troféu',
	coroa: 'Coroa',
	raio: 'Raio'
} as const;

export const FORMAS = {
	redondo: 'Redondo',
	escudo: 'Escudo',
	hexagono: 'Hexágono',
	losango: 'Losango',
	selo: 'Selo',
	flamula: 'Flâmula'
} as const;

export const CORES = {
	vermelho: 'Vermelho',
	laranja: 'Laranja',
	dourado: 'Dourado',
	verde: 'Verde',
	turquesa: 'Turquesa',
	azul: 'Azul',
	roxo: 'Roxo',
	rosa: 'Rosa',
	grafite: 'Grafite'
} as const;

type Contada = { um: string; varios: string };
const ENCONTROS: Contada = { um: 'encontro', varios: 'encontros' };

/** O que o app confere sozinho. `conta`: vale a partir de um número. */
export const REGRAS = {
	foto: { rotulo: 'Foto no perfil', conta: null },
	respostas: { rotulo: 'Encontros respondidos', conta: ENCONTROS },
	instalou: { rotulo: 'App instalado', conta: null },
	alertas: { rotulo: 'Lembretes ligados', conta: null },
	chegada: { rotulo: 'Primeiros passos completos', conta: null },
	tour: { rotulo: 'Tour feito', conta: null },
	'ficha-draft': { rotulo: 'Ficha do Draft completa', conta: null },
	presencas: { rotulo: 'Encontros a que veio', conta: ENCONTROS },
	servicos: { rotulo: 'Encontros em que serviu', conta: ENCONTROS },
	momentos: { rotulo: 'Encontros com fotos da pessoa', conta: ENCONTROS },
	tarefas: { rotulo: 'Tarefas concluídas', conta: { um: 'tarefa', varios: 'tarefas' } },
	anos: { rotulo: 'Anos nos Eagles', conta: { um: 'ano', varios: 'anos' } },
	'app-pronto': { rotulo: 'App preparado para a equipe', conta: null }
} as const satisfies Record<string, { rotulo: string; conta: Contada | null }>;

export type Simbolo = keyof typeof SIMBOLOS;
export type Forma = keyof typeof FORMAS;
export type Cor = keyof typeof CORES;
export type Regra = keyof typeof REGRAS;

export const MAX_DA_META = 500;
/** Quantos cabem na carta do perfil. */
export const MAX_NA_CARTA = 3;

/** "A partir de" quanto, nas regras que contam; `null` nas outras. */
export function metaDaRegra(regra: Regra | null, meta: number | null): number | null {
	return regra && REGRAS[regra].conta ? (meta ?? 1) : null;
}

/** A frase com que o emblema já nasce, a partir da regra. */
export function comoSeGanha(regra: Regra, meta = 1): string {
	const umOu = (um: string, varios: (n: number) => string) => (meta === 1 ? um : varios(meta));
	const frases: Record<Regra, string> = {
		foto: 'Colocar a foto no perfil.',
		respostas: umOu('Responder se vai a um encontro.', (n) => `Responder se vai a ${n} encontros.`),
		instalou: 'Instalar o Eagles no celular ou no computador.',
		alertas: 'Ligar os lembretes do Eagles no aparelho.',
		chegada:
			'Completar os primeiros passos: foto, resposta a um encontro, app instalado e lembretes.',
		tour: 'Fazer o tour e conhecer o app.',
		'ficha-draft': 'Completar a ficha do Draft: altura, peso, lado dominante e camiseta.',
		presencas: umOu('Vir a um encontro.', (n) => `Vir a ${n} encontros.`),
		servicos: umOu('Servir em um encontro.', (n) => `Servir em ${n} encontros.`),
		momentos: umOu(
			'Mandar fotos de um encontro para os Momentos.',
			(n) => `Mandar fotos de ${n} encontros para os Momentos.`
		),
		tarefas: umOu('Concluir uma tarefa.', (n) => `Concluir ${n} tarefas.`),
		anos: umOu('Completar um ano nos Eagles.', (n) => `Completar ${n} anos nos Eagles.`),
		'app-pronto':
			'Preparar o app para a equipe: pessoas, tipos de evento, subgrupos e o primeiro encontro.'
	};
	return frases[regra];
}

/** O desenho é texto solto: o app publicado pode não conhecer ainda um símbolo novo da API. */
export type Emblema = {
	id: string;
	nome: string;
	/** Como se ganha. */
	descricao: string;
	simbolo: string;
	forma: string;
	cor: string;
};

export type EmblemaGanho = Emblema & {
	/** O dia em que a pessoa fez; nulo quando ninguém anotou. */
	em: string | null;
	/** O que a liderança escreveu ao entregar. */
	motivo: string | null;
	daLideranca: boolean;
};

export type EmblemaPorGanhar = Emblema & {
	/** Diz ao app onde se faz aquilo; nula nos que só a liderança entrega. */
	regra: string | null;
};

/** O que a própria pessoa vê no perfil. */
export type MeusEmblemas = {
	ganhos: EmblemaGanho[];
	porGanhar: EmblemaPorGanhar[];
	/** Os que aparecem na carta, na ordem. */
	naCarta: string[];
};

/** O que cada primeiro passo dá, e completar todos. Falta o que a liderança parou de entregar. */
export type EmblemasDaChegada = Partial<
	Record<'resposta' | 'foto' | 'instalar' | 'alertas' | 'completo', Emblema>
>;

/** O que a liderança vê na ficha de alguém. */
export type EmblemasDaPessoa = {
	ganhos: EmblemaGanho[];
	/** Quem pergunta entrega emblemas a ela, e tira os que entregou. */
	podeEntregar: boolean;
	/** Os que ela ainda não tem. */
	paraEntregar: Emblema[];
};

/** Um emblema na tela de quem cuida deles. */
export type EmblemaDaEquipe = Emblema & {
	regra: Regra | null;
	meta: number | null;
	ativo: boolean;
	/** Quantas pessoas têm. */
	pessoas: number;
};

export type QuemTemOEmblema = {
	id: string;
	nome: string;
	em: string | null;
	motivo: string | null;
	daLideranca: boolean;
	entreguePor: string | null;
};
