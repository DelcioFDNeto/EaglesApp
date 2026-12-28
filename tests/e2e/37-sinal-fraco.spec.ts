import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	antesDosOutros,
	autorizacao,
	cancelarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	idsDe,
	MINOR_ID,
	monitorarErros,
	pngDeTeste,
	responder
} from './helpers';

// Sem o service worker, para o teste segurar e derrubar respostas da API.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

const INICIO = '**/api/inicio';

/** Onde fica o que se edita: a linha de uma lista, pelo texto dela, ou a tela. */
type Onde = (texto: string) => Locator;

/**
 * Conexão lenta: o servidor responde a cada leitura na hora em que ela sai, mas a resposta só chega à
 * tela quando o teste manda. `mudar` diz o que mudou no servidor desde a última visita.
 */
async function comSinalFraco(
	page: Page,
	url: string,
	mudar: (dados: any, qual: number) => any = (d) => d
) {
	const pedidos: Array<{ entregar: () => void; derrubar: () => void }> = [];
	await page.route(url, async (rota) => {
		if (rota.request().method() !== 'GET') return rota.fallback();
		const pedido = { entregar: () => {}, derrubar: () => {} };
		const chegou = new Promise<boolean>((fim) => {
			pedido.entregar = () => fim(true);
			pedido.derrubar = () => fim(false);
		});
		const qual = pedidos.push(pedido);
		const resposta = await rota.fetch();
		const dados = mudar(await resposta.json(), qual);
		if (await chegou) await rota.fulfill({ response: resposta, json: dados });
		else await rota.abort();
	});
	return pedidos;
}

/** A resposta que estava no caminho chega, e a tela já a recebeu. */
async function receber(page: Page, url: string, pedido: { entregar: () => void }) {
	const resposta = page.waitForResponse(url);
	pedido.entregar();
	await (await resposta).finished();
	await page.waitForTimeout(200);
}

