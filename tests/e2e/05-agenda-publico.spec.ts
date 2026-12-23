import { expect, test } from '@playwright/test';
import { entrarComo, maisOpcoes, monitorarErros, verificarSemOverflow } from './helpers';

test.describe('E2E 05 — Agenda em lista, mês e semana e público-alvo', () => {
	test('cria evento restrito por pessoa, confere o público e navega pela agenda no desktop e no celular', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');

		// Evento de hoje, visível apenas para uma pessoa convidada.
		const hoje = new Date();
		const inicioHoje = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(
			hoje.getDate()
		).padStart(2, '0')}T19:30`;
		const titulo = `Agenda E2E ${Date.now()}`;

		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		await page.locator('input[placeholder*="PG de quinta-feira"]').fill(titulo);
		await page.locator('input[type="datetime-local"]').first().fill(inicioHoje);

		await maisOpcoes(page).click();
		await page.getByRole('radio', { name: 'Pessoas específicas' }).check();
		await page.getByLabel('Buscar pessoa').fill('Pedro');
		await page.getByRole('checkbox', { name: /Pedro Henrique Vasconcelos/i }).check();
		// O formulário tem outros avisos ao vivo (ex.: o do local); este é o do público.
		await expect(
			page.locator('p[aria-live="polite"]').filter({ hasText: 'pessoa escolhida' })
		).toContainText('1 pessoa escolhida');

		await page.getByRole('button', { name: /Criar evento/i }).click();
		await page.waitForURL(/\/eventos\/[0-9a-f-]+/i, { timeout: 15_000 });
		await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
		await expect(page.getByText(/Público: Só para Pedro Henrique Vasconcelos/i)).toBeVisible();

		await page.goto('/eventos', { waitUntil: 'networkidle' });
		// Só na lista da agenda: o menu também mostra o próximo encontro na saudação.
		await expect(page.getByRole('main').getByText(titulo)).toBeVisible();

		// Mês: o dia de hoje já vem selecionado e mostra o evento na agenda do dia.
		await page.getByRole('button', { name: 'Mês', exact: true }).click();
		await expect(page.getByRole('group', { name: /Dias de .+/i })).toBeVisible();
		await expect(page.locator('.agenda-dia').getByText(titulo)).toBeVisible();
		await verificarSemOverflow(page, 'agenda-mes-desktop');

		// Trocar o dia selecionado e voltar para hoje.
		const outroDia = page.locator('.grade-mes button[aria-pressed="false"]:not(.fora)').first();
		const rotuloOutroDia = await outroDia.getAttribute('aria-label');
		await outroDia.click();
		await expect(page.getByRole('button', { name: rotuloOutroDia!, exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await page.getByRole('button', { name: 'Hoje' }).click();
		await expect(page.locator('.agenda-dia').getByText(titulo)).toBeVisible();

		// Navegar para o próximo mês e voltar.
		const tituloMes = (await page.locator('#calendario-titulo').textContent()) ?? '';
		await page.getByRole('button', { name: 'Próximo mês' }).click();
		await expect(page.locator('#calendario-titulo')).not.toHaveText(tituloMes);
		await page.getByRole('button', { name: 'Hoje' }).click();
		await expect(page.locator('#calendario-titulo')).toHaveText(tituloMes);

		// Semana: voltar para a semana atual e encontrar o evento.
		await page.getByRole('button', { name: 'Semana', exact: true }).click();
		await page.getByRole('button', { name: 'Hoje' }).click();
		await expect(page.locator('.semana')).toBeVisible();
		await expect(page.locator('.semana').getByText(titulo)).toBeVisible();
		await verificarSemOverflow(page, 'agenda-semana-desktop');

		// Celular: a grade do mês e as abas continuam utilizáveis sem overflow.
		await page.setViewportSize({ width: 390, height: 844 });
		await page.getByRole('button', { name: 'Mês', exact: true }).click();
		await expect(page.getByRole('group', { name: /Dias de .+/i })).toBeVisible();
		await expect(page.locator('.agenda-dia').getByText(titulo)).toBeVisible();
		await verificarSemOverflow(page, 'agenda-mes-mobile');

		erros.verificar();
	});
});
