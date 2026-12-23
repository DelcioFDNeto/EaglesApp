import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { fotoDoCelular, lerFoto } from '../integration/helpers/foto-do-celular';
import { autorizacao, entrarComo, monitorarErros } from './helpers';

test.describe('E2E 07 — Foto tirada com o celular', () => {
	test('foto em pé com mais de 3 MB é reduzida no envio e aparece em pé', async ({ page }) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		// Como a câmera grava: pixels deitados e uma etiqueta dizendo para girar.
		const foto = await sharp({
			create: {
				width: 4000,
				height: 3000,
				channels: 3,
				background: '#808080',
				noise: { type: 'gaussian', mean: 128, sigma: 12 }
			}
		})
			.withMetadata({ orientation: 6 })
			.jpeg({ quality: 95 })
			.toBuffer();
		expect(foto.length).toBeGreaterThan(3 * 1024 * 1024);

		await entrarComo(page, 'marina@eagles.local');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Editar perfil' }).click();
		await page
			.locator('#fotoArquivo')
			.setInputFiles({ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: foto });

		await expect(page.getByText('Foto atualizada no seu perfil.')).toBeVisible();
		const previa = page.getByAltText('Prévia da foto de perfil');
		await expect
			.poll(() => previa.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]))
			.toEqual([600, 800]);

		erros.verificar();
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
