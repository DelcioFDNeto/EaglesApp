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

/** Data local `dias` à frente, na hora e minuto dados. */
function daquiADias(dias: number, hora: number, minuto: number): Date {
	const d = new Date();
	d.setDate(d.getDate() + dias);
	d.setHours(hora, minuto, 0, 0);
	return d;
}

/** Valor local de `input[type="datetime-local"]`: AAAA-MM-DDTHH:MM. */
function valorLocal(d: Date): string {
	const dois = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}T${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

/** Cria um evento pelo formulário (seletores do E2E 02) e para na página dele. */
async function criarEvento(page: Page, titulo: string, quando: Date): Promise<void> {
	await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
	await page.locator('input[placeholder*="PG de quinta-feira"]').fill(titulo);
	await page.locator('input[type="datetime-local"]').first().fill(valorLocal(quando));
	await page.getByRole('button', { name: /Criar evento/i }).click();
	await page.waitForURL(/\/eventos\/[0-9a-f-]+$/i, { timeout: 15_000 });
	await page.waitForLoadState('networkidle');
}

/** Marca a opção de presença pelo texto exato e envia a resposta. */
async function responder(page: Page, rotulo: string): Promise<void> {
	await page
		.locator('label.opcao-label')
		.filter({ has: page.getByText(rotulo, { exact: true }) })
		.click();
	await page.getByRole('button', { name: /Confirmar participação|Atualizar participação/ }).click();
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

	test('confirmar presença: pop e visto', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'Encontro do visto (E2E)', daquiADias(10, 19, 30));
		await responder(page, 'Confirmado');

		await expect(page.locator('.rsvp-confirmado.pop')).toBeVisible();
		await expect(page.locator('.rsvp-confirmado .visto-desenhado')).toBeVisible();
		// O aviso de sucesso também desenha o visto.
		await expect(page.locator('.toast.tom-sucesso .icone-tom path').last()).toHaveCSS(
			'animation-name',
			'desenhar-visto'
		);

		// "Alterar resposta" volta ao formulário; o pop não fica preso no bloco.
		await page.getByRole('button', { name: 'Alterar resposta' }).click();
		await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
		await expect(page.locator('.rsvp-confirmado')).toBeVisible();
		await expect(page.locator('.rsvp-confirmado.pop')).toHaveCount(0);
		await expect(page.locator('.rsvp-confirmado .visto-desenhado')).toHaveCount(0);

		erros.verificar();
	});

	test('movimento reduzido: sem pop nem desenho', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'Encontro sem movimento (E2E)', daquiADias(11, 19, 30));
		await responder(page, 'Confirmado');

		await expect(page.locator('.rsvp-confirmado .visto-desenhado')).toBeVisible();
		const animacao = (seletor: string) =>
			page
				.locator(seletor)
				.first()
				.evaluate((el) => getComputedStyle(el).animationName);
		expect(await animacao('.rsvp-confirmado')).toBe('none');
		expect(await animacao('.visto-desenhado path')).toBe('none');
		expect(await animacao('.toast.tom-sucesso .icone-tom path')).toBe('none');

		erros.verificar();
	});
});
