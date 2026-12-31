/** O service worker inteiro, com a rede e o cache do aparelho de mentira. */
import path from 'node:path';
import { build as montar, type Rollup } from 'vite';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGEM = 'https://eagles.teste';
type Resposta = () => Response | Promise<Response>;

/** O que o servidor tem no ar, por caminho. O resto recebe a página do app, como no Firebase. */
let noAr: Record<string, Resposta>;
let semRede: boolean;
let pedidos: Array<{ caminho: string; cache?: string }>;
let aparelho: Map<string, Map<string, Response>>;

const pagina = (html: string) =>
	new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
const codigo = (texto: string) =>
	new Response(texto, { headers: { 'content-type': 'text/javascript' } });
/** A página do app como o build a escreve: vazia, só com o que baixar. */
const casca = (...arquivos: string[]) =>
	`<!doctype html>${arquivos.map((a) => `<link href="${a}" rel="modulepreload">`).join('')}` +
	`<script>import("${arquivos[0]}").then((kit) => kit.start(app, element));</script>`;

const caches = {
	open: async (nome: string) => {
		if (!aparelho.has(nome)) aparelho.set(nome, new Map());
		return cacheDe(aparelho.get(nome)!);
	},
	keys: async () => [...aparelho.keys()],
	delete: async (nome: string) => aparelho.delete(nome),
	match: async (pedido: string | { url: string }) => {
		for (const itens of aparelho.values()) {
			const achado = await cacheDe(itens).match(pedido);
			if (achado) return achado;
		}
	}
};

const caminhoDe = (pedido: string | { url: string }) =>
	new URL(typeof pedido === 'string' ? pedido : pedido.url, ORIGEM);

function cacheDe(itens: Map<string, Response>) {
	const chave = (pedido: string | { url: string }) => {
		const { pathname, search } = caminhoDe(pedido);
		return pathname + search;
	};
	return {
		match: async (pedido: string | { url: string }) => itens.get(chave(pedido))?.clone(),
		put: async (pedido: string | { url: string }, resposta: Response) =>
			void itens.set(chave(pedido), resposta),
		addAll: async (lista: string[]) => {
			const respostas = await Promise.all(lista.map((item) => rede(item)));
			if (respostas.some((r) => !r.ok)) throw new TypeError('Request failed');
			lista.forEach((item, i) => itens.set(chave(item), respostas[i]!));
		}
	};
}

async function rede(pedido: string | { url: string }, opcoes?: { cache?: string }) {
	const { pathname } = caminhoDe(pedido);
	pedidos.push({ caminho: pathname, cache: opcoes?.cache });
	if (semRede) throw new TypeError('Failed to fetch');
	return (noAr[pathname] ?? noAr['/']!)();
}

/** Montado como no build: o SvelteKit não deixa importar `$service-worker` de fora dele. */
let arquivo: string;
beforeAll(async () => {
	const saida = (await montar({
		configFile: false,
		logLevel: 'silent',
		resolve: { alias: { $lib: path.resolve('src/lib'), $ui: path.resolve('src/lib/ui') } },
		plugins: [
			{
				name: 'versao-de-mentira',
				resolveId: (id) => (id === '$service-worker' ? '\0versao' : undefined),
				load: (id) =>
					id === '\0versao' ? 'export const { build, files, version } = versao;' : undefined
			}
		],
		build: {
			write: false,
			minify: false,
			lib: { entry: 'src/service-worker.ts', formats: ['iife'], name: 'sw' }
		}
	})) as Rollup.RollupOutput[];
	arquivo = saida[0]!.output[0].code;
});

type Evento = { waitUntil(p: Promise<unknown>): void; respondWith?(p: Promise<Response>): void };

