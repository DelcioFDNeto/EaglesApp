/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />

import { build, files, version } from '$service-worker';
import { comTelaMontada, daMesmaVersao } from '$lib/cache/casca';
import { foraDoCache, vaiNaInstalacao } from '$lib/cache/fora-do-cache';

/**
 * Service worker do Eagles App.
 *
 * Estratégia deliberadamente conservadora (RNF-04, seção 13.4):
 *
 *   - A casca, os arquivos do build e os estáticos → cache primeiro. São da
 *     mesma versão e não trazem dado nenhum, então nunca servem conteúdo velho.
 *   - Dados → REDE PRIMEIRO, cache como rede de segurança. O inverso mostraria
 *     a agenda da semana passada como se fosse a desta, e dado errado com cara
 *     de certo é pior que tela de erro.
 *   - POST, PUT, DELETE → nunca passam pelo cache.
 *
 * Não há sincronização offline de escrita aqui. Fila de RSVP e presença é
 * assunto do M06, quando existir RSVP para enfileirar.
 */

const sw = self as unknown as ServiceWorkerGlobalScope;

const PREFIXO_APP = 'eagles-app-';
const CACHE_APP = PREFIXO_APP + version;
const CACHE_DADOS = `eagles-dados-${version}`;

const ARQUIVOS_FIXOS = [...build, ...files.filter(vaiNaInstalacao)];
/** O nome muda com o conteúdo: a cópia de um desses serve sempre, de qualquer versão. */
const DO_BUILD = '/_app/immutable/';
/** Onde o servidor entrega a casca, e onde ela fica guardada. */
const CASCA = '/';

async function guardarCasca(cache: Cache) {
	// Direto do servidor: a do cache do navegador pode ser a da versão que está saindo.
	const resposta = await fetch(CASCA, { cache: 'reload' });
	const html = await resposta.clone().text();
	if (comTelaMontada(html)) return;
	if (!resposta.ok || resposta.redirected || !daMesmaVersao(html, build)) {
		throw new Error('A página no ar não é a desta versão.');
	}
	await cache.put(CASCA, resposta);
}

sw.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE_APP);
			try {
				await Promise.all([cache.addAll(ARQUIVOS_FIXOS), guardarCasca(cache)]);
			} catch (erro) {
				// Incompleta não serve: o navegador tenta de novo na próxima abertura.
				await caches.delete(CACHE_APP);
				throw erro;
			}
			// Ativa imediatamente: um deploy de correção não deve esperar a
			// pessoa fechar todas as abas para valer.
			await sw.skipWaiting();
		})()
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const outras = (await caches.keys()).filter((c) => c !== CACHE_APP && c !== CACHE_DADOS);
			// A anterior fica: quem está com o app aberto nela ainda vai pedir as partes que baixam
			// depois, e o servidor não as tem mais.
			const anterior = outras
				.filter((c) => c.startsWith(PREFIXO_APP))
				.sort()
				.at(-1);
			await Promise.all(outras.filter((c) => c !== anterior).map((c) => caches.delete(c)));
			await sw.clients.claim();
		})()
	);
});

/** Uma tela do app, e não um arquivo aberto direto nem a API. */
const ehTela = (pathname: string) =>
	!pathname.startsWith('/api/') && !pathname.startsWith('/_app/') && !files.includes(pathname);

/** A casca não é a página de ninguém: serve até para a entrada, que nunca é guardada. */
async function abrirTela(request: Request, pathname: string): Promise<Response> {
	const casca = await (await caches.open(CACHE_APP)).match(CASCA);
	if (casca) return casca;
	return foraDoCache(pathname) ? fetch(request) : redePrimeiro(request);
}

async function doAparelho(request: Request, pathname: string): Promise<Response> {
	const guardado =
		(await (await caches.open(CACHE_APP)).match(pathname)) ?? (await caches.match(pathname));
	if (guardado) return guardado;
	const resposta = await fetch(request);
	// O Firebase entrega a página do app no lugar do que não existe mais. Como código, ela só falharia
	// adiante, e com um erro que não diz nada.
	const ehPagina = resposta.headers.get('content-type')?.startsWith('text/html');
	return ehPagina ? new Response(null, { status: 404 }) : resposta;
}

