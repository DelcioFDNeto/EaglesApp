import { expect, type Page } from '@playwright/test';

export const SENHA_DEV = 'eagles-desenvolvimento';
export const MINOR_ID = '018f0000-0000-7000-8000-000000000999';

export type MonitorErros = {
	consoleErrors: string[];
	pageErrors: string[];
	serverErrors: string[];
	verificar: () => void;
};

/**
 * Monitora erros inesperados de console, exceções não tratadas e respostas 5xx.
 */
export function monitorarErros(
	page: Page,
	opcoes: { permitir401Console?: boolean } = {}
): MonitorErros {
	const consoleErrors: string[] = [];
	const pageErrors: string[] = [];
	const serverErrors: string[] = [];

	page.on('console', (msg) => {
		if (msg.type() !== 'error') return;
		const texto = msg.text();
		if (opcoes.permitir401Console && /status of 401/i.test(texto)) return;
		consoleErrors.push(texto);
	});
	page.on('pageerror', (err) => {
		pageErrors.push(String(err));
	});
	page.on('response', (res) => {
		if (res.status() >= 500) {
			serverErrors.push(`${res.status()} ${res.url()}`);
		}
	});

	return {
		consoleErrors,
		pageErrors,
		serverErrors,
		verificar() {
			expect(consoleErrors, 'Não deve haver console.error').toEqual([]);
			expect(pageErrors, 'Não deve haver exceções de página').toEqual([]);
			expect(serverErrors, 'Não deve haver respostas HTTP 5xx').toEqual([]);
		}
	};
}

export async function entrarComo(
	page: Page,
	identificador: string,
	senha: string = SENHA_DEV
): Promise<void> {
	await page.goto('/entrar', { waitUntil: 'networkidle' });
	await page
		.locator('input[type="email"], input[name="identificador"], input')
		.first()
		.fill(identificador);
	await page.locator('input[type="password"]').fill(senha);
	await page.locator('button[type="submit"]').click();
	await page.waitForURL(/\/inicio/, { timeout: 15_000 });
	await page.waitForLoadState('networkidle');
}

export async function verificarSemOverflow(page: Page, contexto: string): Promise<void> {
	const { scrollWidth, clientWidth } = await page.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		clientWidth: document.documentElement.clientWidth
	}));
	expect(
		scrollWidth,
		`Overflow horizontal em ${contexto} (${scrollWidth}px > ${clientWidth}px)`
	).toBeLessThanOrEqual(clientWidth + 1);
}

/**
 * Garante que uma funcionalidade esteja ligada em `/admin` (idempotente).
 */
export async function garantirFlagLigada(page: Page, titulo: RegExp): Promise<void> {
	if (!page.url().includes('/admin')) {
		await page.goto('/admin', { waitUntil: 'networkidle' });
	}
	await page.getByRole('tab', { name: /Funcionalidades/i }).click();
	const interruptor = page.getByRole('switch', { name: titulo });
	await expect(interruptor).toBeVisible();
	if ((await interruptor.getAttribute('aria-checked')) !== 'true') {
		await interruptor.click();
		await expect(interruptor).toHaveAttribute('aria-checked', 'true');
	}
}