/** Liga o service worker de uma versão e devolve como mandar eventos para ele. */
async function ligar(version: string, { build, files }: { build: string[]; files: string[] }) {
	const ouvintes = new Map<string, (evento: Evento) => void>();
	const sw = {
		addEventListener: (tipo: string, ouvinte: (evento: Evento) => void) =>
			ouvintes.set(tipo, ouvinte),
		skipWaiting: vi.fn(async () => {}),
		clients: { claim: vi.fn(async () => {}) }
	};
	new Function('self', 'versao', 'caches', 'fetch', 'location', arquivo)(
		sw,
		{ build, files, version },
		caches,
		rede,
		new URL(ORIGEM)
	);

	const mandar = async (tipo: 'install' | 'activate') => {
		const esperas: Array<Promise<unknown>> = [];
		ouvintes.get(tipo)!({ waitUntil: (p) => void esperas.push(p) });
		await Promise.all(esperas);
	};
	return {
		sw,
		instalar: () => mandar('install'),
		ativar: () => mandar('activate'),
		/** `undefined`: o service worker não se mete, e o navegador faz o pedido como quiser. */
		async pedir(caminho: string, modo: 'navigate' | 'cors' = 'cors') {
			let resposta: Promise<Response> | undefined;
			const request = { method: 'GET', url: ORIGEM + caminho, mode: modo };
			ouvintes.get('fetch')!({
				request,
				waitUntil: () => {},
				respondWith: (p: Promise<Response>) => (resposta = p)
			} as Evento);
			return resposta;
		}
	};
}

const VERSAO_1 = {
	build: ['/_app/immutable/entry/app.um.js', '/_app/immutable/chunks/menu.um.js'],
	files: ['/icone-192.png', '/arte/pena.webp']
};
const VERSAO_2 = {
	build: ['/_app/immutable/entry/app.dois.js', '/_app/immutable/chunks/menu.dois.js'],
	files: VERSAO_1.files
};

function publicar({ build, files }: typeof VERSAO_1, html = casca(...build)) {
	noAr = { '/': () => pagina(html) };
	for (const arquivo of build) noAr[arquivo] = () => codigo(arquivo);
	for (const arquivo of files) {
		noAr[arquivo] = () => new Response(arquivo, { headers: { 'content-type': 'image/png' } });
	}
}

async function instalada(versao: string, arquivos: typeof VERSAO_1) {
	publicar(arquivos);
	const ligado = await ligar(versao, arquivos);
	await ligado.instalar();
	await ligado.ativar();
	pedidos = [];
	return ligado;
}

const guardados = () => [...aparelho.values()].flatMap((itens) => [...itens.keys()]);

beforeEach(() => {
	semRede = false;
	pedidos = [];
	aparelho = new Map();
});

describe('a casca do app', () => {
	it('abre qualquer tela do que está no aparelho, sem esperar a rede', async () => {
		const app = await instalada('1', VERSAO_1);
		const telas = ['/inicio', '/eventos/123?aba=momentos', '/', '/entrar', '/convite/abc'];
		for (const tela of telas) {
			const resposta = await app.pedir(tela, 'navigate');
			expect(await resposta!.text(), tela).toBe(casca(...VERSAO_1.build));
		}
		expect(pedidos).toEqual([]);
	});

	it('é pedida ao servidor na instalação, e não ao cache do navegador', async () => {
		publicar(VERSAO_1);
		const app = await ligar('1', VERSAO_1);
		await app.instalar();
		expect(pedidos.filter((p) => p.caminho === '/')).toEqual([{ caminho: '/', cache: 'reload' }]);
		expect(app.sw.skipWaiting).toHaveBeenCalled();
	});

	it('não entra no lugar de um arquivo nem da API', async () => {
		const app = await instalada('1', VERSAO_1);
		noAr['/api/convite.ics'] = () => new Response('BEGIN:VCALENDAR');
		expect(await (await app.pedir('/icone-192.png', 'navigate'))!.text()).toBe('/icone-192.png');
		expect(await (await app.pedir('/arte/pena.webp', 'navigate'))!.text()).toBe('/arte/pena.webp');
		expect(await (await app.pedir('/api/convite.ics', 'navigate'))!.text()).toBe('BEGIN:VCALENDAR');
	});

	it('se já é de outra versão, a instalação falha e fica para a próxima abertura', async () => {
		publicar(VERSAO_1, casca(...VERSAO_2.build));
		const app = await ligar('1', VERSAO_1);
		await expect(app.instalar()).rejects.toThrow();
		expect(app.sw.skipWaiting).not.toHaveBeenCalled();
		expect(guardados()).toEqual([]);
	});

	it('sem rede no meio da instalação, também', async () => {
		publicar(VERSAO_1);
		const app = await ligar('1', VERSAO_1);
		semRede = true;
		await expect(app.instalar()).rejects.toThrow();
		expect(app.sw.skipWaiting).not.toHaveBeenCalled();
		expect([...aparelho.keys()]).toEqual([]);
	});
});