/** O próximo encontro da equipe toda, já guardado no aparelho de quem abre o Início. */
async function comProximoEncontro(page: Page, titulo: string): Promise<string> {
	const id = await criarPelaApi(page, { title: titulo, startsAt: await antesDosOutros(page) });
	await page.goto('/inicio', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
	return id;
}

/** O aparelho de quem acabou de instalar: nenhuma cópia guardada. */
async function semCopia(page: Page) {
	await page.goto('/convite/nenhum');
	await page.evaluate(
		() =>
			new Promise((pronto) => {
				const apagar = indexedDB.deleteDatabase('eagles-cache');
				apagar.onsuccess = apagar.onblocked = pronto;
			})
	);
}

const atualizando = (page: Page) => page.getByText(/^Atualizando os dados de hoje, \d+h/);

/** A pessoa foi a outro app e voltou tantos segundos depois. */
async function sairEVoltar(page: Page, segundos: number) {
	await page.evaluate((s) => {
		const trocar = (estado: DocumentVisibilityState) => {
			Object.defineProperty(document, 'visibilityState', {
				configurable: true,
				get: () => estado
			});
			document.dispatchEvent(new Event('visibilitychange'));
		};
		const agora = Date.now;
		trocar('hidden');
		Date.now = () => agora() + s * 1000;
		trocar('visible');
		Date.now = agora;
	}, segundos);
	// O app espera o aparelho religar a rede antes de pedir.
	await page.waitForTimeout(800);
}

/** Conta os esqueletos que aparecem daqui em diante. */
const contarEsqueletos = (page: Page) =>
	page.evaluate(() => {
		(window as any).esqueletos = 0;
		new MutationObserver(() => {
			if (document.querySelector('.esqueleto')) (window as any).esqueletos += 1;
		}).observe(document.body, { childList: true, subtree: true });
	});
const esqueletos = (page: Page) => page.evaluate(() => (window as any).esqueletos);

test.describe('E2E 37 — Sinal fraco', () => {
	test('com o servidor lento, o Início abre com a última cópia e troca só o que mudou', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const [antes, agora] = ['Encontro da cópia (E2E)', 'Encontro com outro nome (E2E)'];
		const id = await comProximoEncontro(page, antes);

		const pedidos = await comSinalFraco(page, INICIO, (dados) => {
			dados.proximoEvento.title = agora;
			return dados;
		});
		await page.reload();
		await expect(page.getByRole('heading', { name: antes })).toBeVisible();
		await expect(atualizando(page)).toBeVisible();
		// A moldura e o Início pedem a mesma coisa: vai um pedido só.
		expect(pedidos).toHaveLength(1);

		// A pessoa já está mais embaixo quando a resposta chega.
		await contarEsqueletos(page);
		await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
		const onde = await page.evaluate(() => scrollY);
		expect(onde).toBeGreaterThan(0);
		pedidos[0]!.entregar();
		await expect(page.getByRole('heading', { name: agora })).toBeAttached();
		await expect(atualizando(page)).toHaveCount(0);
		expect(await page.evaluate(() => scrollY)).toBe(onde);
		expect(await esqueletos(page)).toBe(0);
		expect(pedidos).toHaveLength(1);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await cancelarPelaApi(page, id);
		erros.verificar();
	});

	test('a resposta dada por cima da cópia não se desfaz quando a do servidor, de antes, chega', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const id = await comProximoEncontro(page, 'Resposta com sinal fraco (E2E)');
		const pedidos = await comSinalFraco(page, INICIO);
		await page.reload();
		await page.getByRole('button', { name: 'Vou', exact: true }).click();
		const resposta = page.getByRole('region', { name: 'Resposta com sinal fraco (E2E)' });
		await expect(resposta.getByText('Você vai', { exact: true })).toBeVisible();

		// A primeira resposta saiu do servidor antes do toque: ainda diz que a pessoa não respondeu.
		await expect.poll(() => pedidos.length).toBe(2);
		pedidos[0]!.entregar();
		await page.waitForTimeout(400);
		await expect(resposta.getByText('Você vai', { exact: true })).toBeVisible();
		await expect(atualizando(page)).toBeVisible();

		pedidos[1]!.entregar();
		await expect(atualizando(page)).toHaveCount(0);
		await expect(resposta.getByText('Você vai', { exact: true })).toBeVisible();

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await cancelarPelaApi(page, id);
	});

	test('se a resposta não vem, a cópia fica, diz que não atualizou e deixa tentar de novo', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const titulo = 'Encontro sem resposta (E2E)';
		const id = await comProximoEncontro(page, titulo);
		const pedidos = await comSinalFraco(page, INICIO);
		await page.reload();
		await expect(atualizando(page)).toBeVisible();

		pedidos[0]!.derrubar();
		const aviso = page.getByText(/Não foi possível atualizar\. Estes dados são de hoje, \d+h/);
		await expect(aviso).toBeVisible();
		await expect(atualizando(page)).toHaveCount(0);
		await expect(page.getByRole('heading', { name: titulo })).toBeVisible();

		await page.getByRole('button', { name: 'Tentar de novo' }).click();
		await expect.poll(() => pedidos.length).toBe(2);
		pedidos[1]!.entregar();
		await expect(aviso).toHaveCount(0);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await cancelarPelaApi(page, id);
	});

	test('as fotos novas da cópia guardam o lugar, e aparecem com o link que chega na resposta', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		// O link de cada foto vale 30 minutos: o da cópia quase sempre já venceu.
		const comFoto = (link: string) => (dados: any) => ({
			...dados,
			momentosNovos: [
				{
					eventoId: MINOR_ID,
					titulo: 'Encontro com fotos (E2E)',
					inicio: new Date().toISOString(),
					fotos: 1,
					videos: 0,
					ultimaEm: new Date().toISOString(),
					itens: [{ id: 'foto', tipo: 'imagem', url: `/api/midias/${link}` }]
				}
			]
		});
		const links: string[] = [];
		const foto = await pngDeTeste();
		await page.route('**/api/midias/*', (rota) => {
			links.push(rota.request().url().split('/').pop()!);
			return rota.fulfill({ contentType: 'image/png', body: foto });
		});
		await page.route(INICIO, async (rota) => {
			const resposta = await rota.fetch();
			await rota.fulfill({ response: resposta, json: comFoto('vencido')(await resposta.json()) });
		});
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await page.unroute(INICIO);
		links.length = 0;

		const pedidos = await comSinalFraco(page, INICIO, comFoto('novo'));
		await page.reload();
		await expect(atualizando(page)).toBeVisible();
		const cartao = page.getByRole('link', { name: /Encontro com fotos \(E2E\)/ });
		const antes = (await cartao.boundingBox())!;
		expect(links).toEqual([]);

		pedidos[0]!.entregar();
		await cartao.scrollIntoViewIfNeeded();
		await expect.poll(() => links).toEqual(['novo']);
		await expect(cartao.locator('img')).toBeVisible();
		expect((await cartao.boundingBox())!.height).toBe(antes.height);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('o encontro da cópia que já acabou não aparece como o próximo', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const [acabou, proximo] = ['Encontro de ontem (E2E)', 'Encontro de amanhã (E2E)'];
		const id = await criarPelaApi(page, {
			title: proximo,
			startsAt: await antesDosOutros(page)
		});

		// Na última visita, o próximo era outro.
		const ha = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
		await page.route(INICIO, async (rota) => {
			const resposta = await rota.fetch();
			const dados = await resposta.json();
			Object.assign(dados.proximoEvento, { title: acabou, startsAt: ha(20), terminaEm: ha(18) });
			await rota.fulfill({ response: resposta, json: dados });
		});
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await page.unroute(INICIO);

		const pedidos = await comSinalFraco(page, INICIO);
		await page.reload();
		await expect(page.getByRole('heading', { level: 1, name: /Ana/ })).toBeVisible();
		await expect(page.getByText('Buscando o próximo encontro')).toBeAttached();
		await expect(page.getByText(acabou)).toHaveCount(0);
		await expect(page.getByText('Nenhum encontro marcado')).toHaveCount(0);

		pedidos[0]!.entregar();
		await expect(page.getByRole('heading', { name: proximo })).toBeVisible();
		await expect(page.getByText('Buscando o próximo encontro')).toHaveCount(0);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await cancelarPelaApi(page, id);
	});

	test('no computador, o sino só toca pelo que chega depois de abrir', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');
		const comNaoLidas = (quantas: number) => (dados: any) => ({
			...dados,
			notificacoesNaoLidas: quantas
		});
		await page.route(INICIO, async (rota) => {
			const resposta = await rota.fetch();
			await rota.fulfill({ response: resposta, json: comNaoLidas(1)(await resposta.json()) });
		});
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await page.unroute(INICIO);

		const pedidos = await comSinalFraco(page, INICIO, comNaoLidas(4));
		await page.addInitScript(() => {
			(window as any).toques = 0;
			document.addEventListener('animationstart', (e) => {
				if ((e.target as Element).matches('.sino svg')) (window as any).toques += 1;
			});
		});
		await page.reload();
		const sino = page.getByRole('complementary', { name: 'Menu' }).getByRole('link', {
			name: /^Notificações/
		});
		await expect(sino).toHaveAccessibleName('Notificações (1 não lida)');
		pedidos[0]!.entregar();
		await expect(sino).toHaveAccessibleName('Notificações (4 não lidas)');
		await page.waitForTimeout(300);
		expect(await page.evaluate(() => (window as any).toques)).toBe(0);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});
});

