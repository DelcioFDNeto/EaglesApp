import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

test.describe('E2E 10 — Hall da Fama', () => {
	test('casca: menu, abas e estante vazia', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1, name: 'Hall da Fama' })).toBeVisible();
		await expect(page.getByText('A estante ainda está vazia')).toBeVisible();
		await expect(page.getByRole('link', { name: 'Cadastrar troféu' }).first()).toBeVisible();
		await page.getByRole('tab', { name: 'Eagles Awards' }).click();
		await expect(page.getByText('Nenhuma premiação publicada')).toBeVisible();
		await verificarSemOverflow(page, 'hall-360');
		erros.verificar();
	});

	test('membro: chega pelo menu e não vê o cadastro', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'joao@eagles.local');
		await page.getByRole('link', { name: 'Hall da Fama' }).first().click();
		await expect(page.getByRole('heading', { level: 1, name: 'Hall da Fama' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Cadastrar troféu' })).toHaveCount(0);
		erros.verificar();
	});

	test('estante: o troféu cadastrado aparece na prateleira do ano', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 1;
		const token = await page.evaluate(() => localStorage.getItem('eagles_token'));
		const res = await page.request.post('/api/hall/trofeus', {
			headers: { Authorization: `Bearer ${token}` },
			data: {
				nome: 'Campeões do Outside (E2E)',
				ano,
				eventoId: null,
				eventoNome: 'Outside',
				forma: 'taca',
				emblema: 'barraca',
				metal: 'ouro',
				arte: null,
				texto: 'Tema: Sacrifício.',
				fotos: []
			}
		});
		expect(res.status()).toBe(201);
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await expect(page.locator('.placa', { hasText: String(ano) })).toBeVisible();
		await expect(
			page.getByRole('button', { name: `Campeões do Outside (E2E), ${ano}` })
		).toBeVisible();
		await verificarSemOverflow(page, 'estante-360');
		erros.verificar();
	});

	test('detalhe: abre pela estante e mostra o que foi cadastrado', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /^Campeões do Outside \(E2E\)/ }).click();
		await expect(
			page.getByRole('heading', { level: 2, name: 'Campeões do Outside (E2E)' })
		).toBeVisible();
		await expect(page.getByText('Tema: Sacrifício.')).toBeVisible();
		await expect(page.getByText('1 de 1')).toBeVisible();
		await expect(page.getByRole('link', { name: 'Editar' })).toBeVisible();
		erros.verificar();
	});

	test('detalhe: o membro não vê Editar nem Apagar', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/hall-da-fama?visao=detalhe', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Apagar' })).toHaveCount(0);
		erros.verificar();
	});

	test('cadastro: troféu com evento digitado, arte e foto', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama/trofeus/novo', { waitUntil: 'networkidle' });
		await page.getByLabel('Nome do troféu').fill('Vitória na gincana (E2E)');
		await page.getByRole('radio', { name: 'Digitar' }).click();
		await page.getByLabel('Nome do evento').fill('Gincana da igreja');
		await page.getByRole('radio', { name: 'Escudo' }).click();
		await page.getByRole('radio', { name: 'Igreja' }).click();
		await page.getByRole('radio', { name: 'Prata' }).click();
		const imagem = (w: number, h: number, cor: string) =>
			sharp({ create: { width: w, height: h, channels: 3, background: cor } })
				.jpeg()
				.toBuffer();
		await page.getByLabel('Arte do evento').setInputFiles({
			name: 'arte.jpg',
			mimeType: 'image/jpeg',
			buffer: await imagem(600, 800, '#7a1d2a')
		});
		await expect(page.locator('.quadro-arte img')).toBeVisible();
		await page.getByLabel('Fotos').setInputFiles({
			name: 'foto.jpg',
			mimeType: 'image/jpeg',
			buffer: await imagem(800, 600, '#335577')
		});
		await expect(page.getByRole('button', { name: 'Tirar foto 1' })).toBeVisible();
		await page.getByRole('button', { name: 'Salvar troféu' }).click();
		await expect(
			page.getByRole('heading', { level: 2, name: 'Vitória na gincana (E2E)' })
		).toBeVisible();
		await expect(page.getByText('Gincana da igreja')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Abrir foto 1 de 1' })).toBeVisible();
		await verificarSemOverflow(page, 'trofeu-390');
		erros.verificar();
	});
});
