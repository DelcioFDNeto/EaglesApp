import { goto } from '$app/navigation';
import { limparAoSair } from '$lib/ao-sair';
import { api, apiCache, duranteASaida, limparCacheFotos, type Inicio } from '$lib/api';
import { limparCacheLocal, mesmaPessoa } from '$lib/cache/sync';
import type { Pendencias } from '$lib/navegacao';
import { recentes } from '$lib/recentes.svelte';
import { renovarSessao } from '$lib/renovar-sessao';

/**
 * Quem está usando o app: nome, permissões e contagem de notificações não lidas,
 * para a moldura (menu + sino) montar os itens. Vem do mesmo `/api/inicio` da tela
 * inicial, com cache local, então abrir o app não custa uma chamada a mais.
 *
 * Isto só decide o que MOSTRAR. Quem decide o que a pessoa PODE é o servidor.
 */

export type ProximoEvento = { id: string; titulo: string; inicio: string; fim?: string };

type DadosSessao = {
	pessoaId: string | null;
	nome: string;
	papeis: string[];
	permissoes: string[];
	notificacoesNaoLidas: number;
	/** Números ao lado dos módulos (só para quem organiza). */
	pendencias: Pendencias | null;
	/** Para o cartão de saudação do menu. */
	proximoEvento: ProximoEvento | null;
	/** Senha provisória do suporte: a moldura lembra de criar a própria. */
	trocarSenha: boolean;
	/** O botão do assistente aparece. */
	assistente: boolean;
};

type CamposInicio = Pick<
	Inicio,
	| 'pessoaId'
	| 'nome'
	| 'papeis'
	| 'permissoes'
	| 'notificacoesNaoLidas'
	| 'dashboard'
	| 'proximoEvento'
	| 'trocarSenha'
	| 'assistente'
>;

let dados = $state<DadosSessao | null>(null);
let carregando = $state(true);
let naoLidas = $state(0);
let pendente: Promise<void> | null = null;
let buscouNaoLidas = false;
let sincronizandoNaoLidas = false;

function normalizarTotal(valor: number): number {
	return Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : 0;
}

async function buscarNaoLidas(): Promise<void> {
	if (sincronizandoNaoLidas || typeof window === 'undefined') return;
	if (!dados && !localStorage.getItem('eagles_token')) return;
	sincronizandoNaoLidas = true;
	const aindaVale = mesmaPessoa();
	try {
		const res = await api.get('/api/notificacoes?apenasNaoLidas=1&limite=1');
		if (!res.ok) return;
		const corpo = (await res.json().catch(() => null)) as { naoLidas?: number } | null;
		if (aindaVale() && corpo && typeof corpo.naoLidas === 'number') {
			sessao.setNotificacoesNaoLidas(corpo.naoLidas);
		}
	} catch {
		// Offline ou indisponível: mantém o último valor conhecido.
	} finally {
		sincronizandoNaoLidas = false;
	}
}

function sincronizarNaoLidasSilencioso() {
	if (buscouNaoLidas || typeof window === 'undefined') return;
	buscouNaoLidas = true;
	void buscarNaoLidas();
}

function aplicarInicio(inicio: CamposInicio, daCopia = false) {
	if (typeof inicio.notificacoesNaoLidas === 'number') {
		naoLidas = normalizarTotal(inicio.notificacoesNaoLidas);
		buscouNaoLidas = true;
	}
	const painel = inicio.dashboard;
	const evento = inicio.proximoEvento;
	dados = {
		pessoaId: inicio.pessoaId ?? null,
		nome: inicio.nome,
		papeis: inicio.papeis ?? [],
		permissoes: inicio.permissoes,
		notificacoesNaoLidas: naoLidas,
		pendencias:
			painel && (painel.perfil === 'lider' || painel.perfil === 'conselheiro')
				? (painel.pendencias ?? null)
				: null,
		proximoEvento: evento
			? {
					id: evento.id,
					titulo: evento.title,
					inicio: evento.startsAt,
					fim: evento.terminaEm
				}
			: null,
		// A cópia pode ser de antes de a pessoa criar a dela, e a moldura a levaria de volta à troca.
		trocarSenha: inicio.trocarSenha === true && !daCopia,
		assistente: inicio.assistente === true
	};
	if (daCopia) return;
	if (typeof inicio.notificacoesNaoLidas !== 'number') {
		sincronizarNaoLidasSilencioso();
	}
	void renovarSessao();
}