test.describe('E2E 37 — Ao voltar para o app', () => {
	test('a tela se atualiza no lugar, sem perder a busca nem a rolagem', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/pessoas', { waitUntil: 'networkidle' });
		const busca = page.getByLabel('Buscar por nome');
		await busca.fill('a');

		const novo = 'Aaa Beltrana Moura (E2E)';
		let pedidos = 0;
		await page.route('**/api/pessoas', async (rota) => {
			pedidos += 1;
			const resposta = await rota.fetch();
			const dados = await resposta.json();
			dados.pessoas[0].nome = novo;
			await rota.fulfill({ response: resposta, json: dados });
		});
		await contarEsqueletos(page);

		// Foi só olhar uma mensagem.
		await sairEVoltar(page, 10);
		expect(pedidos).toBe(0);
		// Com o cursor na busca, a lista não troca enquanto a pessoa escreve.
		await sairEVoltar(page, 60);
		expect(pedidos).toBe(0);

		await busca.blur();
		await page.evaluate(() => window.scrollTo(0, 200));
		await sairEVoltar(page, 60);
		await expect(page.getByText(novo)).toBeAttached();
		expect(pedidos).toBe(1);
		await expect(busca).toHaveValue('a');
		expect(await page.evaluate(() => scrollY)).toBe(200);
		expect(await esqueletos(page)).toBe(0);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		erros.verificar();
	});

	test('a tela que não carregou deixa tentar de novo, e carrega sozinha quando a internet volta', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.route('**/api/pessoas', (rota) => rota.abort());
		await page.goto('/pessoas');
		const falha = page
			.getByRole('alert')
			.filter({ hasText: 'Não foi possível carregar as pessoas' });
		await expect(falha).toBeVisible();
		await page.getByRole('button', { name: 'Tentar de novo' }).click();
		await expect(falha).toBeVisible();

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await page.evaluate(() => window.dispatchEvent(new Event('online')));
		await expect(page.getByLabel('Buscar por nome')).toBeVisible();
		await expect(falha).toHaveCount(0);
	});

	test('se o servidor não responde na volta, o que é de agora não vira cópia', async ({ page }) => {
		await entrarComo(page, 'leticia@eagles.local');
		const telas = [
			{ rota: '/perfil', api: '**/api/pessoas/me', dela: /^Editar perfil$/ },
			{ rota: '/conta/sessoes', api: '**/api/sessoes', dela: null }
		];
		for (const { rota, api, dela } of telas) {
			await page.goto(rota, { waitUntil: 'networkidle' });
			let pedidos = 0;
			await page.route(api, (r) => {
				pedidos += 1;
				return r.abort();
			});
			await sairEVoltar(page, 60);
			await expect.poll(() => pedidos).toBe(1);
			await page.waitForTimeout(300);
			await expect(page.getByText(/Estes dados são de/)).toHaveCount(0);
			await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
			if (dela) await expect(page.getByRole('button', { name: dela }).first()).toBeVisible();
			await page.unroute(api);
		}
	});

	test('os aniversariantes também se atualizam, sem a lista sumir', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/aniversariantes', { waitUntil: 'networkidle' });
		const novo = 'Aaa Beltrano Reis (E2E)';
		await page.route('**/api/calendario/aniversariantes*', async (rota) => {
			const resposta = await rota.fetch();
			const dados = await resposta.json();
			const mes = Number(new URL(rota.request().url()).searchParams.get('mes'));
			dados.aniversariantes.push({
				id: `novo-${mes}`,
				nome: novo,
				apelido: null,
				idade: null,
				dia: 28,
				mes,
				fotoUrl: null,
				grupo: null,
				podeAbrirPerfil: false,
				contato: null
			});
			await rota.fulfill({ response: resposta, json: dados });
		});
		await contarEsqueletos(page);
		await sairEVoltar(page, 60);
		await expect(page.getByText(novo).first()).toBeAttached();
		expect(await esqueletos(page)).toBe(0);
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('a ação que falha diz por quê, sem esconder a tela', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.route('**/api/cadastro/link', (rota) =>
			rota.fulfill({
				json: {
					link: { token: 'link-de-teste', criadoEm: new Date().toISOString(), expiraEm: null },
					podeGerenciarLink: true,
					pendentes: 0,
					pedidos: 0
				}
			})
		);
		await page.addInitScript(() =>
			Object.defineProperty(navigator, 'clipboard', {
				value: { writeText: () => Promise.reject(new Error('negado')) }
			})
		);
		await page.goto('/pessoas/cadastros');
		await page.getByRole('button', { name: 'Copiar link' }).click();
		await expect(page.getByText(/^Não deu para copiar\./)).toBeVisible();
		await expect(page.getByText(/\/cadastro\/link-de-teste$/)).toBeVisible();
	});
});