async function redePrimeiro(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE_DADOS);

	try {
		const resposta = await fetch(request);
		if (resposta.ok && resposta.status === 200) {
			cache.put(request, resposta.clone());
		}
		return resposta;
	} catch {
		const guardado = await cache.match(request);
		if (guardado) return guardado;

		return new Response(
			'<!doctype html><html lang="pt-BR"><meta charset="utf-8">' +
				'<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
				'<meta name="color-scheme" content="light dark">' +
				'<title>Sem conexão · Eagles</title>' +
				'<style>body{font-family:system-ui,-apple-system,sans-serif;display:grid;place-items:center;' +
				'min-height:100dvh;margin:0;background:#FAF6F5;color:#221215;text-align:center;' +
				'padding:calc(2rem + env(safe-area-inset-top,0px)) calc(1.5rem + env(safe-area-inset-right,0px)) ' +
				'calc(2rem + env(safe-area-inset-bottom,0px)) calc(1.5rem + env(safe-area-inset-left,0px))}' +
				'h1{font-size:1.5rem;margin:0 0 .5rem}p{color:#4C3337;max-width:32ch}' +
				'@media(prefers-color-scheme:dark){body{background:#14080B;color:#F4EEEE}p{color:#CBB5B8}}</style>' +
				'<div><h1>Você está sem conexão</h1>' +
				'<p>Assim que a internet voltar, é só recarregar. O que você já viu continua disponível.</p></div>',
			{ status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }
		);
	}
}

sw.addEventListener('fetch', (event) => {
	const { request } = event;

	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== location.origin) return;

	if (request.mode === 'navigate' && ehTela(url.pathname)) {
		event.respondWith(abrirTela(request, url.pathname));
	} else if (foraDoCache(url.pathname)) {
		return;
	} else if (ARQUIVOS_FIXOS.includes(url.pathname) || url.pathname.startsWith(DO_BUILD)) {
		event.respondWith(doAparelho(request, url.pathname));
	} else {
		event.respondWith(redePrimeiro(request));
	}
});

// ---------------------------------------------------------------------------
// Web Push (alertas em segundo plano + abertura direta na tela da notificação)
// ---------------------------------------------------------------------------

sw.addEventListener('push', (event) => {
	let dados: { title?: string; body?: string; href?: string; tag?: string; kind?: string } = {};
	try {
		dados = event.data ? (event.data.json() as typeof dados) : {};
	} catch {
		const texto = event.data?.text() ?? '';
		if (texto) dados = { body: texto };
	}

	const title = dados.title?.trim() || 'Eagles App';
	const body = dados.body?.trim() || 'Você tem uma nova notificação.';
	const href =
		typeof dados.href === 'string' && dados.href.startsWith('/') ? dados.href : '/notificacoes';
	const tag = dados.tag?.trim() || `eagles-${dados.kind || 'alerta'}`;

	event.waitUntil(
		(async () => {
			await sw.registration.showNotification(title, {
				body,
				icon: '/icone-192.png',
				badge: '/selo-notificacao.png',
				tag,
				data: { href }
			});

			// Atualiza o selo do ícone na Tela de Início (iOS 16.4+ PWA).
			const navComSelo = sw.navigator as WorkerNavigator & {
				setAppBadge?: (count?: number) => Promise<void>;
			};
			try {
				await navComSelo.setAppBadge?.();
			} catch {
				// Sem suporte ou fora do modo instalado.
			}

			// Avisa abas abertas para atualizar o sino e exibir na Dynamic Island in-app.
			const janelas = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
			for (const cliente of janelas) {
				cliente.postMessage({
					type: 'EAGLES_PUSH_RECEIVED',
					title,
					body,
					href,
					tag,
					kind: dados.kind ?? null
				});
			}
		})()
	);
});

sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const data = (event.notification.data ?? {}) as { href?: string };
	const href =
		typeof data.href === 'string' && data.href.startsWith('/') ? data.href : '/notificacoes';
	const destino = new URL(href, sw.location.origin).href;

	event.waitUntil(
		(async () => {
			const janelas = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
			for (const cliente of janelas) {
				if (new URL(cliente.url).origin === sw.location.origin && 'focus' in cliente) {
					await cliente.focus();
					cliente.postMessage({ type: 'EAGLES_NAVIGATE', href });
					return;
				}
			}
			await sw.clients.openWindow(destino);
		})()
	);
});
