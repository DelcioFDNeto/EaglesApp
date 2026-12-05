import { expect, test, type Page } from '@playwright/test';
import { entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

/**
 * Polimento das telas internas: a identidade da Arena, sem o cenário.
 * Águias nas telas vazias, "pop" e visto nas confirmações, conquistas,
 * saudação, ingresso e a carta no perfil.
 */

/** Responde só ao GET de um caminho da API (com qualquer query); o resto segue. */
async function responderGet(page: Page, caminho: string, corpo: unknown): Promise<void> {
	await page.route(
		(url) => url.pathname === caminho,
		(route) =>
			route.request().method() === 'GET' ? route.fulfill({ json: corpo }) : route.fallback()
	);
}

test.describe('E2E 08 — Telas internas com a identidade da Arena', () => {
	test('telas vazias mostram a águia', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await responderGet(page, '/api/eventos', { eventos: [] });
		await responderGet(page, '/api/tarefas', { tarefas: [] });

		await page.goto('/eventos', { waitUntil: 'networkidle' });
		const mergulho = page.locator('.vazio-ui img[src$="aguia-mergulho-160.webp"]');
		await expect(mergulho).toBeVisible();
		await expect(mergulho).toHaveAttribute('loading', 'lazy');
		await expect(mergulho).toHaveAttribute('alt', '');
		await verificarSemOverflow(page, 'eventos-vazio-360');

		await page.goto('/tarefas', { waitUntil: 'networkidle' });
		await expect(page.locator('.vazio-ui img[src$="aguia-asas-abertas-240.webp"]')).toBeVisible();

		erros.verificar();
	});
});
