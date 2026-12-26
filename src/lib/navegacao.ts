/**
 * Navegação do app: o que aparece no menu de cada pessoa.
 *
 * A tela só ESCONDE o que o servidor já nega: um item fora do menu continua
 * barrado na API. Aqui as regras são as mesmas que a tela inicial já usava
 * para os atalhos, num lugar só, para o menu lateral (desktop), a barra
 * inferior (celular) e a tela "Mais" não divergirem.
 */

import { NOME_DO_ASSISTENTE } from '$shared/assistente';

export type NomeIcone =
	| 'inicio'
	| 'eventos'
	| 'grupos'
	| 'escalas'
	| 'tarefas'
	| 'frequencia'
	| 'draft'
	| 'comunicacao'
	| 'sino'
	| 'pessoas'
	| 'financeiro'
	| 'assistente'
	| 'lideranca'
	| 'admin'
	| 'perfil'
	| 'sessoes'
	| 'chave'
	| 'mais'
	| 'sair'
	| 'calendario'
	| 'bolo'
	| 'trofeu'
	| 'emblema';

export type Secao = 'dia_a_dia' | 'cuidar' | 'administrar' | 'conta';

/**
 * Tom do módulo: a cor do ícone na navegação (`--mod-*` em tokens.css).
 * Ajuda a reconhecer o módulo de relance; nunca é o único sinal.
 */
export type TomModulo =
	| 'inicio'
	| 'eventos'
	| 'grupos'
	| 'escalas'
	| 'tarefas'
	| 'comunicacao'
	| 'draft'
	| 'pessoas'
	| 'frequencia'
	| 'financeiro'
	| 'assistente'
	| 'lideranca'
	| 'calendario'
	| 'hall'
	| 'emblemas'
	| 'neutro';

export type ItemNav = {
	href: string;
	rotulo: string;
	/** Rótulo que cabe na barra inferior do celular. */
	rotuloCurto: string;
	icone: NomeIcone;
	secao: Secao;
	tom: TomModulo;
	/** O que se faz ali, em poucas palavras (busca rápida e dicas). */
	descricao: string;
};

export const TITULO_SECAO: Record<Secao, string | null> = {
	dia_a_dia: null,
	cuidar: 'Cuidar',
	administrar: 'Administrar',
	conta: 'Sua conta'
};

type Permissoes = Pick<readonly string[], 'includes'>;

const tem = (permissoes: Permissoes, ...chaves: string[]) =>
	chaves.some((c) => permissoes.includes(c));

