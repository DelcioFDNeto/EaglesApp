/**
 * Gerenciador de sincronização offline/online.
 *
 * - Quando há conexão: busca na API, salva no IndexedDB e retorna os dados.
 *   Se a API falhar, tenta o cache como fallback. Ao abrir uma tela, a cópia
 *   pode aparecer antes, enquanto a resposta vem (`abrirComCopia`).
 * - Quando não há conexão: retorna direto do IndexedDB se existir.
 * - Quando a conexão volta: dispara sincronização automática das especialidades
 *   que estavam em uso.
 */

import { apiFetch } from '$lib/api';
import { cacheSalvar, cacheLer, cacheRemover, cacheLimparTudo } from './indexeddb';

const MAPA_STORE_POR_ENDPOINT = {
	'/api/pessoas/me': 'perfil',
	'/api/sessoes': 'sessoes',
	'/api/inicio': 'inicio'
} as const;
type Endpoint = keyof typeof MAPA_STORE_POR_ENDPOINT;

let ouvintesConectados: Array<(online: boolean) => void> = [];
let ouvintesJanelaRegistrados = false;
let sincronizando = false;

/** Muda quando alguém sai ou entra neste aparelho. */
let pessoa = 0;

/**
 * Quem pede algo à API guarda isto antes: na volta, diz se quem usa o app ainda é quem pediu. O que
 * estava no caminho quando a pessoa saiu não pode ser guardado, nem aparecer para a próxima.
 */
export function mesmaPessoa(): () => boolean {
	const quem = pessoa;
	return () => quem === pessoa;
}

/** Chama os ouvintes quando o estado de conexão muda. */
function notificarConectados(online: boolean) {
	for (const fn of ouvintesConectados) fn(online);
}

