import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import {
	abrirCelular,
	autorizacao,
	criarPelaApi,
	daquiADias,
	entrarComo,
	enviarFotoPelaApi,
	esperarImagemCarregada,
	larguraCarregada,
	verificarSemOverflow
} from './helpers';

const imagem = (background: string, width = 640, height = 480) =>
	sharp({ create: { width, height, channels: 3, background } })
		.jpeg()
		.toBuffer();

// Com o service worker no meio, o `route` não vê o pedido da arte.
test.use({ serviceWorkers: 'block' });

test.describe('E2E 23 — Vontade de voltar', () => {
	test('fotos novas aparecem no Início, abrem direto nelas e saem depois de vistas', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const encontro = await criarPelaApi(page, {
			title: 'PG das fotos novas E2E',
			startsAt: daquiADias(-2, 19, 30).toISOString()
		});
		// A arte fica acima das fotos, mais alta que o espaço que a página guarda para ela.
		const arte = await page.request.post(`/api/eventos/${encontro}/convite/arte`, {
			headers: await autorizacao(page),
			multipart: {
				file: { name: 'arte.jpg', mimeType: 'image/jpeg', buffer: await imagem('#222', 450, 800) }
			}
		});
		expect(arte.ok(), await arte.text()).toBe(true);
		for (const cor of ['#7a1f2b', '#1f4f7a', '#2b7a3d']) {
			await enviarFotoPelaApi(page, encontro, await imagem(cor));
		}

		const { tela, fechar } = await abrirCelular(browser);
		await entrarComo(tela, 'joao@eagles.local');
		const cartao = tela.getByRole('link', { name: /PG das fotos novas E2E/ });
		await expect(cartao).toContainText('3 fotos');
		await expect(cartao.locator('img')).toHaveCount(3);
		await esperarImagemCarregada(cartao.locator('img').last());
		await verificarSemOverflow(tela, 'Início com fotos novas');

		// Abrir o encontro sem chegar às fotos não é vê-las.
		await tela.goto(`/eventos/${encontro}`, { waitUntil: 'networkidle' });
		await tela.goto('/inicio', { waitUntil: 'networkidle' });

		// Tela baixa, para sobrar página abaixo das fotos, num navegador que não segura a posição
		// sozinho, com a arte chegando por último.
		await tela.setViewportSize({ width: 390, height: 480 });
		await tela.addStyleTag({ content: '* { overflow-anchor: none !important }' });
		await tela.route('**/api/arquivos/*', async (rota) => {
			await new Promise((pronto) => setTimeout(pronto, 1_500));
			await rota.continue();
		});
		await cartao.click();
		await tela.waitForURL(/#momentos$/);
		const momentos = tela.getByRole('region', { name: 'Momentos', exact: true });
		await expect(momentos.getByRole('heading', { name: 'Momentos' })).toBeFocused();
		const arteNaTela = tela.getByRole('img', { name: 'Arte do convite' });
		await expect.poll(() => larguraCarregada(arteNaTela)).toBe(450);
		// Logo abaixo da barra do topo, que tem 56 px.
		await expect
			.poll(() => momentos.evaluate((e) => Math.round(e.getBoundingClientRect().top)))
			.toBe(64);

		await tela.getByRole('link', { name: 'Início', exact: true }).first().click();
		await tela.waitForURL(/\/inicio$/);
		await tela.waitForLoadState('networkidle');
		await expect(tela.getByRole('main')).toBeVisible();
		await expect(cartao).toHaveCount(0);

		// Chegou outra: volta.
		await enviarFotoPelaApi(page, encontro, await imagem('#7a5f1f'));
		await tela.goto('/inicio', { waitUntil: 'networkidle' });
		await expect(cartao).toContainText('4 fotos');

		// Quem rola a tela antes de a arte chegar fica onde parou.
		await cartao.click();
		await expect(momentos).toBeInViewport();
		await tela.mouse.wheel(0, -300);
		await expect.poll(() => larguraCarregada(arteNaTela)).toBe(450);
		await expect
			.poll(() => momentos.evaluate((e) => e.getBoundingClientRect().top))
			.toBeGreaterThan(300);
		await fechar();
	});
});
