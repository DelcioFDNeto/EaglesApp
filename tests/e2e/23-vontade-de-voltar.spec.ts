import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
	abrirCelular,
	aceitarConvite,
	autorizacao,
	cancelarPelaApi,
	convidarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	enviarFotoPelaApi,
	escalarPelaApi,
	esperarImagemCarregada,
	larguraCarregada,
	verificarSemOverflow
} from './helpers';

const imagem = (background: string, width = 640, height = 480) =>
	sharp({ create: { width, height, channels: 3, background } })
		.jpeg()
		.toBuffer();

const servicosDe = (page: Page) => page.getByRole('region', { name: 'Onde você serviu' });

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

	test('quem serviu recebe um obrigado, por um dia, e encontra tudo no perfil', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const minutosAtras = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
		const encontro = await criarPelaApi(page, {
			title: 'PG do obrigado E2E',
			startsAt: minutosAtras(200),
			endsAt: minutosAtras(1)
		});
		const [uma, outra] = await escalarPelaApi(page, encontro, 'João Vitor Cavalcanti', 2);

		const { tela, fechar } = await abrirCelular(browser);
		await entrarComo(tela, 'joao@eagles.local');
		const obrigado = tela.getByRole('region', { name: 'Obrigado por servir, João!' });
		await expect(obrigado).toContainText(`${uma} e ${outra}`);
		await expect(obrigado).toContainText('PG do obrigado E2E');
		await verificarSemOverflow(tela, 'Início com o obrigado');

		await obrigado.getByRole('link', { name: 'Ver onde você já serviu' }).click();
		await tela.waitForURL(/\/perfil#onde-voce-serviu$/);
		const servicos = servicosDe(tela);
		await expect(servicos.getByRole('heading')).toBeFocused();
		// A frequência chega depois e empurra a seção: a tela continua nela.
		await expect(tela.getByRole('region', { name: 'Minha frequência' })).toBeAttached();
		await expect(servicos).toBeInViewport({ ratio: 1 });
		const ultimo = servicos.getByRole('link').first();
		await expect(ultimo).toHaveAccessibleName(/PG do obrigado E2E/);
		await expect(ultimo).toHaveAttribute('href', `/eventos/${encontro}`);
		await verificarSemOverflow(tela, 'Perfil com onde a pessoa serviu');

		// Um dia depois de ter visto, o cartão sai do Início e o perfil continua igual.
		await tela.goto('/inicio', { waitUntil: 'networkidle' });
		await expect(obrigado).toBeVisible();
		await tela.evaluate(() => {
			for (const chave of Object.keys(localStorage).filter((k) =>
				k.startsWith('eagles:obrigado:')
			)) {
				const [evento, visto] = localStorage.getItem(chave)!.split('|');
				localStorage.setItem(chave, `${evento}|${Number(visto) - 86_400_000}`);
			}
		});
		await tela.goto('/inicio', { waitUntil: 'networkidle' });
		await expect(tela.getByRole('heading', { name: 'Seu resumo' })).toBeVisible();
		await expect(obrigado).toHaveCount(0);
		await fechar();

		// Quem marcou a escala não serviu.
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await expect(page.getByRole('region', { name: 'Minha frequência' })).toBeVisible();
		await expect(servicosDe(page).getByText('PG do obrigado E2E')).toHaveCount(0);
	});

	test('o que o aparelho guardava vira emblema, e vai junto para o celular novo', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const encontro = await criarPelaApi(page, {
			title: 'PG à espera da resposta E2E',
			startsAt: daquiADias(2, 19, 30).toISOString()
		});
		const { convite } = await convidarPelaApi(page, 'Ciclana Ramos', '(91) 98877-1023');
		const ganhosDe = (tela: Page) =>
			tela.getByRole('list', { name: 'Seus emblemas' }).getByRole('button');

		// Da versão anterior: uma conquista com o dia, e outra de quando o dia não era guardado.
		const antigo = await abrirCelular(browser);
		await antigo.tela.goto(convite, { waitUntil: 'networkidle' });
		await aceitarConvite(antigo.tela);
		// Com o app fechado, como quando chega a versão nova: aberto, ele mostraria antes de recarregar.
		await antigo.tela.goto('/manifest.webmanifest');
		await antigo.tela.evaluate(() => {
			const { personId } = JSON.parse(atob(localStorage.getItem('eagles_token')!.split('.')[1]!));
			const guardar = (chave: string, em: string) =>
				localStorage.setItem(`eagles:conquista:${personId}:${chave}`, em);
			guardar('presenca', '2026-05-09T15:00:00.000Z');
			guardar('chegada', '1');
		});
		await antigo.tela.goto('/inicio', { waitUntil: 'networkidle' });
		await expect(antigo.tela.getByRole('group', { name: 'Emblemas novos' })).toContainText(
			'Você ganhou 2 emblemas'
		);
		// O cartão da chegada ainda mostra um deles por ganhar: há um encontro à espera da resposta.
		await expect(
			antigo.tela.getByRole('button', { name: /Vale o emblema Palavra dada/ })
		).toBeVisible();
		await antigo.fechar();

		const novo = await abrirCelular(browser);
		await novo.tela.goto('/entrar', { waitUntil: 'networkidle' });
		await novo.tela.locator('#identificador').fill('91988771023');
		await novo.tela.locator('#senha').fill('Primeira senha longa');
		await novo.tela.getByRole('button', { name: 'Entrar', exact: true }).click();
		await novo.tela.waitForURL(/\/inicio/);
		await novo.tela.goto('/perfil', { waitUntil: 'networkidle' });
		await expect(ganhosDe(novo.tela)).toHaveText(['Palavra dada', 'Boas-vindas ao ninho']);
		await verificarSemOverflow(novo.tela, 'Perfil com os emblemas');
		const folha = novo.tela.getByRole('dialog');
		await ganhosDe(novo.tela).first().click();
		await expect(folha).toContainText('Ganho em 9 de maio de 2026.');
		await folha.getByRole('button', { name: 'Fechar' }).click();
		await ganhosDe(novo.tela).last().click();
		await expect(folha).toContainText('Completar os primeiros passos');
		await expect(folha).not.toContainText('Ganho em');
		await novo.fechar();
		await cancelarPelaApi(page, encontro);
	});
});
