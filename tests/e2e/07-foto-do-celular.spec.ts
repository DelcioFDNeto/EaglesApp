import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { entrarComo, monitorarErros } from './helpers';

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
});
