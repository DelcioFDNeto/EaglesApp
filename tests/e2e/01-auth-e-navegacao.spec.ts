import { expect, test } from '@playwright/test';
import { SENHA_DEV, entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

test.describe('E2E 01 — Autenticação, RBAC visual e navegação responsiva', () => {
	test('recusa senha incorreta, permite login como líder e renderiza desktop e mobile escuro sem overflow', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });

		// Redireciona deslogado e recusa credencial inválida
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await expect(page).toHaveURL(/\/entrar/);

		await page
			.locator('input[type="email"], input[name="identificador"], input')
			.first()
			.fill('ana@eagles.local');
		await page.locator('input[type="password"]').fill('senha-errada-123');
		await page.locator('button[type="submit"]').click();
		await expect(page.getByRole('alert')).toBeVisible();

		// Login real como líder
		await entrarComo(page, 'ana@eagles.local');
		await expect(page.getByRole('link', { name: /Administração/i })).toBeVisible();
		await expect(page.getByRole('link', { name: /Tarefas/i })).toBeVisible();
		await verificarSemOverflow(page, 'inicio-lider-desktop');

		// No pé do menu lateral, os três nomes aparecem inteiros ("Sair", e não "S…").
		await page.evaluate(() => document.fonts.ready);
		const nomes = page.locator('.acoes-conta .rotulo');
		await expect(nomes).toHaveText(['Aparelhos', 'Senha', 'Sair']);
		const cortados = await nomes.evaluateAll((els) =>
			els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent)
		);
		expect(cortados, 'nomes cortados no menu lateral').toEqual([]);

		// Mobile 390px em modo escuro
		await page.setViewportSize({ width: 390, height: 844 });
		await page.emulateMedia({ colorScheme: 'dark' });
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await verificarSemOverflow(page, 'inicio-lider-mobile-dark');

		// Logout limpo
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.getByRole('button', { name: /Sair/i }).click();
		await expect(page).toHaveURL(/\/entrar/);

		erros.verificar();
	});

	test('quem entra depois de outra pessoa sair cai no Início, e não na tela dela', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/tarefas', { waitUntil: 'networkidle' });

		// O servidor já encerrou a sessão, e a resposta da saída demora a chegar. É nessa hora que um
		// pedido da própria tela (a contagem do sino, ao voltar para a aba) volta recusado.
		await page.route('**/api/auth/logout', async (rota) => {
			const resposta = await rota.fetch();
			const recusado = page.waitForResponse((r) => r.status() === 401);
			await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
			await recusado;
			await page.waitForTimeout(400);
			await rota.fulfill({ response: resposta });
		});
		await page.getByRole('button', { name: 'Sair', exact: true }).click();
		await page.waitForURL(/\/entrar/);

		await page.locator('input[name="identificador"], input').first().fill('joao@eagles.local');
		await page.locator('input[type="password"]').fill(SENHA_DEV);
		await page.locator('button[type="submit"]').click();
		await expect(page).toHaveURL(/\/inicio$/);

		erros.verificar();
	});

	test('membro não vê seções restritas à liderança na navegação', async ({ page }) => {
		const erros = monitorarErros(page, { permitir401Console: true });

		await entrarComo(page, 'joao@eagles.local');
		await expect(page.getByRole('link', { name: /Eventos/i })).toBeVisible();
		await expect(page.getByRole('link', { name: /Administração/i })).toHaveCount(0);
		await expect(page.getByRole('link', { name: /Liderança/i })).toHaveCount(0);
		await verificarSemOverflow(page, 'inicio-membro-desktop');

		erros.verificar();
	});
});
