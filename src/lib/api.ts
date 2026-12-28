/**
 * Camada de chamada à API da VPS (Opção B: Firebase Hosting + API separada).
 *
 * O frontend no Firebase é estático: não há server actions nem sessão
 * server-side. Toda chamada vai por fetch com JWT no header Authorization.
 *
 * Inclui cache local (IndexedDB) para especialidades críticas que precisam
 * funcionar offline ou em rede fraca.
 */

import * as envPublico from '$env/static/public';
import {
	abrirComCopia,
	buscarComCache,
	esquecerPedidos,
	limparCacheLocal,
	type Copia
} from '$lib/cache/sync';
import { rotaDeEntrada } from '$lib/destino';
import type { Chegada } from '$lib/chegada/regras';
import { recentes } from '$lib/recentes.svelte';
import type { AtributosPessoa } from '$shared/atributos';
import type { ConquistaGuardada } from '$shared/conquistas';
import type { Emblema } from '$shared/emblemas';
import type { MinhaFuncao, Servico, SituacaoNaEscala } from '$shared/escala';
import type { MomentosNovos } from '$shared/midias';
import type { MinhaResposta, OpcaoRsvp } from '$shared/rsvp';

/**
 * Endereço da API, fixado no build a partir de `PUBLIC_API_URL`
 * (`.env.production` para o Firebase/APK; ver DEPLOY.md).
 *
 * Sem a variável, usa a mesma origem: é o caso do `npm run dev`, em que os
 * `+server.ts` rodam no próprio servidor do Vite. O build de produção do SPA
 * se recusa a sair sem ela (svelte.config.js), então este padrão nunca chega
 * ao Firebase.
 *
 * Import por namespace porque a variável pode não existir: um import nomeado
 * de `$env/static/public` quebraria o build quando ela falta.
 */
const API_URL = ((envPublico as Record<string, string | undefined>).PUBLIC_API_URL ?? '').replace(
	/\/+$/,
	''
);

/**
 * Endereço completo de um caminho da API, na mesma base do `apiFetch`. Para o que o navegador
 * busca sozinho (`<img>`, `<video>`, link de download), que não leva o token: só serve com
 * caminho que já traz a própria autorização, como os links assinados das mídias.
 */
export function urlDaApi(path: string): string {
	return `${API_URL}${path}`;
}

/** A pessoa está saindo da conta: um pedido recusado agora é da sessão que ela mesma encerrou. */
let saindo = false;

/** Roda a saída da conta. Quem leva à entrada é ela, e não um pedido que ainda estava no caminho. */
export async function duranteASaida(sair: () => Promise<void>): Promise<void> {
	saindo = true;
	try {
		await sair();
	} finally {
		saindo = false;
	}
}

const PRAZO_DA_LEITURA_MS = 20_000;

/**
 * Com a conexão parada, o navegador espera por minutos, e a tela que carrega nunca chega ao "Tentar
 * de novo". O prazo é só para a resposta começar: um arquivo grande leva o tempo dele.
 */
async function lerComPrazo(url: string, opts: RequestInit): Promise<Response> {
	const desistir = new AbortController();
	const prazo = setTimeout(() => desistir.abort(), PRAZO_DA_LEITURA_MS);
	try {
		return await fetch(url, { ...opts, signal: desistir.signal });
	} finally {
		clearTimeout(prazo);
	}
}

let gravando = 0;

/** Muda quando algo começa ou acaba de ser gravado: o que foi lido entre um e outro pode ser velho. */
export const gravacoes = (): number => gravando;

/** Sem prazo: desistir no meio deixaria a dúvida se salvou. */
async function gravar(url: string, opts: RequestInit): Promise<Response> {
	gravando += 1;
	try {
		return await fetch(url, opts);
	} finally {
		gravando += 1;
		esquecerPedidos();
	}
}

export async function apiFetch(path: string, opts: RequestInit = {}): Promise<Response> {
	const token = typeof localStorage !== 'undefined' ? localStorage.getItem('eagles_token') : null;
	const ehFormData = typeof FormData !== 'undefined' && opts.body instanceof FormData;
	const leitura = (opts.method ?? 'GET') === 'GET';
	// Quem traz o próprio cancelamento cuida do prazo.
	const pedir = !leitura ? gravar : opts.signal ? fetch : lerComPrazo;

	const res = await pedir(`${API_URL}${path}`, {
		...opts,
		headers: {
			...(ehFormData ? {} : { 'Content-Type': 'application/json' }),
			...(token ? { Authorization: `Bearer ${token}` } : {}),
			...opts.headers
		}
	});

	if (res.status === 401 && typeof window !== 'undefined') {
		// A pessoa saiu, ou deu lugar a outra, enquanto a resposta vinha: a recusa é da sessão de
		// antes. Não encerra a de agora, nem leva quem entra à tela de quem saiu.
		if (saindo || localStorage.getItem('eagles_token') !== token) return res;
		localStorage.removeItem('eagles_token');
		// Sessão encerrada remotamente ou expirada: limpa rastros em aparelho compartilhado.
		recentes.limpar();
		limparCacheFotos();
		await limparCacheLocal().catch(() => {});
		const { pathname, search, hash } = window.location;
		if (!pathname.startsWith('/entrar')) {
			window.location.href = rotaDeEntrada(pathname + search + hash);
		}
	}

	return res;
}