/** Detecta se está online agora. */
export function estaOnline(): boolean {
	return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

/** Registra um ouvinte para mudanças de conexão. */
export function aoMudarConexao(callback: (online: boolean) => void) {
	ouvintesConectados.push(callback);

	if (typeof window !== 'undefined' && !ouvintesJanelaRegistrados) {
		ouvintesJanelaRegistrados = true;
		window.addEventListener('online', () => {
			notificarConectados(true);
			sincronizarEspecialidades();
		});
		window.addEventListener('offline', () => {
			notificarConectados(false);
		});
	}

	return () => {
		ouvintesConectados = ouvintesConectados.filter((f) => f !== callback);
	};
}

/** O que a API devolveu ou, em `copiaDe`, a hora em que a cópia do aparelho foi guardada. */
export type ComCopia<T> = { dados: T; copiaDe?: number };

/** Nulo: a API recusou, ou quem pediu já saiu. Sem rede, estoura. */
async function pedirEGuardar<T>(endpoint: Endpoint): Promise<T | null> {
	const aindaVale = mesmaPessoa();
	const resposta = await apiFetch(endpoint);
	if (!resposta.ok) return null;
	const dados = (await resposta.json()) as T;
	if (!aindaVale()) return null;
	// Falha no IndexedDB não pode descartar uma resposta válida da API.
	await cacheSalvar(MAPA_STORE_POR_ENDPOINT[endpoint], endpoint, dados).catch(() => {});
	return aindaVale() ? dados : null;
}

/**
 * O que ainda está no caminho serve a quem pedir o mesmo: ao abrir o app, a moldura e o Início pedem
 * juntos; quando a internet volta, também.
 */
const noCaminho = new Map<Endpoint, Promise<unknown>>();

function pedirUmaVez<T>(endpoint: Endpoint): Promise<T | null> {
	const atual = noCaminho.get(endpoint) as Promise<T | null> | undefined;
	if (atual) return atual;
	const pedido = pedirEGuardar<T>(endpoint).finally(() => {
		if (noCaminho.get(endpoint) === pedido) noCaminho.delete(endpoint);
	});
	noCaminho.set(endpoint, pedido);
	return pedido;
}

/** Algo foi gravado: a resposta que já vinha pode ser de antes. Quem pedir agora pede de novo. */
export function esquecerPedidos(): void {
	noCaminho.clear();
}

async function lerCopia<T>(endpoint: Endpoint): Promise<Required<ComCopia<T>> | null> {
	// Se o app fechou no meio da saída, a cópia ainda está aqui: é de quem saiu.
	if (!localStorage.getItem('eagles_token')) return null;
	const copia = await cacheLer<T>(MAPA_STORE_POR_ENDPOINT[endpoint], endpoint).catch(() => null);
	return copia && { dados: copia.dado, copiaDe: copia.atualizadoEm };
}

/**
 * Busca dados de um endpoint com cache local.
 * Prioridade: API (se online) → última cópia, seja de quando for → erro.
 */
export async function buscarComCache<T>(endpoint: Endpoint): Promise<ComCopia<T>> {
	const aindaVale = mesmaPessoa();
	const online = estaOnline();

	if (online) {
		const dados = await pedirUmaVez<T>(endpoint).catch(() => null);
		if (dados !== null) return { dados };
	}

	const copia = await lerCopia<T>(endpoint);
	if (copia && aindaVale()) return copia;

	// Se não tem cache nem conexão, lança erro acionável.
	throw new Error(online ? 'erro_ao_buscar' : 'sem_conexao');
}

/**
 * Para a tela abrir na hora: enquanto a resposta vem, `mostrarCopia` recebe a última cópia. Sem
 * internet, a cópia já é a resposta, e a tela não troca duas vezes.
 */
export async function abrirComCopia<T>(
	endpoint: Endpoint,
	mostrarCopia: (copia: Required<ComCopia<T>>) => void
): Promise<ComCopia<T>> {
	const aindaVale = mesmaPessoa();
	let respondeu = false;
	if (estaOnline()) {
		void lerCopia<T>(endpoint).then((copia) => {
			if (copia && !respondeu && aindaVale()) mostrarCopia(copia);
		});
	}
	try {
		return await buscarComCache<T>(endpoint);
	} finally {
		respondeu = true;
	}
}

/**
 * Sincroniza todas as especialidades contra a API quando a conexão volta.
 * Lê do cache para saber o que precisa ser atualizado e dispara fetch em
 * paralelo.
 */
export async function sincronizarEspecialidades(): Promise<void> {
	if (sincronizando) return;
	sincronizando = true;

	try {
		const online = estaOnline();
		if (!online) return;

		// Ignora falhas individuais; a próxima tentativa será na próxima mudança de conexão ou na
		// próxima abertura da tela.
		await Promise.allSettled((Object.keys(MAPA_STORE_POR_ENDPOINT) as Endpoint[]).map(pedirUmaVez));
	} finally {
		sincronizando = false;
	}
}

/**
 * Limpa toda a cache local (IndexedDB + caches de dados do Service Worker).
 * Chamada no logout, 401 ou troca de conta para proteger aparelhos compartilhados.
 */
export async function limparCacheLocal(): Promise<void> {
	// Antes de tudo: o que ainda está no caminho já é de quem saiu.
	pessoa += 1;
	esquecerPedidos();
	try {
		await cacheLimparTudo();
	} catch {
		// Indisponibilidade do IndexedDB não pode impedir a limpeza do cache do Service Worker.
	}
	if (typeof caches !== 'undefined') {
		try {
			const chaves = await caches.keys();
			await Promise.all(
				chaves
					.filter((chave) => chave.startsWith('eagles-dados-'))
					.map((chave) => caches.delete(chave))
			);
		} catch {
			// Melhor esforço: indisponibilidade da Cache API não bloqueia o logout.
		}
	}
}

/**
 * Remove o perfil da cache (ex: após alteração de dados cadastrais).
 */
export async function removerPerfilCache(): Promise<void> {
	await cacheRemover('perfil', '/api/pessoas/me');
}
