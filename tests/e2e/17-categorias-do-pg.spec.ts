import { expect, test } from '@playwright/test';
import {
	criarEvento,
	daquiADias,
	entrarComo,
	maisOpcoes,
	monitorarErros,
	valorLocal,
	verificarSemOverflow
} from './helpers';

test.describe('E2E 17 — Categorias do PG', () => {
	test('preenche as categorias com pessoa do app e nome digitado e copia a lista', async ({
		page,
		context
	}) => {
		const erros = monitorarErros(page);
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await entrarComo(page, 'ana@eagles.local');

		// O formulário já vem com o tipo PG, que tem categorias.
		await criarEvento(page, 'PG Categorias E2E', daquiADias(3, 19, 30));
		const urlEvento = page.url();

		await page.getByRole('tab', { name: 'Escala', exact: true }).click();
		const secao = page.getByRole('region', { name: 'Categorias do encontro' });
		await expect(secao).toBeVisible();
		const linhas = secao.locator('li.categoria');
		await expect(linhas).toHaveCount(5);
		await expect(secao.getByText('A definir')).toHaveCount(5);
		await expect(page.getByText(/^Responsável:/)).toHaveCount(0);

		// Convite → pessoa do app, achada pela busca por nome.
		const convite = linhas.filter({ hasText: 'Convite' });
		await convite.getByRole('button', { name: 'Pessoa do app' }).click();
		await convite.getByLabel('Buscar pessoa').fill('bruno');
		await convite.getByRole('button', { name: 'Bruno Henrique Lima' }).click();
		await expect(convite.getByText('Bruno Henrique Lima')).toBeVisible();
		await expect(convite.getByText('A definir')).toHaveCount(0);

		// Divisão das comidas → nome digitado.
		const comidas = linhas.filter({ hasText: 'Divisão das comidas' });
		await comidas.getByRole('button', { name: 'Digitar nome' }).click();
		await comidas.getByLabel('Nome').fill('todos');
		await comidas.getByRole('button', { name: 'Adicionar' }).click();
		await expect(comidas.getByText('todos', { exact: true })).toBeVisible();
		await verificarSemOverflow(page, 'categorias-do-pg');

		await page.reload({ waitUntil: 'networkidle' });
		await expect(
			linhas.filter({ hasText: 'Convite' }).getByText('Bruno Henrique Lima')
		).toBeVisible();
		await expect(
			linhas.filter({ hasText: 'Divisão das comidas' }).getByText('todos', { exact: true })
		).toBeVisible();
		await expect(secao.getByText('A definir')).toHaveCount(3);

		// Lista para o grupo: link do WhatsApp e cópia.
		const whatsapp = secao.getByRole('link', { name: 'Enviar lista no WhatsApp' });
		await expect(whatsapp).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
		await secao.getByRole('button', { name: 'Copiar lista' }).click();
		await expect(page.getByText('Lista copiada.')).toBeVisible();
		const copiado = await page.evaluate(() => navigator.clipboard.readText());
		expect(copiado).toContain('Se tiver PG, precisamos providenciar:');
		expect(copiado).toContain('• Convite: Bruno Henrique Lima');
		expect(copiado).toContain('• Divisão das comidas: todos');

		// Remover o nome digitado volta a "A definir".
		await linhas
			.filter({ hasText: 'Divisão das comidas' })
			.getByRole('button', { name: 'Remover todos' })
			.click();
		await expect(
			linhas.filter({ hasText: 'Divisão das comidas' }).getByText('A definir')
		).toBeVisible();

		// Na edição do PG, Responsável é opcional e começa como "Sem responsável".
		await page.goto(`${urlEvento}/editar`, { waitUntil: 'networkidle' });
		await expect(page.getByLabel('Nome do evento')).toBeVisible();
		await maisOpcoes(page).click();
		const selectResponsavel = page.getByLabel('Responsável', { exact: true });
		await expect(selectResponsavel).toBeVisible();
		await expect(selectResponsavel).toHaveValue('');
		await expect(selectResponsavel.locator('option[value=""]')).toHaveText('Sem responsável');

		// Em outro tipo de evento (sem categorias), Responsável também nasce como "Sem responsável".
		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		await maisOpcoes(page).click();
		const selectTipo = page.getByLabel(/^Tipo/);
		const outroTipo = await selectTipo.evaluate((el: HTMLSelectElement) => {
			const opt = [...el.options].find((o) => o.value && !/PG/i.test(o.textContent ?? ''));
			return opt?.value ?? null;
		});
		if (outroTipo) {
			await selectTipo.selectOption(outroTipo);
			const respNovo = page.getByLabel('Responsável', { exact: true });
			await expect(respNovo).toHaveValue('');
			await expect(respNovo.locator('option[value=""]')).toHaveText('Sem responsável');

			await page.getByLabel(/^Nome do evento/).fill('Encontro Sem Responsável E2E');
			await page
				.locator('input[type="datetime-local"]')
				.first()
				.fill(valorLocal(daquiADias(4, 19, 0)));
			await page.getByRole('button', { name: /Criar evento/i }).click();
			await page.waitForURL(/\/eventos\/[0-9a-f-]+$/i, { timeout: 15_000 });
			await page.waitForLoadState('networkidle');
			await expect(page.getByText(/^Responsável:/)).toHaveCount(0);
		}

		// A responsabilidade pode ser categoria fixa de um tipo de evento.
		await page.goto('/responsabilidades', { waitUntil: 'networkidle' });
		await page.getByRole('tab', { name: /Tipos/ }).click();
		await expect(page.getByLabel('Categoria fixa de').first()).toBeVisible();

		erros.verificar();
	});

	test('quem está na escala abre o evento fora do público, sem confirmar presença', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		await page.locator('input[placeholder*="PG de quinta-feira"]').fill('PG só do Subgrupo A');
		await page
			.locator('input[type="datetime-local"]')
			.first()
			.fill(valorLocal(daquiADias(4, 19, 30)));
		await maisOpcoes(page).click();
		await page.getByRole('radio', { name: 'Subgrupos específicos' }).check();
		await page.getByRole('checkbox', { name: 'Subgrupo A' }).check();
		await page.getByRole('button', { name: /Criar evento/i }).click();
		await page.waitForURL(/\/eventos\/[0-9a-f-]+$/i, { timeout: 15_000 });
		await page.waitForLoadState('networkidle');
		const urlEvento = page.url();

		// A Letícia é do Subgrupo B: fora do público, mas cuida do convite.
		await page.getByRole('tab', { name: 'Escala', exact: true }).click();
		const convite = page
			.getByRole('region', { name: 'Categorias do encontro' })
			.locator('li.categoria')
			.filter({ hasText: 'Convite' });
		await convite.getByRole('button', { name: 'Pessoa do app' }).click();
		await convite.getByLabel('Buscar pessoa').fill('letícia');
		await convite.getByRole('button', { name: 'Letícia Ferreira dos Santos' }).click();
		await expect(convite.getByText('Letícia Ferreira dos Santos')).toBeVisible();

		await entrarComo(page, 'leticia@eagles.local');
		await page.goto(urlEvento, { waitUntil: 'networkidle' });
		await expect(
			page.getByRole('heading', { level: 1, name: 'PG só do Subgrupo A' })
		).toBeVisible();
		await expect(
			page.getByText('A confirmação de presença é só para o público do evento.')
		).toBeVisible();
		await expect(page.getByRole('button', { name: /Confirmar participação/ })).toHaveCount(0);
		await verificarSemOverflow(page, 'evento-pela-escala');
		erros.verificar();
	});
});