/** Baixa um arquivo autenticado (`/api/arquivos/...`) como Object URL segura (sem JWT na querystring). */
export async function buscarBlobUrl(path: string): Promise<string | null> {
	if (!path) return null;
	if (!path.startsWith('/api/')) return path;
	const res = await apiFetch(path, { method: 'GET' });
	if (!res.ok) return null;
	const blob = await res.blob();
	return URL.createObjectURL(blob);
}

/**
 * Baixa um arquivo autenticado como `ArrayBuffer` (usado para decodificar áudios na Web Audio API).
 * O que não vem é `null`, por recusa do servidor ou queda da rede: um áudio a menos não derruba a
 * tela.
 */
export async function buscarArrayBuffer(path: string): Promise<ArrayBuffer | null> {
	if (!path) return null;
	try {
		const res = await apiFetch(path, { method: 'GET' });
		return res.ok ? await res.arrayBuffer() : null;
	} catch {
		return null;
	}
}

const cacheFotos = new Map<string, Promise<string | null>>();

/**
 * Resolve URL de foto (`/api/arquivos/...` autenticada ou `https://...` externa)
 * com cache em memória na sessão para evitar requisições repetidas em listas.
 */
export function buscarFotoUrl(path: string | null | undefined): Promise<string | null> {
	const limpa = path?.trim();
	if (!limpa) return Promise.resolve(null);
	if (!limpa.startsWith('/api/')) return Promise.resolve(limpa);

	let promessa = cacheFotos.get(limpa);
	if (!promessa) {
		promessa = buscarBlobUrl(limpa)
			.then((url) => {
				if (!url) cacheFotos.delete(limpa);
				return url;
			})
			.catch(() => {
				cacheFotos.delete(limpa);
				return null;
			});
		cacheFotos.set(limpa, promessa);
	}
	return promessa;
}

export function limparCacheFotos(): void {
	for (const promessa of cacheFotos.values()) {
		void promessa.then((url) => {
			if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
		});
	}
	cacheFotos.clear();
}

/** Helpers tipados para verbos comuns */
export const api = {
	get: (path: string, opts?: RequestInit) => apiFetch(path, { ...opts, method: 'GET' }),
	post: (path: string, body?: unknown, opts?: RequestInit) =>
		apiFetch(path, {
			...opts,
			method: 'POST',
			body: body !== undefined ? JSON.stringify(body) : undefined
		}),
	upload: (path: string, formData: FormData, opts?: RequestInit) =>
		apiFetch(path, {
			...opts,
			method: 'POST',
			body: formData
		}),
	put: (path: string, body?: unknown, opts?: RequestInit) =>
		apiFetch(path, {
			...opts,
			method: 'PUT',
			body: body !== undefined ? JSON.stringify(body) : undefined
		}),
	patch: (path: string, body?: unknown, opts?: RequestInit) =>
		apiFetch(path, {
			...opts,
			method: 'PATCH',
			body: body !== undefined ? JSON.stringify(body) : undefined
		}),
	delete: (path: string, opts?: RequestInit) => apiFetch(path, { ...opts, method: 'DELETE' })
};

export type CargoPessoa = {
	chave: string;
	nome: string;
};

export type Perfil = {
	id: string;
	nome: string;
	dataNascimento: string | null;
	criadoEm: string;
	podeAlterarStatus?: boolean;
	podeAvaliarAtributos?: boolean;
	atributos?: AtributosPessoa;
	/** O prêmio mais recente no Eagles Awards: o selo do cartão de jogador. */
	premio?: { categoria: string; ano: number } | null;
	/** Cargos ativos na equipe (ex.: Líder, Conselheiro), além do estágio base. */
	cargos?: CargoPessoa[];
	/** Os últimos encontros em que a pessoa serviu. */
	ondeServiu?: Servico[];
	conquistas?: ConquistaGuardada[];
	/** Os da carta, no máximo três. A API anterior não manda. */
	emblemasNaCarta?: Emblema[];
	perfil: {
		telefone: string | null;
		whatsapp: string | null;
		email: string | null;
		dataNascimento: string | null;
		fotoUrl: string | null;
		relacionamento: string | null;
		irmaos: string | null;
		vinculosFamiliares: string | null;
		status: string;
		dataEntrada: string | null;
		frequencia: number;
		apelido: string | null;
		observacoes: string | null;
		bairro?: string | null;
		cidade?: string | null;
		uf?: string | null;
		talentos?: string[];
		entradaAno?: number | null;
		entradaOutsideId?: string | null;
		entradaOutsideNome?: string | null;
		aindaSemOutside?: boolean | null;
	} | null;
	historico: Array<{
		id: string;
		deStatus: string | null;
		paraStatus: string;
		motivo: string | null;
		mudadoPor: string | null;
		eventoId: string | null;
		grupoId: string | null;
		ocorridoEm: string;
	}>;
};

