import { expect, test } from '@playwright/test';
import { entrarComo, garantirFlagLigada, monitorarErros, verificarSemOverflow } from './helpers';

test.describe('E2E 09 — Financeiro com painel', () => {
	test('lançamentos: lançar pelo botão e ver no mês', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1, name: 'Lançamentos' })).toBeVisible();
		await page.getByRole('button', { name: 'Novo lançamento' }).click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await folha.getByRole('radio', { name: 'Entrada' }).click();
		await folha.getByLabel('Valor').fill('25,00');
		await folha.getByRole('radio', { name: 'Ofertas e doações' }).click();
		await folha.getByRole('radio', { name: 'Dinheiro' }).click();
		await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
		const linha = page.locator('.item-lancamento', { hasText: 'Ofertas e doações' }).first();
		await expect(linha).toContainText('Espécie');
		await expect(linha).toContainText('R$ 25,00');
		await verificarSemOverflow(page, 'lancamentos-360');
		erros.verificar();
	});

	test('aprovações em tela própria', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Aprovação de despesas/i);
		await page.goto('/financeiro/aprovacoes', { waitUntil: 'networkidle' });
		await expect(page.getByText(/Aguardando sua decisão/i)).toBeVisible();
		erros.verificar();
	});

	test('ajustes: saldo inicial e contribuição mensal', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro/ajustes', { waitUntil: 'networkidle' });
		const conta = page.locator('.linha-saldo-inicial', { hasText: 'Conta' }).first();
		const lancar = conta.getByRole('button', { name: 'Lançar saldo inicial' });
		if (await lancar.count()) {
			await conta.getByLabel('Valor').fill('100,00');
			await lancar.click();
		}
		await expect(conta).toContainText('R$ 100,00');
		await page.locator('#ajuste-categoria').selectOption({ label: 'Contribuições' });
		await page.getByRole('button', { name: /^(Ligar|Salvar) contribuição mensal$/ }).click();
		await expect(page.getByText(/Contribuição mensal (ligada|salva)/)).toBeVisible();
		await page.locator('#regra-papel').selectOption({ label: 'Conselheiro' });
		await page.getByLabel('Mínimo').fill('30,00');
		await page.getByRole('button', { name: 'Salvar mínimo' }).click();
		await expect(page.locator('.regra', { hasText: 'Conselheiro' }).first()).toContainText(
			'R$ 30,00'
		);
		await verificarSemOverflow(page, 'ajustes');
		erros.verificar();
	});
});
