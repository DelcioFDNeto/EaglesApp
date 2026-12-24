import { expect, test } from '@playwright/test';
import { entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

test.describe('E2E 12 — Tour guiado animado por plataforma e RBAC', () => {
	test('no desktop (líder), percorre menu lateral, troca abas reais em Escalas, Avisos e Administração', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');

		// Inicia pelo atalho no topo da tela inicial
		await page.getByRole('button', { name: /tour guiado pelo sistema/i }).click();

		const dialogo = page.getByRole('dialog', { name: /Tour guiado:/i });
		await expect(dialogo).toBeVisible();
		await expect(dialogo.getByRole('heading', { name: 'Sua central dos Eagles' })).toBeVisible();
		await verificarSemOverflow(page, 'tour-desktop-inicio');

		// Passo 2: Menu lateral (específico de desktop)
		await dialogo.getByRole('button', { name: /Próximo/i }).click();
		await expect(dialogo.getByRole('heading', { name: 'Menu lateral inteligente' })).toBeVisible();

		// Passo 3: Busca rápida (específico de desktop)
		await dialogo.getByRole('button', { name: /Próximo/i }).click();
		await expect(dialogo.getByRole('heading', { name: 'Busca rápida e aparência' })).toBeVisible();

		// Passo 4 -> 5: Entra em Eventos
		await dialogo.getByRole('button', { name: /Próximo/i }).click();
		await expect(page).toHaveURL(/\/eventos/);
		await expect(dialogo.getByRole('heading', { name: 'Agenda de encontros e PGs' })).toBeVisible();
		// "4 de 25" em uma linha só, mesmo com nome de módulo curto.
		const contagem = await dialogo.locator('.botao-indice .tabular').boundingBox();
		expect(contagem!.height).toBeLessThan(20);

		// Abre índice do roteiro e pula para Suas escalas de serviço (/responsabilidades)
		await dialogo.locator('.botao-indice').click();
		await dialogo.getByRole('button', { name: /Suas escalas de serviço/i }).click();
		await expect(page).toHaveURL(/\/responsabilidades/);
		await expect(page.locator('button[role="tab"][data-aba="minhas"]')).toHaveAttribute(
			'aria-selected',
			'true'
		);

		// Avança dentro de Escalas -> alterna automaticamente para a aba "escala"
		await dialogo.getByRole('button', { name: /Próximo/i }).click();
		await expect(
			dialogo.getByRole('heading', { name: 'Escala completa por encontro' })
		).toBeVisible();
		await expect(page.locator('button[role="tab"][data-aba="escala"]')).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await verificarSemOverflow(page, 'tour-desktop-escalas');

		// Abre índice do roteiro e pula para Papéis e permissões (/admin)
		await dialogo.locator('.botao-indice').click();
		const btnRbac = dialogo.getByRole('button', { name: /Papéis e permissões/i });
		await expect(btnRbac).toBeVisible();
		await btnRbac.click();

		await expect(page).toHaveURL(/\/admin/);
		await expect(dialogo.getByRole('heading', { name: 'Papéis e permissões' })).toBeVisible();
		await expect(page.locator('button[role="tab"][data-aba="rbac"]')).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await verificarSemOverflow(page, 'tour-desktop-admin-rbac');

		// Fecha com Esc
		await page.keyboard.press('Escape');
		await expect(dialogo).toHaveCount(0);

		erros.verificar();
	});

	test('no celular (membro), abre a gaveta do Menu automaticamente, alterna abas do Hall e oculta módulos restritos', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'joao@eagles.local');

		// Abre a gaveta do Menu e dispara o tour por lá
		await page
			.getByRole('navigation', { name: 'Atalhos' })
			.getByRole('link', { name: 'Menu' })
			.click();
		const gaveta = page.getByRole('dialog', { name: 'Menu', exact: true });
		await expect(gaveta).toBeVisible();
		await gaveta.getByRole('button', { name: /Tour guiado/i }).click();

		const dialogo = page.getByRole('dialog', { name: /Tour guiado:/i });
		await expect(dialogo).toBeVisible();
		await expect(dialogo.getByRole('heading', { name: 'Sua central dos Eagles' })).toBeVisible();
		await verificarSemOverflow(page, 'tour-mobile-inicio');

		// Passo 2: Barra inferior (específico de celular)
		await dialogo.getByRole('button', { name: /Próximo/i }).click();
		await expect(
			dialogo.getByRole('heading', { name: 'Barra inferior de acesso rápido' })
		).toBeVisible();

		// Passo 3: Menu completo abre a gaveta automaticamente no celular
		await dialogo.getByRole('button', { name: /Próximo/i }).click();
		await expect(dialogo.getByRole('heading', { name: 'Menu completo de módulos' })).toBeVisible();
		await expect(gaveta).toBeVisible();
		await verificarSemOverflow(page, 'tour-mobile-gaveta');

		// Abre o índice de etapas e confirma que módulos restritos NÃO existem para membro
		await dialogo.locator('.botao-indice').click();
		await expect(dialogo.getByRole('button', { name: /Central de administração/i })).toHaveCount(0);
		await expect(dialogo.getByRole('button', { name: /Líderes e mandatos/i })).toHaveCount(0);
		await expect(dialogo.getByRole('button', { name: /Cadastro e convites/i })).toHaveCount(0);
		await expect(
			dialogo.getByRole('button', { name: /Acompanhamento de frequência/i })
		).toHaveCount(0);

		// Pula para Estante de Troféus (fecha gaveta e vai para /hall-da-fama)
		await dialogo.getByRole('button', { name: /Estante de Troféus/i }).click();
		await expect(page).toHaveURL(/\/hall-da-fama/);
		await expect(gaveta).toHaveCount(0);
		await expect(dialogo.getByRole('heading', { name: 'Estante de Troféus' })).toBeVisible();

		// Avança para Eagles Awards dentro do Hall da Fama
		await dialogo.getByRole('button', { name: /Próximo/i }).click();
		await expect(dialogo.getByRole('heading', { name: 'Eagles Awards' })).toBeVisible();
		await expect(page.locator('button[role="tab"][data-aba="premios"]')).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await verificarSemOverflow(page, 'tour-mobile-hall-awards');

		// Pula para o último passo (Perfil) e conclui o tour voltando para /inicio
		await dialogo.locator('.botao-indice').click();
		await dialogo.getByRole('button', { name: /Seu perfil e cartão Eagles/i }).click();
		await expect(page).toHaveURL(/\/perfil/);
		await expect(
			dialogo.getByRole('heading', { name: 'Seu perfil e cartão Eagles' })
		).toBeVisible();

		await dialogo.getByRole('button', { name: /Concluir tour/i }).click();
		await expect(dialogo).toHaveCount(0);
		await expect(page).toHaveURL(/\/inicio/);
		await verificarSemOverflow(page, 'tour-mobile-fim');

		erros.verificar();
	});
});