export const sessao = {
	get dados() {
		return dados;
	},

	/** O servidor ainda não respondeu: `dados` é nulo ou o que a última cópia do aparelho dizia. */
	get carregando() {
		return carregando;
	},

	get notificacoesNaoLidas() {
		return naoLidas;
	},

	/** Atualiza a contagem de notificações não lidas exibida no sino da moldura. */
	setNotificacoesNaoLidas(total: number) {
		naoLidas = normalizarTotal(total);
		buscouNaoLidas = true;
		if (dados) {
			dados = { ...dados, notificacoesNaoLidas: naoLidas };
		}
	},

	/** Reconsulta silenciosamente o total de não lidas no servidor. */
	atualizarNaoLidas(): Promise<void> {
		return buscarNaoLidas();
	},

	/**
	 * Mantém o sino atualizado sem recarregar a página: ao voltar para a aba,
	 * recuperar conexão, receber um Web Push pelo Service Worker ou a cada 60 s
	 * enquanto a aba estiver visível. Retorna a função de limpeza.
	 */
	iniciarSincronizacaoNotificacoes(): () => void {
		if (typeof window === 'undefined') return () => {};

		const atualizarSeVisivel = () => {
			if (document.visibilityState === 'visible' && dados) {
				void buscarNaoLidas();
				// Quem deixa o app aberto de um dia para o outro também está usando.
				void renovarSessao();
			}
		};

		const aoMensagemSw = (event: MessageEvent) => {
			const msg = event.data as { type?: string; href?: string } | null;
			if (!msg || typeof msg !== 'object') return;
			if (msg.type === 'EAGLES_PUSH_RECEIVED') {
				void buscarNaoLidas();
			} else if (
				msg.type === 'EAGLES_NAVIGATE' &&
				typeof msg.href === 'string' &&
				msg.href.startsWith('/')
			) {
				void goto(msg.href);
			}
		};

		document.addEventListener('visibilitychange', atualizarSeVisivel);
		window.addEventListener('online', atualizarSeVisivel);
		if ('serviceWorker' in navigator) {
			navigator.serviceWorker.addEventListener('message', aoMensagemSw);
		}
		const intervalo = window.setInterval(atualizarSeVisivel, 60_000);

		return () => {
			document.removeEventListener('visibilitychange', atualizarSeVisivel);
			window.removeEventListener('online', atualizarSeVisivel);
			if ('serviceWorker' in navigator) {
				navigator.serviceWorker.removeEventListener('message', aoMensagemSw);
			}
			window.clearInterval(intervalo);
		};
	},

	/** Atualiza com o que a tela inicial acabou de receber (evita outra chamada). */
	definir(inicio: CamposInicio) {
		aplicarInicio(inicio);
	},

	/** A pessoa criou a própria senha: some o lembrete da senha provisória. */
	senhaTrocada() {
		if (dados) dados = { ...dados, trocarSenha: false };
	},

	/**
	 * Carrega uma vez; chamadas seguintes reaproveitam a mesma promessa. Enquanto a resposta vem, a
	 * moldura já aparece com a última cópia.
	 */
	carregar(): Promise<void> {
		if (pendente) return pendente;
		if (dados) return Promise.resolve();
		const esta = apiCache
			.abrirInicio((copia) => {
				if (!dados) aplicarInicio(copia.dados, true);
			})
			.then((inicio) => {
				if (!inicio.copiaDe || !dados) aplicarInicio(inicio.dados, Boolean(inicio.copiaDe));
			})
			.catch(() => {
				// Sem conexão e sem cache: o menu mostra só o básico. Um 401 já
				// leva para /entrar dentro de `apiFetch`.
			})
			.finally(() => {
				// Quem saiu e entrou enquanto isso já tem a sua.
				if (pendente !== esta) return;
				pendente = null;
				carregando = false;
			});
		return (pendente = esta);
	},

	/** Busca de novo: quem acabou de mudar um encontro vê o próximo certo no menu. */
	async atualizar(): Promise<void> {
		try {
			const { dados: inicio, copiaDe } = await apiCache.inicio();
			// Sem conexão, o menu continua com o que já mostrava.
			if (!copiaDe) aplicarInicio(inicio);
		} catch {
			// Nem cópia: também fica como estava.
		}
	},

	/** Começa a sessão de quem acabou de entrar neste aparelho. */
	async entrar(token: string) {
		await this.limpar();
		localStorage.setItem('eagles_token', token);
		void import('$lib/alertas/aparelho').then((m) => m.conferirDono()).catch(() => {});
	},

	/** Limpa dados da sessão anterior (troca de conta ou expiração em aparelho compartilhado). */
	async limpar() {
		recentes.limpar();
		limparAoSair();
		limparCacheFotos();
		dados = null;
		carregando = true;
		pendente = null;
		naoLidas = 0;
		buscouNaoLidas = false;
		await limparCacheLocal().catch(() => {});
	},

	sair(): Promise<void> {
		return duranteASaida(async () => {
			try {
				// Antes do logout, que é quando o servidor ainda sabe de quem é o aparelho.
				const { desligarAoSair } = await import('$lib/alertas/aparelho');
				await desligarAoSair();
			} catch {
				// Sem o módulo (rede caiu no meio de uma atualização), a saída segue.
			}
			try {
				await api.post('/api/auth/logout');
			} catch {
				// Mesmo sem conexão, a sessão local é encerrada.
			} finally {
				localStorage.removeItem('eagles_token');
				// Aparelho compartilhado: o próximo a entrar não pode ver, nem offline,
				// o que ficou guardado da sessão anterior.
				await this.limpar();
				await goto('/entrar');
			}
		});
	}
};