describe('servidor que já monta a tela (no desenvolvimento)', () => {
	const montada = casca(...VERSAO_1.build).replace('element)', 'element, { node_ids: [0, 7] })');

	async function comTelaMontada() {
		publicar(VERSAO_1, montada);
		const app = await ligar('1', VERSAO_1);
		await app.instalar();
		await app.ativar();
		return app;
	}

	it('a página de um endereço não serve para os outros: a rede vem primeiro', async () => {
		const app = await comTelaMontada();
		noAr['/eventos'] = () => pagina('a agenda');
		expect(await (await app.pedir('/eventos', 'navigate'))!.text()).toBe('a agenda');
		semRede = true;
		expect(await (await app.pedir('/eventos', 'navigate'))!.text()).toBe('a agenda');
		const nuncaVista = (await app.pedir('/tarefas', 'navigate'))!;
		expect(nuncaVista.status).toBe(503);
		expect(await nuncaVista.text()).toContain('Você está sem conexão');
	});

	it('a tela de entrada não fica no aparelho', async () => {
		const app = await comTelaMontada();
		await app.pedir('/entrar', 'navigate');
		await app.pedir('/convite/abc', 'navigate');
		expect(guardados()).not.toContain('/entrar');
		expect(guardados()).not.toContain('/convite/abc');
	});
});

describe('uma versão nova', () => {
	it('com o app aberto, a tela aberta ainda acha o que baixa depois', async () => {
		await instalada('1', VERSAO_1);
		const nova = await instalada('2', VERSAO_2);
		const menu = await nova.pedir('/_app/immutable/chunks/menu.um.js');
		expect(await menu!.text()).toBe('/_app/immutable/chunks/menu.um.js');
		expect(pedidos).toEqual([]);
	});

	it('abre com a casca e os arquivos dela', async () => {
		await instalada('1', VERSAO_1);
		const nova = await instalada('2', VERSAO_2);
		expect(await (await nova.pedir('/inicio', 'navigate'))!.text()).toBe(casca(...VERSAO_2.build));
		expect(pedidos).toEqual([]);
		expect(nova.sw.clients.claim).toHaveBeenCalled();
	});

	it('guarda só a anterior: as mais antigas e os dados delas saem', async () => {
		aparelho.set('eagles-dados-2', new Map());
		await instalada('1', VERSAO_1);
		await instalada('2', VERSAO_2);
		aparelho.set('eagles-dados-2', new Map());
		await instalada('3', VERSAO_1);
		expect([...aparelho.keys()].sort()).toEqual(['eagles-app-2', 'eagles-app-3']);
	});

	it('o que nem o servidor tem mais falha de uma vez, em vez de vir como página', async () => {
		const app = await instalada('9', VERSAO_2);
		const resposta = (await app.pedir('/_app/immutable/chunks/sumiu.js'))!;
		expect(resposta.status).toBe(404);
		expect(guardados()).not.toContain('/_app/immutable/chunks/sumiu.js');
	});
});

describe('o resto', () => {
	it('arte que não vem na instalação: rede primeiro, e a cópia sem conexão', async () => {
		const app = await instalada('1', VERSAO_1);
		expect(await (await app.pedir('/arte/pena.webp'))!.text()).toBe('/arte/pena.webp');
		semRede = true;
		expect(await (await app.pedir('/arte/pena.webp'))!.text()).toBe('/arte/pena.webp');
	});

	it('a gestão do Awards e a IA passam direto', async () => {
		const app = await instalada('1', VERSAO_1);
		expect(await app.pedir('/api/hall/premiacoes')).toBeUndefined();
		expect(await app.pedir('/api/ia/status')).toBeUndefined();
	});
});