export function itensNavegacao(permissoes: Permissoes): ItemNav[] {
	const itens: Array<ItemNav | false> = [
		{
			href: '/inicio',
			rotulo: 'Início',
			rotuloCurto: 'Início',
			icone: 'inicio',
			secao: 'dia_a_dia',
			tom: 'inicio',
			descricao: 'Resumo da semana e próximos passos'
		},
		tem(permissoes, 'event.view') && {
			href: '/eventos',
			rotulo: 'Eventos',
			rotuloCurto: 'Eventos',
			icone: 'eventos',
			secao: 'dia_a_dia',
			tom: 'eventos',
			descricao: 'Agenda, PGs, presença e chamada'
		},
		tem(permissoes, 'group.view') && {
			href: '/grupos',
			rotulo: 'Subgrupos',
			rotuloCurto: 'Subgrupos',
			icone: 'grupos',
			secao: 'dia_a_dia',
			tom: 'grupos',
			descricao: 'Subgrupos e quem está em cada um'
		},
		tem(permissoes, 'responsibility.view') && {
			href: '/responsabilidades',
			rotulo: 'Escalas',
			rotuloCurto: 'Escalas',
			icone: 'escalas',
			secao: 'dia_a_dia',
			tom: 'escalas',
			descricao: 'Quem serve em cada encontro'
		},
		tem(permissoes, 'responsibility.view') && {
			href: '/tarefas',
			rotulo: 'Tarefas',
			rotuloCurto: 'Tarefas',
			icone: 'tarefas',
			secao: 'dia_a_dia',
			tom: 'tarefas',
			descricao: 'Combinados das atas e prazos'
		},
		{
			href: '/comunicacao',
			rotulo: 'Avisos',
			rotuloCurto: 'Avisos',
			icone: 'comunicacao',
			secao: 'dia_a_dia',
			tom: 'comunicacao',
			descricao: 'Avisos e mensagens para o WhatsApp'
		},
		tem(permissoes, 'person.view') && {
			href: '/draft',
			rotulo: 'Draft',
			rotuloCurto: 'Draft',
			icone: 'draft',
			secao: 'dia_a_dia',
			tom: 'draft',
			descricao: 'Em que time você caiu e as cartas da equipe'
		},
		tem(permissoes, 'person.view') && {
			href: '/aniversariantes',
			rotulo: 'Aniversariantes',
			rotuloCurto: 'Aniversários',
			icone: 'bolo',
			secao: 'dia_a_dia',
			tom: 'calendario',
			descricao: 'Quem faz aniversário neste mês'
		},
		tem(permissoes, 'hall.view') && {
			href: '/hall-da-fama',
			rotulo: 'Hall da Fama',
			rotuloCurto: 'Hall',
			icone: 'trofeu',
			secao: 'dia_a_dia',
			tom: 'hall',
			descricao: 'Troféus da equipe e o Eagles Awards'
		},
		tem(permissoes, 'person.create', 'person.invite') && {
			href: '/pessoas',
			rotulo: 'Pessoas',
			rotuloCurto: 'Pessoas',
			icone: 'pessoas',
			secao: 'cuidar',
			tom: 'pessoas',
			descricao: 'Cadastro, convites e fichas'
		},
		tem(permissoes, 'attendance.report') && {
			href: '/frequencia',
			rotulo: 'Frequência',
			rotuloCurto: 'Frequência',
			icone: 'frequencia',
			secao: 'cuidar',
			tom: 'frequencia',
			descricao: 'Quem tem vindo e quem sumiu'
		},
		tem(permissoes, 'emblem.manage') && {
			href: '/emblemas',
			rotulo: 'Emblemas',
			rotuloCurto: 'Emblemas',
			icone: 'emblema',
			secao: 'cuidar',
			tom: 'emblemas',
			descricao: 'O que a equipe pode ganhar e quem já ganhou'
		},
		tem(permissoes, 'finance.view_all', 'finance.view_group', 'finance.view_own') && {
			href: '/financeiro',
			rotulo: 'Financeiro',
			rotuloCurto: 'Financeiro',
			icone: 'financeiro',
			secao: 'cuidar',
			tom: 'financeiro',
			descricao: 'Caixa, contribuições e despesas'
		},
		tem(permissoes, 'ai.use_basic', 'ai.use_analytics', 'ai.use_finance') && {
			href: '/assistente',
			rotulo: NOME_DO_ASSISTENTE,
			rotuloCurto: NOME_DO_ASSISTENTE,
			icone: 'assistente',
			secao: 'cuidar',
			tom: 'assistente',
			descricao: 'Assistente para conversar sobre o app, a Bíblia e a equipe'
		},
		tem(permissoes, 'rbac.manage') && {
			href: '/lideranca',
			rotulo: 'Liderança',
			rotuloCurto: 'Liderança',
			icone: 'lideranca',
			secao: 'administrar',
			tom: 'lideranca',
			descricao: 'Líderes e mandatos'
		},
		tem(permissoes, 'settings.manage', 'rbac.manage', 'account.manage', 'audit.view') && {
			href: '/admin',
			rotulo: 'Administração',
			rotuloCurto: 'Admin',
			icone: 'admin',
			secao: 'administrar',
			tom: 'neutro',
			descricao: 'Contas, papéis, funcionalidades e auditoria'
		},
		{
			href: '/perfil',
			rotulo: 'Meu perfil',
			rotuloCurto: 'Perfil',
			icone: 'perfil',
			secao: 'conta',
			tom: 'neutro',
			descricao: 'Seus dados, frequência e atributos'
		},
		{
			href: '/conta/sessoes',
			rotulo: 'Aparelhos conectados',
			rotuloCurto: 'Aparelhos',
			icone: 'sessoes',
			secao: 'conta',
			tom: 'neutro',
			descricao: 'Onde a sua conta está aberta'
		},
		{
			href: '/conta/senha',
			rotulo: 'Alterar senha',
			rotuloCurto: 'Senha',
			icone: 'chave',
			secao: 'conta',
			tom: 'neutro',
			descricao: 'Criar uma senha nova'
		}
	];
	return itens.filter((i): i is ItemNav => i !== false);
}