export type Sessao = {
	id: string;
	aparelho: string;
	criadaEm: string;
	/** Último dia de uso. A API anterior não manda. */
	usadaEm?: string;
	atual: boolean;
};

export type DashboardPendencias = {
	/** Quem pediu senha nova e espera esta pessoa mandar o link. */
	pedidosDeSenha?: number;
	pedidosDeAcesso?: number;
	fichasParaRevisar?: number;
	convitesAbertos?: number;
	escalasPropostas?: number;
	/** Funções que ficaram sem ninguém, e o encontro mais perto entre elas. */
	escalasParaTrocar?: { total: number; eventoId: string };
	despesasPendentes?: number;
	sugestoesIaPendentes?: number;
};

export type DashboardInicio =
	| {
			perfil: 'lider' | 'conselheiro';
			frequenciaPg30d?: {
				taxaPresenca: number | null;
				chamadas: number;
				mediaPresentes: number | null;
			};
			pessoasNovas30d?: number;
			subgrupos?: {
				ativos: number;
				pessoasAlocadas: number;
				membrosSemSubgrupo: number;
			};
			pendencias?: DashboardPendencias;
			financeiro?: {
				arrecadadoCents: number;
				despesasCents: number;
				saldoCents: number;
			};
	  }
	| {
			perfil: 'membro';
			/** Só para quem cuida de um subgrupo e responde aos cadastros. */
			pendencias?: DashboardPendencias;
			meuSubgrupo: { id: string; nome: string } | null;
			minhaFrequencia90d?: {
				taxa: number | null;
				presencas: number;
				esperados: number;
			};
			minhasContribuicoes?: {
				totalCents: number;
				quantidade: number;
			};
	  }
	| {
			perfil: 'visitante';
			pendencias?: DashboardPendencias;
	  };

export type Inicio = {
	pessoaId?: string;
	nome: string;
	papeis: string[];
	permissoes: string[];
	notificacoesNaoLidas?: number;
	/** A pessoa pode conversar com o assistente; ausente enquanto a API publicada for a antiga. */
	assistente?: boolean;
	proximoEvento: {
		id: string;
		title: string;
		startsAt: string;
		location: string | null;
		status: string;
		tipoNome: string | null;
		/** Até aí, é o de agora; ausente enquanto a API publicada for a antiga. */
		terminaEm?: string;
		/** `null` para quem só vê o encontro, ou se já começou; ausente na API antiga. */
		resposta?: { opcoes: OpcaoRsvp[]; minha: MinhaResposta | null } | null;
		/** Funções da própria pessoa neste encontro. */
		funcoes?: MinhaFuncao[];
	} | null;
	proximasResponsabilidades: Array<{
		id: string;
		eventId: string;
		eventoTitulo: string;
		eventoInicio: string;
		responsabilidadeNome: string;
		status: string;
		situacao?: SituacaoNaEscala | null;
	}>;
	ultimoAviso?: {
		id: string;
		title: string;
		body: string;
		publishedAt: string | null;
	} | null;
	/** Só para Master e líderes: mandato vencendo/vencido ou vaga aberta. */
	avisoLideranca?: string | null;
	/** Para quem organiza: o que já foi feito (`null` = não se aplica a esta pessoa). */
	primeirosPassos?: {
		subgrupo?: boolean | null;
		pg?: boolean | null;
		tipoEvento: boolean | null;
		pessoas: boolean | null;
		evento: boolean | null;
	};
	/** Nos primeiros 30 dias de acesso: o que a pessoa já fez (`null` = não se aplica a ela). */
	chegada?: Chegada | null;
	/** O último encontro em que a pessoa serviu, nos 7 dias depois dele. */
	obrigado?: Servico | null;
	/** Encontros que receberam fotos ou vídeos há pouco, a começar pelo último. */
	momentosNovos?: MomentosNovos[];
	/** Visão resumida da tela inicial, ajustada às permissões da pessoa (§22). */
	dashboard?: DashboardInicio;
	/** Entrou com senha provisória do suporte e ainda não criou a própria. */
	trocarSenha?: boolean;
};

export const apiCache = {
	perfil: () => buscarComCache<Perfil>('/api/pessoas/me'),
	sessoes: () => buscarComCache<Sessao[]>('/api/sessoes'),
	inicio: () => buscarComCache<Inicio>('/api/inicio'),
	/** Para abrir na hora: `mostrarCopia` recebe a última cópia enquanto a resposta vem. */
	abrirInicio: (mostrarCopia: (copia: Copia<Inicio>) => void) =>
		abrirComCopia<Inicio>('/api/inicio', mostrarCopia)
};
