import type { ItemNav, TomModulo } from '$lib/navegacao';
import type { NomeIcone } from '$ui/Icone.svelte';

/**
 * Tipos do roteiro do tour guiado.
 *
 * O roteiro está escrito uma vez só, com a permissão de cada parte
 * (`se`/`seNao`). `montar.ts` entrega o que a pessoa abre, com os textos já
 * escolhidos: quem tem um papel feito sob medida vê exatamente o que ele
 * alcança (TG-01).
 */

export type PlataformaTour = 'desktop' | 'mobile';
export type PapelTour = 'visitante' | 'membro' | 'conselheiro' | 'lider';

/** De quem é o botão, quando nem todo mundo da equipe o tem. */
export type SoPara = 'conselheiro' | 'lider';

export type Condicao = {
	/** Só para quem tem ao menos uma destas permissões. */
	se?: string | readonly string[];
	/** Só para quem não tem nenhuma destas. */
	seNao?: string | readonly string[];
	/** Só no celular ou só no computador. */
	em?: PlataformaTour;
};

/** Um texto só, ou o primeiro que serve para as permissões da pessoa. */
export type Texto = string | readonly (Condicao & { texto: string })[];

/** Aba (`Abas`) ou modo de ver (`Segmentos`) que a tela abre antes de explicar. */
export type AcaoAbaTour = { tipo: 'aba' | 'segmento'; valor: string };

/**
 * Onde a tela fica. Quando o endereço depende dos dados (a página de um
 * encontro), o tour descobre um exemplo na hora.
 */
export type RotaTour =
	string | { de: 'encontro' | 'subgrupo' | 'pessoa' | 'emblema' | 'premiacao' };

// --- Como está escrito -------------------------------------------------------

export type BotaoEscrito = Condicao & {
	id: string;
	/** Igual ao que está na tela (TG-02). */
	nome: string;
	/** O que faz e o que acontece depois, em até 170 letras (TG-07). */
	faz: Texto;
	/** "Aparece quando…", para o que nem sempre está na tela (TG-03). */
	quando?: Texto;
	/**
	 * Os textos que estão na tela, quando não são o nome. É por eles que o tour
	 * acha o botão; mais de um ilumina todos juntos.
	 */
	rotulos?: readonly string[];
	/** Seletor, para a parte da tela que não tem um texto só dela. */
	alvo?: string;
	/** Com `alvo`: ilumina tudo o que ele acha, e não só o primeiro. */
	todos?: boolean;
	/** Procura só dentro desta parte da tela. */
	dentro?: string;
	/**
	 * O que o tour abre para o botão aparecer: uma linha da lista ou o "Mais
	 * opções". Só para o que abre e fecha, nunca para o que faz alguma coisa.
	 */
	abre?: string;
};

export type TelaEscrita = Condicao & {
	id: string;
	nome: string;
	/** O que se vê nesta tela. */
	resumo: Texto;
	rota: RotaTour;
	aba?: AcaoAbaTour;
	/** O que a luz mostra ao chegar. Sem isto, o cabeçalho da tela. */
	alvo?: string;
	/** "Abre quando…", se a tela depende dos dados. */
	quando?: string;
	/** No celular, abre a gaveta do Menu. */
	gaveta?: boolean;
	botoes: readonly BotaoEscrito[];
};

export type ModuloEscrito = Condicao & {
	id: string;
	/** Item do menu que dá o nome, o ícone e a cor. */
	href: ItemNav['href'];
	/** Para o que não é item do menu (notificações, o próprio menu). */
	proprio?: { titulo: string; icone: NomeIcone; tom: TomModulo };
	/** Para que o módulo serve. */
	serve: Texto;
	/** O que a pessoa pode fazer ali. */
	pode: readonly (string | (Condicao & { texto: string }))[];
	/** O que ali é com outro papel. */
	comOutros?: Texto;
	telas: readonly TelaEscrita[];
};

// --- Como a pessoa vê --------------------------------------------------------

export type BotaoTour = {
	id: string;
	nome: string;
	faz: string;
	quando?: string;
	rotulos: readonly string[];
	alvo?: string;
	todos?: boolean;
	dentro?: string;
	abre?: string;
	/** Uma parte da tela, e não um botão com texto próprio. */
	parte: boolean;
	soPara?: SoPara;
	/** Posição na tela: é o número da etiqueta. */
	numero: number;
};

export type TelaTour = {
	id: string;
	nome: string;
	resumo: string;
	rota: RotaTour;
	aba?: AcaoAbaTour;
	alvo?: string;
	quando?: string;
	gaveta: boolean;
	botoes: BotaoTour[];
};

export type ModuloTour = {
	id: string;
	href: string;
	titulo: string;
	icone: NomeIcone;
	tom: TomModulo;
	serve: string;
	pode: string[];
	comOutros?: string;
	soPara?: SoPara;
	telas: TelaTour[];
};

/**
 * `modulo` abre o módulo, `tela` apresenta a tela, `botao` explica um botão,
 * `mais` junta os que não estão na tela agora, e `fim` fecha o tour.
 */
export type TipoPasso = 'modulo' | 'tela' | 'botao' | 'mais' | 'fim';

/** Por tela, os botões que não estão nela agora. */
export type Ausentes = ReadonlyMap<string, ReadonlySet<string>>;

export type PassoTour = {
	id: string;
	tipo: TipoPasso;
	titulo: string;
	texto: string;
	quando?: string;
	/** Linha de apoio no fim do passo (só no tour rápido). */
	nota?: string;
	modulo: ModuloTour;
	indiceModulo: number;
	tela: TelaTour;
	botao?: BotaoTour;
	/** No passo `mais`: o que aparece em outra hora. */
	ausentes?: BotaoTour[];
	/** Onde o passo está dentro do módulo, a partir de 1. */
	posicao: number;
	totalDoModulo: number;
};
