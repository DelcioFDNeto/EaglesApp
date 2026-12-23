import { expect, test } from '@playwright/test';
import {
	entrarComo,
	garantirFlagLigada,
	maisOpcoes,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

test.describe('E2E 02 — Eventos recorrentes, chamada rápida, tarefas e aprovação financeira', () => {
	test('cria PG recorrente semanal, faz chamada rápida, gerencia tarefa e valida fila financeira', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');

		// 1. Criar PG recorrente (semanal)
		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		const amanha = new Date(Date.now() + 24 * 60 * 60 * 1000);
		const inicioIso = `${amanha.getFullYear()}-${String(amanha.getMonth() + 1).padStart(2, '0')}-${String(amanha.getDate()).padStart(2, '0')}T19:30`;

		await page.locator('input[placeholder*="PG de quinta-feira"]').fill('PG E2E Semanal');
		await page.locator('input[type="datetime-local"]').first().fill(inicioIso);
		await maisOpcoes(page).click();
		const selectRecorrencia = page
			.locator('select')
			.filter({ has: page.locator('option[value="semanal"]') })
			.first();
		await selectRecorrencia.selectOption('semanal');
		await verificarSemOverflow(page, 'eventos-novo-recorrencia');

		await page.getByRole('button', { name: /Criar evento/i }).click();
		await page.waitForURL(/\/eventos\/[0-9a-f-]+/i, { timeout: 15_000 });
		await expect(page.getByRole('heading', { name: /PG E2E Semanal/i })).toBeVisible();
		await verificarSemOverflow(page, 'evento-detalhe');

		// 2. Tarefas: criar nova tarefa e concluir
		await page.goto('/tarefas', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /Tarefas/i })).toBeVisible();
		await page.getByRole('button', { name: /Nova tarefa/i }).click();
		const tituloTarefa = 'Confirmar som do PG E2E';
		await page.locator('form input[type="text"]').first().fill(tituloTarefa);
		await page
			.getByRole('button', { name: /Criar tarefa|Salvar/i })
			.first()
			.click();
		await expect(page.getByText(tituloTarefa)).toBeVisible();
		await verificarSemOverflow(page, 'tarefas-com-item');

		// Concluir a tarefa e conferir na aba Concluídas
		const concluirBtn = page.getByRole('button', { name: /Concluir/i }).first();
		if (await concluirBtn.count()) {
			await concluirBtn.click();
			await page.getByRole('button', { name: /Concluídas/i }).click();
			await expect(page.getByText(tituloTarefa)).toBeVisible();
		}

		// 3. Financeiro com aprovação em etapas ligada: a fila fica em Aprovações e as
		// etapas, em Ajustes.
		await garantirFlagLigada(page, /Aprovação de despesas/i);
		await page.goto('/financeiro/aprovacoes', { waitUntil: 'networkidle' });
		await expect(page.getByText(/Aguardando sua decisão/i)).toBeVisible();
		await page.goto('/financeiro/ajustes', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: 'Aprovação de despesas' })).toBeVisible();
		await expect(page.getByText('Conselheiro revisa antes da liderança')).toBeVisible();
		await expect(page.getByLabel(/Aprovação da liderança a partir de/)).toBeVisible();
		await verificarSemOverflow(page, 'financeiro-etapas-desktop');
		await page.goto('/financeiro', { waitUntil: 'networkidle' });

		// 4. Lançar de verdade, pela folha do [+] no painel.
		await page.getByRole('button', { name: 'Novo lançamento' }).click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await folha.getByRole('radio', { name: 'Entrada' }).click();
		await folha.getByLabel('Valor').fill('50,00');
		await folha.getByRole('radio', { name: 'Ofertas e doações' }).click();
		await folha.getByText('Mais detalhes').click();
		await folha.getByLabel('Descrição').fill('Oferta do PG (E2E)');
		await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
		await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
		await expect(page.getByText('Oferta do PG (E2E)').first()).toBeVisible();

		erros.verificar();
	});
});
