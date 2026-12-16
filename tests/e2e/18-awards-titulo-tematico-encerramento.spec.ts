import { expect, test, type Page } from '@playwright/test';
import { entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

/** Abre o Estúdio 3D no Hall e vai para a aba Encerramento. */
async function abrirAbaEncerramento(page: Page) {
	await page.getByRole('button', { name: 'Estúdio 3D' }).click();
	const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
	await expect(estudio).toBeVisible();
	await estudio.getByRole('button', { name: 'Encerramento', exact: true }).click();
	return estudio;
}

test.describe('E2E 18 — Título temático e encerramento do Eagles Awards', () => {
	test('estúdio: a aba Encerramento guarda os textos da noite e cabe no celular', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama?visao=detalhe', { waitUntil: 'networkidle' });

		const estudio = await abrirAbaEncerramento(page);
		await estudio.getByLabel('Despedida', { exact: true }).fill('Até a próxima temporada');
		await estudio.getByLabel('Mensagem', { exact: true }).fill('Obrigado por esta noite');
		await estudio.getByLabel('Rodapé das telas', { exact: true }).fill('Edição de testes');
		await estudio
			.getByLabel('Rolar os créditos no fim, com cada categoria e quem venceu')
			.uncheck();
		await verificarSemOverflow(page, 'estudio-encerramento-390');

		await page.reload({ waitUntil: 'networkidle' });
		const depois = await abrirAbaEncerramento(page);
		await expect(depois.getByLabel('Despedida', { exact: true })).toHaveValue(
			'Até a próxima temporada'
		);
		await expect(depois.getByLabel('Mensagem', { exact: true })).toHaveValue(
			'Obrigado por esta noite'
		);
		await expect(depois.getByLabel('Rodapé das telas', { exact: true })).toHaveValue(
			'Edição de testes'
		);
		await expect(
			depois.getByLabel('Rolar os créditos no fim, com cada categoria e quem venceu')
		).not.toBeChecked();
		erros.verificar();
	});
});
