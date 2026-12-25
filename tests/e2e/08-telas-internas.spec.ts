import { expect, test, type Page } from '@playwright/test';
import {
	avisoDoEmblema,
	criarEvento,
	daquiADias,
	entrarComo,
	entregarEmblemaPelaApi,
	monitorarErros,
	responder,
	type MonitorErros,
	valorLocal,
	verificarSemOverflow
} from './helpers';

/**
 * Polimento das telas internas: a identidade da Arena, sem o cenário.
 * Águias nas telas vazias, "pop" e visto nas confirmações, conquistas (com a
 * API de antes dos emblemas), saudação, ingresso e a carta no perfil.
 */

/** Responde só ao GET de um caminho da API (com qualquer query); o resto segue. */
async function responderGet(page: Page, caminho: string, corpo: unknown): Promise<void> {
	await page.route(
		(url) => url.pathname === caminho,
		(route) =>
			route.request().method() === 'GET' ? route.fulfill({ json: corpo }) : route.fallback()
	);
}

/** A API publicada pode ser a de antes dos emblemas: o app novo mostra as conquistas de sempre. */
const semEmblemas = (page: Page) =>
	page.route('**/api/emblemas/conferir', (rota) => rota.fulfill({ status: 404, json: {} }));
const conquistaDe = (page: Page, titulo: string | RegExp) =>
	page.getByRole('group', { name: 'Conquista' }).filter({ hasText: titulo });
/** O console do navegador conta a resposta 404 simulada como erro. */
function verificarSemOs404(erros: MonitorErros): void {
	expect(erros.consoleErrors.filter((e) => !/status of 404/.test(e))).toEqual([]);
	expect(erros.pageErrors).toEqual([]);
	expect(erros.serverErrors).toEqual([]);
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
		await entregarEmblemaPelaApi(page, 'Sem movimento (E2E)', ['Ana Beatriz Nogueira']);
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
		// O emblema só aparece, sem cair.
		await expect(avisoDoEmblema(page, 'Sem movimento (E2E)')).toBeVisible();
		expect(await animacao('.avisos .cartao')).toBe('none');
		expect(await animacao('.avisos .pousar')).toBe('surgir-opacidade');

		erros.verificar();
	});

	test('presença: "Não vou" não celebra; confirmar celebra uma vez', async ({ page }) => {
		const erros = monitorarErros(page);
		await semEmblemas(page);
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'Encontro da conquista (E2E)', daquiADias(12, 19, 30));
		await esquecerConquistas(page);
		const conquista = conquistaDe(page, 'Presença confirmada');

		await responder(page, 'Não vou');
		await expect(page.getByText('Participação registrada.').first()).toBeVisible();
		await expect(page.locator('.rsvp-confirmado')).toBeVisible();
		await expect(conquista).toHaveCount(0);

		await page.getByRole('button', { name: 'Alterar resposta' }).click();
		await responder(page, 'Confirmado');
		await expect(conquista).toBeVisible();
		await expect(conquista.locator('img')).toHaveAttribute('alt', '');
		await conquista.getByRole('button', { name: 'Fechar aviso' }).click();
		await expect(conquista).toHaveCount(0);

		await page.getByRole('button', { name: 'Alterar resposta' }).click();
		await responder(page, 'Talvez');
		await expect(page.locator('.rsvp-confirmado')).toBeVisible();
		await page.getByRole('button', { name: 'Alterar resposta' }).click();
		await responder(page, 'Confirmado');
		await expect(page.locator('.rsvp-confirmado .visto-desenhado')).toBeVisible();
		await expect(conquista).toHaveCount(0);

		verificarSemOs404(erros);
	});

	test('primeiros passos: conquista uma vez', async ({ page }) => {
		const erros = monitorarErros(page);
		await semEmblemas(page);
		await entrarComo(page, 'ana@eagles.local');
		// Garante o passo "Marcar o primeiro PG ou encontro" (os outros vêm da semente).
		await criarEvento(page, 'Encontro dos primeiros passos (E2E)', daquiADias(13, 19, 30));
		await esquecerConquistas(page);

		await page.goto('/inicio', { waitUntil: 'networkidle' });
		const conquista = conquistaDe(page, 'Primeiros passos completos');
		await expect(conquista).toBeVisible();

		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('main h1')).toBeVisible();
		await expect(conquista).toHaveCount(0);

		verificarSemOs404(erros);
	});

	test('ficha do Draft: conquista ao completar', async ({ page }) => {
		const erros = monitorarErros(page);
		await semEmblemas(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await esquecerConquistas(page);
		const conquista = conquistaDe(page, 'Ficha do Draft completa');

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

		verificarSemOs404(erros);
	});

	// Um login só para as três telas do celular: a suíte inteira já faz 20 logins
	// de 127.0.0.1 em poucos minutos, o limite por IP do servidor (ratelimit.ts).
	test('celular: saudação no Início e no Menu, carta de jogador no Perfil', async ({ page }) => {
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

		await page.goto('/perfil', { waitUntil: 'networkidle' });
		const carta = page.getByRole('article', { name: 'Seu cartão Eagles' });
		await expect(carta).toContainText('Ana Beatriz');
		await expect(page.getByText('Que bom ter você aqui')).toHaveCount(0);
		await verificarSemOverflow(page, 'perfil-carta-360');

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
		await expect(
			page.locator('.destaque').getByRole('button', { name: /^(Vou|Mudar resposta)$/ })
		).toBeVisible();

		erros.verificar();
	});
});
