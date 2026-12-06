import { expect, test } from '@playwright/test';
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
});
