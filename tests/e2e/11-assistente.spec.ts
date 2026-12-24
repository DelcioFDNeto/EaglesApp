import { expect, test } from '@playwright/test';
import {
	SENHA_DEV,
	entrarComo,
	garantirFlagLigada,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

const VAZIA = 'Pergunte sobre o app, a Bíblia ou a equipe.';

test.describe('E2E 11 — Assistente (chat com a IA)', () => {
	test('membro conversa, começa de novo e a conversa some ao sair da conta', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/assistente', { waitUntil: 'networkidle' });
		await expect(
			page.getByRole('heading', { level: 1, name: 'Assistente', exact: true })
		).toBeVisible();
		await expect(page.getByRole('button', { name: 'Configurar IA' })).toHaveCount(0);
		await expect(page.getByText(VAZIA)).toBeVisible();

		const campo = page.getByRole('textbox', { name: 'Mensagem' });
		const enviar = page.getByRole('button', { name: 'Enviar' });
		await campo.fill('Qual o saldo do caixa?');
		await enviar.click();
		await expect(page.getByText(/não tem permissão/i)).toBeVisible();

		await page.getByRole('button', { name: 'Nova conversa' }).click();
		await expect(page.getByText(/não tem permissão/i)).toHaveCount(0);
		await expect(page.getByText(VAZIA)).toBeVisible();

		await campo.fill('Qual o saldo do caixa?');
		await enviar.click();
		await expect(page.getByText(/não tem permissão/i)).toBeVisible();

		await page.setViewportSize({ width: 360, height: 780 });
		await verificarSemOverflow(page, 'assistente-chat');
		await page.setViewportSize({ width: 1280, height: 800 });

		// Aparelho compartilhado: sair e entrar como outra pessoa sem recarregar a
		// página — um carregamento completo zeraria a memória e não provaria nada.
		await page.getByRole('button', { name: 'Sair', exact: true }).click();
		await page.waitForURL(/\/entrar/);
		await page
			.locator('input[type="email"], input[name="identificador"], input')
			.first()
			.fill('ana@eagles.local');
		await page.locator('input[type="password"]').fill(SENHA_DEV);
		await page.locator('button[type="submit"]').click();
		await page.waitForURL(/\/inicio/);
		await page
			.getByRole('link', { name: /^Assistente/ })
			.first()
			.click();
		await page.waitForURL(/\/assistente/);
		await expect(page.getByText(VAZIA)).toBeVisible();
		await expect(page.getByText(/não tem permissão/i)).toHaveCount(0);

		erros.verificar();
	});

	test('pergunta da equipe: responde na hora, leva à tela e a conversa continua', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/assistente', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Tenho alguma tarefa pendente?' }).click();
		const conversa = page.getByRole('list', { name: 'Conversa com o assistente' });
		await expect(conversa.getByText(/^(Você tem \d+|Você não tem) tarefas? aberta/)).toBeVisible();

		await conversa.getByRole('link', { name: 'Ver tarefas' }).click();
		await page.waitForURL(/\/tarefas/);
		await page.goBack();
		await expect(conversa.getByText(/^(Você tem \d+|Você não tem) tarefas? aberta/)).toBeVisible();

		erros.verificar();
	});

	test('atalhos: o membro redige um aviso pela conversa e não vê as análises', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/assistente', { waitUntil: 'networkidle' });
		const atalhos = page.getByRole('group', { name: 'Atalhos' });
		await expect(atalhos.getByRole('button', { name: 'Redigir aviso' })).toBeVisible();
		await expect(atalhos.getByRole('button', { name: 'Resumir ata' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Análises', exact: true })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Sugestões pendentes' })).toHaveCount(0);

		await atalhos.getByRole('button', { name: 'Redigir aviso' }).click();
		const folha = page.getByRole('dialog', { name: 'Redigir aviso' });
		await folha.getByLabel('Tema do aviso').fill('Encontro de jovens no sábado');
		// O formulário de hoje também pede as informações principais.
		await folha
			.getByLabel('Informações principais')
			.fill('Sábado às 19h no salão. Tragam um lanche.');
		await folha.getByRole('button', { name: 'Gerar rascunho de aviso' }).click();

		await expect(folha).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Copiar para WhatsApp' })).toBeVisible();

		erros.verificar();
	});

	test('master: configura a IA no assistente e chega lá pela administração', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'dev@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await page.goto('/assistente', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Configurar IA' }).click();
		const folha = page.getByRole('dialog', { name: 'Configurar IA' });
		await expect(folha.getByRole('switch', { name: 'Assistente ligado' })).toHaveAttribute(
			'aria-checked',
			'true'
		);
		await expect(folha.getByText('Motor local (sem IA externa)')).toBeVisible();
		await folha.getByRole('button', { name: 'Fechar' }).click();
		await expect(folha).toHaveCount(0);

		await page.goto('/admin', { waitUntil: 'networkidle' });
		await page.getByRole('tab', { name: 'Integrações' }).click();
		await page.getByRole('link', { name: 'Configurar no Assistente' }).click();
		await page.waitForURL(/configurar=ia/);
		await expect(page.getByRole('dialog', { name: 'Configurar IA' })).toBeVisible();

		erros.verificar();
	});
});
