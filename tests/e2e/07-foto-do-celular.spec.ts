import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { fotoDoCelular, lerFoto } from '../integration/helpers/foto-do-celular';
import { autorizacao, entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

/**
 * Como a câmera grava: pixels deitados e uma etiqueta dizendo para girar. Em pé, a metade de cima é
 * vermelha e a de baixo, azul. O chiado deixa o arquivo grande, como o de uma foto de verdade.
 */
async function retratoDeDuasCores(): Promise<Buffer> {
	const metade = (cor: string, left: number) => ({
		input: { create: { width: 2000, height: 3000, channels: 4 as const, background: cor } },
		left,
		top: 0
	});
	return sharp({
		create: {
			width: 4000,
			height: 3000,
			channels: 3,
			background: '#808080',
			noise: { type: 'gaussian', mean: 128, sigma: 40 }
		}
	})
		.composite([metade('rgb(255 0 0 / 0.6)', 0), metade('rgb(0 0 255 / 0.6)', 2000)])
		.withMetadata({ orientation: 6 })
		.jpeg({ quality: 95 })
		.toBuffer();
}

async function arrastar(page: Page, alvo: Locator, d: { x: number; y: number }): Promise<void> {
	// Espera a folha parar de subir.
	await alvo.hover();
	const caixa = (await alvo.boundingBox())!;
	const de = { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
	await page.mouse.move(de.x, de.y);
	await page.mouse.down();
	await page.mouse.move(de.x + d.x, de.y + d.y, { steps: 8 });
	await page.mouse.up();
}

const corMedia = (imagem: Locator) =>
	imagem.evaluate((i: HTMLImageElement) => {
		const tela = document.createElement('canvas');
		tela.width = tela.height = 1;
		const ctx = tela.getContext('2d')!;
		ctx.drawImage(i, 0, 0, 1, 1);
		const [vermelho, , azul] = ctx.getImageData(0, 0, 1, 1).data;
		return { vermelho: vermelho!, azul: azul! };
	});

test.describe('E2E 07 — Foto tirada com o celular', () => {
	test('a foto de perfil fica como a pessoa enquadrar, em pé e menor que o limite', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		const foto = await retratoDeDuasCores();
		expect(foto.length).toBeGreaterThan(3 * 1024 * 1024);
		const envios: string[] = [];
		page.on('request', (r) => {
			if (r.method() === 'POST' && r.url().endsWith('/api/arquivos')) envios.push(r.url());
		});

		await entrarComo(page, 'marina@eagles.local');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Editar perfil' }).click();
		await expect(page.getByRole('button', { name: 'Ajustar enquadramento' })).toHaveCount(0);
		const altura = page.getByLabel('Altura (cm)');
		await altura.fill('171');

		// Escolher não envia: antes, a pessoa diz o que fica no quadro.
		const arquivo = { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: foto };
		await page.locator('#fotoArquivo').setInputFiles(arquivo);
		const folha = page.getByRole('dialog', { name: 'Sua foto' });
		await expect(folha.getByRole('img', { name: 'Prévia da sua foto' })).toBeVisible();
		await verificarSemOverflow(page, 'enquadrar a foto');
		await folha.getByRole('button', { name: 'Cancelar' }).click();
		await expect(folha).toBeHidden();
		expect(envios).toEqual([]);

		await page.locator('#fotoArquivo').setInputFiles(arquivo);
		await arrastar(page, folha.locator('.quadro'), { x: 0, y: -400 });
		await folha.getByRole('button', { name: 'Usar esta foto' }).click();
		await expect(page.getByText('Foto atualizada no seu perfil.')).toBeVisible();
		await expect(folha).toBeHidden();
		expect(envios).toHaveLength(1);
		// O que ela digitou nos outros campos, antes de trocar a foto, continua lá.
		await expect(altura).toHaveValue('171');

		const previa = page.getByAltText('Prévia da foto de perfil');
		await expect
			.poll(() => previa.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]))
			.toEqual([800, 800]);
		// A foto em pé tem o vermelho em cima. Arrastada até o fim, ficou a parte de baixo.
		const cor = await corMedia(previa);
		expect(cor.azul).toBeGreaterThan(cor.vermelho + 60);

		// A que já está no perfil também se ajusta, pelo teclado, e desistir não muda nada.
		await page.getByRole('button', { name: 'Ajustar enquadramento' }).click();
		await expect(folha.getByText('Aproxime para escolher a parte que aparece.')).toBeVisible();
		const zoom = folha.getByRole('slider', { name: 'Aproximar' });
		await zoom.focus();
		await zoom.press('End');
		await expect(folha.getByText('Arraste a foto para centralizar o rosto.')).toBeVisible();
		await folha.getByRole('slider', { name: 'Mover a foto para os lados' }).press('Home');
		await page.keyboard.press('Escape');
		await expect(folha).toBeHidden();
		expect(envios).toHaveLength(1);

		erros.verificar();
	});

	test('arquivo que não é foto e envio recusado: a folha diz o que houve', async ({ page }) => {
		await entrarComo(page, 'marina@eagles.local');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Editar perfil' }).click();
		const campo = page.locator('#fotoArquivo');
		await campo.setInputFiles({
			name: 'eu.pdf',
			mimeType: 'application/pdf',
			buffer: Buffer.from('%PDF')
		});
		await expect(page.getByRole('alert')).toContainText('Escolha uma imagem');

		const folha = page.getByRole('dialog', { name: 'Sua foto' });
		await campo.setInputFiles({
			name: 'eu.jpg',
			mimeType: 'image/jpeg',
			buffer: Buffer.from('não é uma foto')
		});
		await expect(folha.getByRole('alert')).toContainText('Não conseguimos abrir essa foto');
		await expect(folha.getByRole('button', { name: 'Usar esta foto' })).toHaveCount(0);

		// Outra, sem sair da folha.
		await folha.getByLabel('Escolher outra').setInputFiles({
			name: 'eu.jpg',
			mimeType: 'image/jpeg',
			buffer: await sharp({
				create: { width: 300, height: 400, channels: 3, background: '#808080' }
			})
				.jpeg()
				.toBuffer()
		});
		await expect(folha.getByRole('alert')).toHaveCount(0);
		let responder = () => {};
		const naHora = new Promise<void>((pronto) => (responder = pronto));
		await page.route('**/api/arquivos', async (rota) => {
			await naHora;
			await rota.fulfill({
				status: 400,
				json: { erro: 'Exige o consentimento do responsável.' }
			});
		});
		await folha.getByRole('button', { name: 'Usar esta foto' }).click();
		// Com a foto a caminho, não há mais o que cancelar.
		const cancelar = folha.getByRole('button', { name: 'Cancelar' });
		await expect(cancelar).toBeDisabled();
		responder();
		await expect(folha.getByRole('alert')).toContainText('Exige o consentimento do responsável.');
		await expect(cancelar).toBeEnabled();
		await page.unroute('**/api/arquivos');
		await folha.getByRole('button', { name: 'Usar esta foto' }).click();
		await expect(page.getByText('Foto atualizada no seu perfil.')).toBeVisible();
	});

	test('comprovante com localização: anexado pela tela, fica guardado em pé e sem ela', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		const foto = await fotoDoCelular();
		expect((await lerFoto(foto)).dadosEscondidos).toBe(true);

		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Novo lançamento' }).click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await folha.getByRole('radio', { name: 'Saída' }).click();
		const envio = page.waitForResponse('**/api/arquivos');
		await folha
			.locator('input[type="file"]')
			.setInputFiles({ name: 'IMG_0002.jpg', mimeType: 'image/jpeg', buffer: foto });
		await expect(folha.getByText('Comprovante anexado')).toBeVisible();

		const { arquivo } = await (await envio).json();
		const guardado = await page.request.get(arquivo.url, { headers: await autorizacao(page) });
		// JPEG: quem limpou foi o serviço de mídias, e não a API de reserva.
		expect(await lerFoto(await guardado.body())).toEqual({
			formato: 'jpeg',
			largura: 48,
			altura: 64,
			dadosEscondidos: false
		});

		await folha.getByRole('button', { name: 'Remover' }).click();
		await expect(folha.getByRole('button', { name: 'Anexar comprovante' })).toBeVisible();
		erros.verificar();
	});
});