/** Quantos atalhos cabem na barra inferior antes do "Mais". */
export const ATALHOS_NA_BARRA = 4;

/**
 * Barra inferior do celular: os primeiros itens do dia a dia, e "Mais" com o
 * resto. Quem tem só 4 itens do dia a dia ou menos vê todos eles e o "Mais"
 * (que sempre leva ao perfil e à saída).
 */
export function itensBarraInferior(itens: ItemNav[]): ItemNav[] {
	return itens.filter((i) => i.secao === 'dia_a_dia').slice(0, ATALHOS_NA_BARRA);
}

/**
 * Pendências que viram número ao lado do módulo (só para quem organiza).
 * Vêm do resumo da tela inicial (`dashboard.pendencias`), sem chamada a mais.
 */
export type Pendencias = {
	pedidosDeSenha?: number;
	escalasPropostas?: number;
	escalasParaTrocar?: { total: number; eventoId: string };
	despesasPendentes?: number;
	sugestoesIaPendentes?: number;
};

const PENDENCIA_POR_ROTA: Record<string, (p: Pendencias) => number> = {
	'/responsabilidades': (p) => (p.escalasPropostas ?? 0) + (p.escalasParaTrocar?.total ?? 0),
	'/financeiro': (p) => p.despesasPendentes ?? 0,
	'/assistente': (p) => p.sugestoesIaPendentes ?? 0,
	'/admin': (p) => p.pedidosDeSenha ?? 0
};

export function contagemPendente(href: string, pendencias: Pendencias | null | undefined): number {
	const valor = pendencias ? PENDENCIA_POR_ROTA[href]?.(pendencias) : undefined;
	return valor && valor > 0 ? Math.floor(valor) : 0;
}

/** O item de navegação que contém a rota (para tom, ícone e direção da transição). */
export function itemDaRota(itens: readonly ItemNav[], pathname: string): ItemNav | undefined {
	return itens.find((i) => estaAtivo(pathname, i.href));
}

/** O item está ativo na rota atual? Início só na própria rota; os demais incluem as subpáginas. */
export function estaAtivo(pathname: string, href: string): boolean {
	if (href === '/inicio') return pathname === '/inicio';
	return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Rotas que não usam a moldura do app (sem menu): entrada, convite, senha e
 * a raiz, que só redireciona. Todo o resto exige sessão.
 */
const ROTAS_SEM_MOLDURA = [
	'/entrar',
	'/convite',
	'/esqueci-senha',
	'/resetar-senha',
	'/solicitar-cadastro',
	// Ficha pelo link da equipe: pública, sem sessão.
	'/cadastro'
];

/** Rotas que ocupam a tela inteira, sem menu nem barra: a cerimônia do Eagles Awards. */
const ROTAS_TELA_CHEIA = ['/hall-da-fama/cerimonia'];

const dentroDe = (pathname: string, rotas: readonly string[]) =>
	rotas.some((r) => pathname === r || pathname.startsWith(`${r}/`));

export function telaCheia(pathname: string): boolean {
	return dentroDe(pathname, ROTAS_TELA_CHEIA);
}

/** Página que pede sessão: toda a parte de dentro do app. */
export function paginaComSessao(pathname: string): boolean {
	return pathname !== '/' && !dentroDe(pathname, ROTAS_SEM_MOLDURA);
}

export function usaMoldura(pathname: string): boolean {
	return paginaComSessao(pathname) && !telaCheia(pathname);
}