test.describe('E2E 37 — O que ainda vai chegar', () => {
	test('a ficha da pessoa aparece inteira, com a frequência e os emblemas', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const [id] = await idsDe(page, ['João Vitor Cavalcanti']);
		const pedidos = await comSinalFraco(page, '**/api/frequencia/pessoa/*');
		const ficha = page.waitForResponse(`**/api/pessoas/${id}`);
		await page.goto(`/pessoas/${id}`);
		await ficha;
		await page.waitForTimeout(400);
		const nome = page.getByRole('heading', { level: 1, name: 'João Vitor Cavalcanti' });
		await expect(nome).toHaveCount(0);

		// As partes saíram junto com a ficha, sem esperar por ela.
		expect(pedidos).toHaveLength(1);
		pedidos[0]!.entregar();
		await expect(nome).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Frequência' })).toBeVisible();

		// Sem uma das partes, a ficha abre sem ela.
		await page.reload();
		await expect.poll(() => pedidos.length).toBe(2);
		pedidos[1]!.derrubar();
		await expect(nome).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Frequência' })).toHaveCount(0);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('o Menu aberto direto espera saber quem é a pessoa', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		await semCopia(page);
		const pedidos = await comSinalFraco(page, INICIO);
		await page.goto('/menu');
		await expect.poll(() => pedidos.length).toBe(1);
		await expect(page.getByRole('heading', { level: 1, name: 'Menu' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Sair da conta' })).toHaveCount(0);

		pedidos[0]!.entregar();
		await expect(page.getByRole('link', { name: 'Financeiro' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Sair da conta' })).toBeVisible();

		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('em Pessoas, o atalho do cadastro pelo link entra junto com a lista', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const pedidos = await comSinalFraco(page, '**/api/cadastro/link');
		const lista = page.waitForResponse('**/api/pessoas');
		await page.goto('/pessoas');
		await lista;
		await expect.poll(() => pedidos.length).toBe(1);
		const alguem = page.getByRole('link', { name: 'João Vitor Cavalcanti' });
		await expect(alguem).toHaveCount(0);

		pedidos[0]!.entregar();
		await expect(alguem).toBeVisible();
		await expect(page.getByRole('link', { name: 'Cadastro pelo link' })).toBeVisible();

		// Sem o atalho, a lista abre sem ele.
		await page.reload();
		await expect.poll(() => pedidos.length).toBe(2);
		pedidos[1]!.derrubar();
		await expect(alguem).toBeVisible();
		await expect(page.getByRole('link', { name: 'Cadastro pelo link' })).toHaveCount(0);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('no computador, o Início já carrega na largura que vai ter', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');
		await semCopia(page);
		const pedidos = await comSinalFraco(page, INICIO);
		await page.goto('/inicio');
		await expect.poll(() => pedidos.length).toBe(1);
		await expect(page.getByText('Carregando início')).toBeAttached();
		const tela = page.getByRole('main');
		const antes = (await tela.boundingBox())!;

		pedidos[0]!.entregar();
		await expect(page.getByRole('heading', { level: 1 })).toContainText('Ana');
		const depois = (await tela.boundingBox())!;
		expect([depois.x, depois.width]).toEqual([antes.x, antes.width]);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('no computador, o menu lateral não sai do lugar quando a saudação chega', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');
		const id = await comProximoEncontro(page, 'Encontro da saudação (E2E)');
		await semCopia(page);
		const pedidos = await comSinalFraco(page, INICIO);
		await page.goto('/tarefas');
		await expect.poll(() => pedidos.length).toBe(1);
		const menu = page.getByRole('navigation', { name: 'Menu principal' });
		const antes = await menu.boundingBox();

		pedidos[0]!.entregar();
		const saudacao = page.getByRole('region', { name: 'Saudação' });
		await expect(saudacao).toContainText('Ana');
		await expect(saudacao).toContainText('Encontro da saudação (E2E)');
		expect((await menu.boundingBox())!.y).toBe(antes!.y);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await cancelarPelaApi(page, id);
	});
});

test.describe('E2E 37 — A página do encontro', () => {
	const criarEncontro = (page: Page) =>
		criarPelaApi(page, {
			title: 'Encontro em partes (E2E)',
			startsAt: daquiADias(12, 19, 0).toISOString()
		});

	test('pede tudo de uma vez, e cada parte entra quando chega', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarEncontro(page);
		const encontro = await comSinalFraco(page, `**/api/eventos/${id}`);
		const anexos = await comSinalFraco(page, `**/api/eventos/${id}/anexos`);
		await page.goto(`/eventos/${id}?aba=encontro`);
		await expect.poll(() => [encontro.length, anexos.length]).toEqual([1, 1]);

		encontro[0]!.entregar();
		await expect(page.getByRole('heading', { name: 'Encontro em partes (E2E)' })).toBeVisible();
		await expect(page.getByText(/Nenhum anexo/)).toHaveCount(0);
		anexos[0]!.entregar();
		await expect(page.getByText(/Nenhum anexo/)).toBeVisible();

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await cancelarPelaApi(page, id);
	});

	test('a parte que não veio não diz que não há nada, e deixa tentar de novo', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarEncontro(page);
		// Um tipo sem categorias, que mostra a escala inteira.
		await page.route(`**/api/eventos/${id}`, async (rota) => {
			const resposta = await rota.fetch();
			await rota.fulfill({
				response: resposta,
				json: { ...(await resposta.json()), categorias: null }
			});
		});
		const partes: Array<[aba: string, api: RegExp, oQue: string, vazia: RegExp]> = [
			['encontro', /\/api\/eventos\/[^/]+\/anexos$/, 'os anexos', /Nenhum anexo/],
			['escala', /\/api\/escalas\?eventoId=/, 'a escala', /Nenhuma responsabilidade/],
			['chamada', /\/api\/eventos\/[^/]+\/presenca$/, 'a chamada', /Nenhuma presença/]
		];
		for (const [aba, api, oQue, vazia] of partes) {
			await page.route(api, (rota) => rota.abort());
			await page.goto(`/eventos/${id}?aba=${aba}`);
			const falha = page
				.getByRole('alert')
				.filter({ hasText: `Não foi possível carregar ${oQue}` });
			await expect(falha).toBeVisible();
			await expect(page.getByText(vazia)).toHaveCount(0);

			await page.unroute(api);
			await page.getByRole('button', { name: 'Tentar de novo' }).click();
			await expect(page.getByText(vazia)).toBeVisible();
			await expect(falha).toHaveCount(0);
		}

		// No PG, que tem categorias, a escala só aparece quando há algo fora delas.
		await page.unroute(`**/api/eventos/${id}`);
		await page.route(/\/api\/escalas\?eventoId=/, (rota) => rota.abort());
		await page.goto(`/eventos/${id}?aba=escala`);
		const falha = page
			.getByRole('alert')
			.filter({ hasText: 'Não foi possível carregar as outras responsabilidades' });
		await expect(falha).toBeVisible();
		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await page.getByRole('button', { name: 'Tentar de novo' }).click();
		await expect(falha).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Outras responsabilidades' })).toHaveCount(0);
		await cancelarPelaApi(page, id);
	});

	test('o encontro que não existe mostra onde estão os outros', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/eventos/018f0000-0000-7000-8000-00000000dead');
		await expect(page.getByRole('heading', { name: 'Evento não encontrado' })).toBeVisible();
		await page.getByRole('main').getByRole('link', { name: 'lista de eventos' }).click();
		await expect(page).toHaveURL(/\/eventos$/);
	});
});

test.describe('E2E 37 — O que não veio', () => {
	/** O servidor falha sem dizer por quê. */
	const falhar = (page: Page, api: string | RegExp) =>
		page.route(api, (rota) => rota.fulfill({ status: 500, json: {} }));

	test('Emblemas, Draft e Hall deixam tentar de novo, sem dizer que não há nada', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const telas: Array<[rota: string, api: string, oQue: string]> = [
			['/emblemas', '**/api/emblemas', 'os emblemas'],
			// Só os Drafts guardados: o elenco veio.
			['/draft', '**/api/draft/sessoes', 'o Draft'],
			['/hall-da-fama', '**/api/hall/trofeus', 'os troféus'],
			['/hall-da-fama?aba=premios', '**/api/hall/resultados', 'as premiações'],
			['/hall-da-fama?aba=lideres', '**/api/hall/lideres', 'o mural'],
			['/hall-da-fama/trofeus/novo', '**/api/hall/trofeus', 'o formulário'],
			['/hall-da-fama/premiacoes', '**/api/hall/premiacoes', 'as premiações'],
			['/hall-da-fama/premiacoes/audios', '**/api/hall/audios', 'os áudios']
		];
		const main = page.getByRole('main');
		for (const [rota, api, oQue] of telas) {
			await falhar(page, api);
			await page.goto(rota);
			const falha = main
				.getByRole('alert')
				.filter({ hasText: `Não foi possível carregar ${oQue}` });
			await expect(falha, rota).toBeVisible();
			await expect(main.getByText(/^(Nenhum|Monte o primeiro|A estante ainda)/), rota).toHaveCount(
				0
			);

			await page.unroute(api);
			await main.getByRole('button', { name: 'Tentar de novo' }).click();
			await expect(falha, rota).toHaveCount(0);
			await expect(main.getByRole('alert'), rota).toHaveCount(0);
		}
	});

	test('sem os áudios da equipe, a premiação não diz que o som escolhido sumiu', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.route('**/api/hall/premiacoes/2019', (rota) =>
			rota.fulfill({
				json: {
					ano: 2019,
					situacao: 'rascunho',
					publicadaEm: null,
					revisao: 1,
					visual: null,
					categorias: []
				}
			})
		);
		await falhar(page, '**/api/hall/audios');
		await page.goto('/hall-da-fama/premiacoes/2019');
		const falha = page
			.getByRole('alert')
			.filter({ hasText: 'Não foi possível carregar a premiação' });
		await expect(falha).toBeVisible();

		await page.unroute('**/api/hall/audios');
		await page.getByRole('button', { name: 'Tentar de novo' }).click();
		await expect(page.getByRole('button', { name: 'Adicionar categoria' }).first()).toBeVisible();
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('o áudio que já foi guardado não volta para o formulário quando a lista não vem', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		let guardados = 0;
		await page.route('**/api/arquivos', (rota) =>
			rota.fulfill({ json: { arquivo: { id: crypto.randomUUID(), url: '/api/arquivos/teste' } } })
		);
		await page.route('**/api/hall/audios', (rota) => {
			if (rota.request().method() === 'POST') {
				guardados += 1;
				return rota.fulfill({ status: 201, json: { audio: {} } });
			}
			return guardados ? rota.abort() : rota.continue();
		});
		await page.goto('/hall-da-fama/premiacoes/audios');
		await page.getByRole('button', { name: 'Adicionar áudio' }).click();
		const folha = page.getByRole('dialog', { name: 'Adicionar áudio' });
		await folha.locator('input[type="file"]').setInputFiles({
			name: 'aplausos.mp3',
			mimeType: 'audio/mpeg',
			buffer: Buffer.from('ID3 teste')
		});
		await folha.getByRole('button', { name: 'Enviar áudio' }).click();
		await expect(folha).toHaveCount(0);
		await expect(page.getByRole('main').getByRole('alert')).toContainText('Sem conexão');
		expect(guardados).toBe(1);
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});
});

// A pessoa gravou, e a tela ainda espera os dados novos: com sinal fraco, isso leva segundos.
test.describe('E2E 37 — Depois de gravar', () => {
	/** Cria pela API o que só este teste edita. */
	async function criar(page: Page, api: string, data: Record<string, unknown>) {
		const res = await page.request.post(api, { headers: await autorizacao(page), data });
		expect(res.ok(), await res.text()).toBe(true);
		return res.json();
	}

	test('no perfil, o que foi salvo aparece na hora, e a resposta atrasada não apaga o que se digita', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		const api = '**/api/pessoas/me';
		const pedidos = await comSinalFraco(page, api);
		const editar = page.getByRole('button', { name: 'Editar perfil' });
		const irmaos = page.getByLabel('Irmãos na comunidade');

		await editar.click();
		const antes = await irmaos.inputValue();
		await irmaos.fill('Fulano de Tal (E2E)');
		await page.getByRole('button', { name: 'Salvar alterações' }).click();
		await expect(page.getByRole('definition').getByText('Fulano de Tal (E2E)')).toBeVisible();
		expect(pedidos).toHaveLength(1);

		await editar.click();
		await expect(irmaos).toHaveValue('Fulano de Tal (E2E)');
		await irmaos.fill('Beltrano Reis (E2E)');
		await receber(page, api, pedidos[0]!);
		await expect(irmaos).toHaveValue('Beltrano Reis (E2E)');

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await page.request.put('/api/pessoas/me', {
			headers: await autorizacao(page),
			data: { irmaos: antes || null }
		});
	});

	test('no perfil, cancelar descarta o que foi digitado, e o aviso do erro sai junto', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Editar perfil' }).click();
		const altura = page.locator('#altura');
		const antes = await altura.inputValue();
		await altura.fill('1,78');
		await page.getByRole('button', { name: 'Salvar alterações' }).click();
		const aviso = page.getByText(/^Informe a altura/);
		await expect(aviso).toBeVisible();

		await page.getByRole('button', { name: 'Cancelar' }).click();
		await expect(aviso).toHaveCount(0);
		await page.getByRole('button', { name: 'Editar perfil' }).click();
		await expect(altura).toHaveValue(antes);
		await expect(altura).not.toHaveAttribute('aria-invalid');
	});

	test('a edição aberta de novo parte do que acabou de ser salvo', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const [pessoa] = await idsDe(page, ['João Vitor Cavalcanti']);
		const { tipo } = await criar(page, '/api/eventos/tipos', {
			name: 'Tipo do sinal (E2E)',
			slug: 'tipo-do-sinal-e2e'
		});
		const { estagio } = await criar(page, '/api/jornada/estagios', {
			label: 'Estágio do sinal (E2E)',
			color: '#1D4ED8',
			baseRole: 'visitante'
		});
		const { grupo } = await criar(page, '/api/grupos', {
			name: 'Subgrupo do sinal (E2E)',
			slug: 'subgrupo-do-sinal-e2e'
		});

		const linha = (texto: string) => page.getByRole('listitem').filter({ hasText: texto });
		const main = page.getByRole('main');
		const dados = page.getByRole('region', { name: 'Dados', exact: true });
		const telas: Array<[rota: string, api: string, campo: string, antes: string, onde: Onde]> = [
			[`/pessoas/${pessoa}`, `/api/pessoas/${pessoa}`, '#irmaos', '', () => dados],
			['/eventos/tipos', '/api/eventos/tipos', `#nome-${tipo.id}`, tipo.name, linha],
			[
				'/admin?aba=jornada',
				'/api/jornada/estagios',
				`#ed-label-${estagio.id}`,
				estagio.label,
				linha
			],
			[`/grupos/${grupo.id}`, `/api/grupos/${grupo.id}`, '#nome-pg', grupo.name, () => main]
		];
		for (const [rota, api, campo, antes, onde] of telas) {
			await page.goto(rota, { waitUntil: 'networkidle' });
			const pedidos = await comSinalFraco(page, `**${api}`);
			const novo = `${antes || 'Ciclano Souza'}, de novo`;
			await onde(antes)
				.getByRole('button', { name: /^Editar/ })
				.click();
			await page.locator(campo).fill(novo);
			await page.getByRole('button', { name: 'Salvar', exact: true }).click();
			await expect(main.getByText(novo, { exact: true }), rota).toBeVisible();

			await onde(novo)
				.getByRole('button', { name: /^Editar/ })
				.click();
			await expect(page.locator(campo), rota).toHaveValue(novo);
			expect(pedidos, rota).toHaveLength(1);
			await page.unrouteAll({ behavior: 'ignoreErrors' });
		}
	});

	test('as permissões do papel, abertas de novo, são as que acabaram de ser salvas', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const { papel } = await criar(page, '/api/admin/papeis', {
			key: 'sinal-e2e',
			name: 'Papel do sinal (E2E)',
			permissions: ['event.view']
		});
		await page.goto('/admin?aba=rbac', { waitUntil: 'networkidle' });
		const pedidos = await comSinalFraco(page, '**/api/admin/papeis');
		const linha = page.getByRole('listitem').filter({ hasText: papel.name });
		const verPessoas = linha.getByRole('checkbox', { name: /^person\.view / });

		await linha.getByRole('button', { name: 'Permissões' }).click();
		await verPessoas.check();
		await linha.getByRole('button', { name: 'Salvar permissões' }).click();
		await expect(linha.getByText('2 permissões')).toBeVisible();
		await linha.getByRole('button', { name: 'Permissões' }).click();
		await expect(verPessoas).toBeChecked();
		expect(pedidos).toHaveLength(1);

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await page.request.delete(`/api/admin/papeis/${papel.id}`, {
			headers: await autorizacao(page)
		});
	});

	test('a presença respondida aparece na hora, e a resposta atrasada não desfaz a nova escolha', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Resposta no caminho (E2E)',
			startsAt: daquiADias(4, 19, 0).toISOString()
		});
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		const api = `**/api/eventos/${id}`;
		const pedidos = await comSinalFraco(page, api);
		await responder(page, 'Confirmado');
		await expect(page.getByText('Sua resposta')).toBeVisible();

		await page.getByRole('button', { name: 'Alterar resposta' }).click();
		const naoVou = page.getByRole('radio', { name: 'Não vou', exact: true });
		await page.locator('label.opcao-label', { hasText: 'Não vou' }).click();
		await page.locator('#notas').fill('Estou viajando');
		await receber(page, api, pedidos[0]!);
		await expect(naoVou).toBeChecked();
		await expect(page.locator('#notas')).toHaveValue('Estou viajando');

		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await cancelarPelaApi(page, id);
	});

	test('criar um campo não desmarca o que ainda não foi salvo no cadastro', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const api = '**/api/cadastro/configuracao';
		await page.route(api, async (rota) => {
			const resposta = await rota.fetch();
			await rota.fulfill({
				response: resposta,
				json: { ...(await resposta.json()), ativo: true, obrigatoriosPadrao: [] }
			});
		});
		await page.route('**/api/cadastro/campos', (rota) =>
			rota.fulfill({ status: 201, json: { campo: { rotulo: 'Instagram' } } })
		);
		await page.goto('/admin?aba=cadastro', { waitUntil: 'networkidle' });
		const whatsapp = page.getByRole('checkbox', { name: 'WhatsApp' });
		await whatsapp.check();
		await page.getByRole('textbox', { name: 'Nome do campo' }).fill('Instagram');
		const releitura = page.waitForResponse(api);
		await page.getByRole('button', { name: 'Criar campo' }).click();
		await (await releitura).finished();
		await expect(page.getByRole('button', { name: 'Criar campo' })).toBeEnabled();
		await expect(whatsapp).toBeChecked();
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('o teste do WhatsApp não apaga a configuração digitada', async ({ page }) => {
		await entrarComo(page, 'dev@eagles.local');
		await page.route('**/api/admin/integracoes/whatsapp/testar', (rota) =>
			rota.fulfill({ json: { ok: true, mensagem: 'Mensagem de teste enviada.' } })
		);
		await page.goto('/admin?aba=integracoes', { waitUntil: 'networkidle' });
		await page.locator('#wpp-provedor').selectOption('evolution');
		await page.locator('#wpp-instancia').fill('equipe');
		await page.locator('#wpp-destino-teste').fill('91900000000');
		const releitura = page.waitForResponse('**/api/admin/integracoes');
		await page.getByRole('button', { name: 'Enviar teste' }).click();
		await (await releitura).finished();
		await expect(page.getByRole('button', { name: 'Enviar teste' })).toBeEnabled();
		await expect(page.locator('#wpp-instancia')).toHaveValue('equipe');
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('outra ação na conta da pessoa não apaga o contato que se digita', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const [pessoa] = await idsDe(page, ['João Vitor Cavalcanti']);
		const api = `**/api/admin/contas/${pessoa}`;
		await page.route(api, (rota) =>
			rota.request().method() === 'POST'
				? rota.fulfill({
						json: { link: 'https://eagles.example/senha', expiraEm: '2099-01-01', whatsapp: '#' }
					})
				: rota.fallback()
		);
		await page.goto(`/admin?aba=contas&pessoa=${pessoa}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Trocar contato de login' }).click();
		const email = page.locator(`#email-${pessoa}`);
		await expect(email).toHaveValue('joao@eagles.local');
		await email.fill('fulano@eagles.example');
		const releitura = page.waitForResponse(
			(r) => r.request().method() === 'GET' && r.url().endsWith(pessoa!)
		);
		await page.getByRole('button', { name: /link/i }).first().click();
		await (await releitura).finished();
		await expect(page.getByText('https://eagles.example/senha')).toBeVisible();
		await expect(email).toHaveValue('fulano@eagles.example');
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('as preferências abertas enquanto o aviso novo chega não voltam atrás', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.route('**/api/comunicacao/anuncios', (rota) =>
			rota.request().method() === 'POST' ? rota.fulfill({ status: 201, json: {} }) : rota.fallback()
		);
		await page.goto('/comunicacao', { waitUntil: 'networkidle' });
		const api = '**/api/comunicacao/preferencias';
		const pedidos = await comSinalFraco(page, api);
		await page.getByRole('button', { name: 'Novo aviso' }).click();
		await page.locator('#titulo-aviso').fill('Aviso no caminho (E2E)');
		await page.locator('#corpo-aviso').fill('Só para recarregar a tela.');
		await page.getByRole('button', { name: /^(Publicar aviso|Salvar rascunho)$/ }).click();
		await expect(page.getByRole('button', { name: 'Novo aviso' })).toBeVisible();

		await page.getByRole('tab', { name: 'Preferências' }).click();
		const lembretes = page.getByRole('switch', { name: /ainda não confirmei presença/ });
		const antes = await lembretes.getAttribute('aria-checked');
		await lembretes.click();
		await receber(page, api, pedidos[0]!);
		await expect(lembretes).not.toHaveAttribute('aria-checked', antes!);
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});

	test('a edição do Outside que foi salva não é dada como perdida se a lista nova não vem', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/pessoas/cadastros', { waitUntil: 'networkidle' });
		await page.route('**/api/cadastro/outside', (rota) =>
			rota.request().method() === 'GET' ? rota.abort() : rota.fallback()
		);
		const linha = (nome: string) => page.getByRole('listitem').filter({ hasText: nome });
		await page.locator('#outside-nome').fill('Sinal fraco (E2E)');
		await page.getByRole('button', { name: 'Adicionar edição' }).click();
		await expect(linha('Sinal fraco (E2E)')).toBeVisible();

		await linha('Sinal fraco (E2E)').getByRole('button', { name: 'Editar' }).click();
		await page
			.getByRole('textbox', { name: 'Nome ou tema da edição' })
			.first()
			.fill('Sinal bom (E2E)');
		await page.getByRole('button', { name: 'Salvar', exact: true }).click();
		await expect(linha('Sinal bom (E2E)')).toBeVisible();

		await linha('Sinal bom (E2E)').getByRole('button', { name: 'Remover' }).click();
		await expect(linha('Sinal bom (E2E)')).toHaveCount(0);
		await expect(page.getByText(/Sem conexão/)).toHaveCount(0);
		await page.unrouteAll({ behavior: 'ignoreErrors' });
	});
});
