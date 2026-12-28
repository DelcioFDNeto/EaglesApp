import { expect, test, type Page } from '@playwright/test';
import {
	antesDosOutros,
	cancelarPelaApi,
	criarPelaApi,
	entrarComo,
	MINOR_ID,
	monitorarErros,
	pngDeTeste
} from './helpers';

// Sem o service worker, para o teste segurar e derrubar respostas da API.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

const INICIO = '**/api/inicio';

/**
 * Conexão lenta: o servidor responde a cada pedido na hora em que ele sai, mas a resposta só chega à
 * tela quando o teste manda. `mudar` diz o que mudou no servidor desde a última visita.
 */
async function comSinalFraco(
	page: Page,
	url: string,
	mudar: (dados: any, qual: number) => any = (d) => d
) {
	const pedidos: Array<{ entregar: () => void; derrubar: () => void }> = [];
	await page.route(url, async (rota) => {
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

/** O próximo encontro da equipe toda, já guardado no aparelho de quem abre o Início. */
async function comProximoEncontro(page: Page, titulo: string): Promise<string> {
	const id = await criarPelaApi(page, { title: titulo, startsAt: await antesDosOutros(page) });
	await page.goto('/inicio', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
	return id;
}

const atualizando = (page: Page) => page.getByText(/^Atualizando os dados de hoje, \d+h/);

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
		await page.evaluate(() => {
			(window as any).esqueletos = 0;
			new MutationObserver(() => {
				if (document.querySelector('.esqueleto')) (window as any).esqueletos += 1;
			}).observe(document.body, { childList: true, subtree: true });
			window.scrollTo(0, document.body.scrollHeight);
		});
		const onde = await page.evaluate(() => scrollY);
		expect(onde).toBeGreaterThan(0);
		pedidos[0]!.entregar();
		await expect(page.getByRole('heading', { name: agora })).toBeAttached();
		await expect(atualizando(page)).toHaveCount(0);
		expect(await page.evaluate(() => scrollY)).toBe(onde);
		expect(await page.evaluate(() => (window as any).esqueletos)).toBe(0);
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
});
