import { expect, test } from '@playwright/test';
import {
	criarEvento,
	daquiADias,
	entrarComo,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

test.describe('E2E 13 — Categorias do PG', () => {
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

		// Na edição do PG não há o campo Responsável.
		await page.goto(`${urlEvento}/editar`, { waitUntil: 'networkidle' });
		await expect(page.getByLabel('Nome do evento')).toBeVisible();
		await expect(page.getByLabel('Responsável', { exact: true })).toHaveCount(0);

		// A responsabilidade pode ser categoria fixa de um tipo de evento.
		await page.goto('/responsabilidades', { waitUntil: 'networkidle' });
		await page.getByRole('tab', { name: /Tipos/ }).click();
		await expect(page.getByLabel('Categoria fixa de').first()).toBeVisible();

		erros.verificar();
	});
});
