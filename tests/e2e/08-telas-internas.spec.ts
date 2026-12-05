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

/** Apaga as conquistas já vistas neste aparelho (simula o primeiro acesso). */
async function esquecerConquistas(page: Page): Promise<void> {
	await page.evaluate(() => {
		for (const chave of Object.keys(localStorage))
			if (chave.startsWith('eagles:conquista:')) localStorage.removeItem(chave);
	});
}

test.describe('E2E 08 — Telas internas com a identidade da Arena', () => {
	// Com o service worker ativo, as chamadas à API passam por ele e o page.route
	// não as vê (as respostas simuladas das telas vazias não chegariam).
	test.use({ serviceWorkers: 'block' });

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
		await expect(page.locator('.conquista')).toBeVisible();
		expect(await animacao('.conquista')).toBe('none');
		expect(await animacao('.conquista .aguia')).toBe('none');

		erros.verificar();
	});

	test('presença: "Não vou" não celebra; confirmar celebra uma vez', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'Encontro da conquista (E2E)', daquiADias(12, 19, 30));
		const conquista = page.locator('.conquista', { hasText: 'Presença confirmada' });

		await responder(page, 'Não vou');
		await expect(page.getByText('Participação registrada.').first()).toBeVisible();
		await expect(page.locator('.rsvp-confirmado')).toBeVisible();
		await expect(conquista).toHaveCount(0);

		await page.getByRole('button', { name: 'Alterar resposta' }).click();
		await responder(page, 'Confirmado');
		await expect(conquista).toBeVisible();
		await expect(conquista.locator('img.aguia')).toHaveAttribute('alt', '');
		await page.getByRole('button', { name: 'Fechar conquista' }).click();
		await expect(conquista).toHaveCount(0);

		await page.getByRole('button', { name: 'Alterar resposta' }).click();
		await responder(page, 'Talvez');
		await expect(page.locator('.rsvp-confirmado')).toBeVisible();
		await page.getByRole('button', { name: 'Alterar resposta' }).click();
		await responder(page, 'Confirmado');
		await expect(page.locator('.rsvp-confirmado .visto-desenhado')).toBeVisible();
		await expect(conquista).toHaveCount(0);

		erros.verificar();
	});

	test('primeiros passos: conquista uma vez', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		// Garante o passo "Marcar o primeiro PG ou encontro" (os outros vêm da semente).
		await criarEvento(page, 'Encontro dos primeiros passos (E2E)', daquiADias(13, 19, 30));
		await esquecerConquistas(page);

		await page.goto('/inicio', { waitUntil: 'networkidle' });
		const conquista = page.locator('.conquista', { hasText: 'Primeiros passos completos' });
		await expect(conquista).toBeVisible();

		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('main h1')).toBeVisible();
		await expect(conquista).toHaveCount(0);

		erros.verificar();
	});

	test('ficha do Draft: conquista ao completar', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		const conquista = page.locator('.conquista', { hasText: 'Ficha do Draft completa' });

		await page.getByRole('button', { name: 'Editar perfil' }).click();
		await page.locator('#altura').fill('');
		await page.locator('#peso').fill('');
		await page.locator('#lateralidade').selectOption('');
		await page.locator('#camiseta').selectOption('');
		await page.getByRole('button', { name: 'Salvar alterações' }).click();
		await expect(page.getByText('Perfil atualizado.').first()).toBeVisible();
		await expect(conquista).toHaveCount(0);

		await page.getByRole('button', { name: 'Editar perfil' }).click();
		await page.locator('#altura').fill('178');
		await page.locator('#peso').fill('72,5');
		await page.locator('#lateralidade').selectOption('destro');
		await page.locator('#camiseta').selectOption('M');
		await page.getByRole('button', { name: 'Salvar alterações' }).click();
		await expect(conquista).toBeVisible();

		erros.verificar();
	});

	test('saudação com a águia no Início e no Menu', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		// O menu lateral (escondido no celular) tem a própria saudação: vale a da tela.
		const saudacao = page.locator('main section.saudacao');
		await expect(saudacao.getByRole('heading', { level: 1 })).toHaveText(
			/(Bom dia|Boa tarde|Boa noite), Ana/
		);
		await expect(saudacao.locator('img.marca')).toHaveCount(1);
		await expect(saudacao.locator('img.marca')).toHaveAttribute('alt', '');
		await verificarSemOverflow(page, 'inicio-saudacao-360');

		await page.goto('/menu', { waitUntil: 'networkidle' });
		await expect(page.locator('main').getByRole('region', { name: 'Saudação' })).toContainText(
			'Ana'
		);

		erros.verificar();
	});

	test('ingresso: data em bloco no Início e nos Eventos', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const quando = daquiADias(12, 19, 30);
		await criarEvento(page, 'Ingresso do PG (E2E)', quando);
		const dia = String(quando.getDate()).padStart(2, '0');

		await page.goto('/eventos', { waitUntil: 'networkidle' });
		const item = page.locator('.evento-item', { hasText: 'Ingresso do PG (E2E)' });
		await expect(item.locator('.bloco-data .dia')).toHaveText(dia);
		await expect(item.locator('.bloco-data')).toHaveAttribute('aria-hidden', 'true');

		// O Início mostra o encontro mais próximo, que pode ser de outro spec: só o formato.
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await expect(page.locator('.destaque .bloco-data .dia')).toHaveText(/^\d{2}$/);
		await expect(page.locator('.destaque .bloco-data .mes')).toHaveText(/^[A-Z]{3}$/);
		await expect(page.getByRole('link', { name: 'Confirmar presença' })).toBeVisible();

		erros.verificar();
	});

	test('perfil mostra a carta de jogador', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		const carta = page.getByRole('article', { name: 'Seu cartão Eagles' });
		await expect(carta).toContainText('Ana Beatriz');
		await expect(page.getByText('Que bom ter você aqui')).toHaveCount(0);
		await verificarSemOverflow(page, 'perfil-carta-360');

		erros.verificar();
	});
});
