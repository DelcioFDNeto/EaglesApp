import { expect, test, type Page } from '@playwright/test';
import {
	antesDosOutros,
	cancelarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	monitorarErros,
	SENHA_DEV,
	verificarSemOverflow
} from './helpers';

/**
 * Navegação nova (menu lateral recolhível, grade de módulos no celular) e
 * troca da própria senha.
 *
 * Usa a Letícia (membro) para a troca de senha. O E2E 17 também entra com ela,
 * então a senha padrão volta no fim, mesmo se o teste parar no meio.
 */
test.describe('E2E 06 — Navegação por módulos e troca de senha', () => {
	test('menu lateral recolhe pelo botão e volta pela tecla "[", sem perder os rótulos acessíveis', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await entrarComo(page, 'ana@eagles.local');

		const alternar = page.getByRole('button', { name: /Recolher menu/i });
		await expect(alternar).toHaveAttribute('aria-expanded', 'true');
		await alternar.click();

		const expandir = page.getByRole('button', { name: /Expandir menu/i });
		await expect(expandir).toHaveAttribute('aria-expanded', 'false');
		// No trilho os rótulos saem da tela, mas continuam sendo o nome do link e do botão Sair.
		await expect(page.getByRole('link', { name: /^Eventos$/ })).toBeVisible();
		await expect(page.getByRole('button', { name: /^Sair$/i })).toBeVisible();
		await verificarSemOverflow(page, 'menu-recolhido');

		// A preferência fica no aparelho.
		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.getByRole('button', { name: /Expandir menu/i })).toBeVisible();

		await page.locator('body').press('[');
		await expect(page.getByRole('button', { name: /Recolher menu/i })).toHaveAttribute(
			'aria-expanded',
			'true'
		);

		// Indo a um módulo, o item fica marcado como página atual.
		await page.getByRole('link', { name: /^Pessoas$/ }).click();
		await expect(page).toHaveURL(/\/pessoas$/);
		await expect(page.getByRole('link', { name: /^Pessoas$/ })).toHaveAttribute(
			'aria-current',
			'page'
		);

		erros.verificar();
	});

	test('no celular, "Menu" abre a grade de módulos e leva ao módulo escolhido', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'ana@eagles.local');

		await page
			.getByRole('navigation', { name: 'Atalhos' })
			.getByRole('link', { name: 'Menu' })
			.click();
		const gaveta = page.getByRole('dialog', { name: 'Menu' });
		await expect(gaveta).toBeVisible();
		await expect(gaveta.getByRole('link', { name: /^Financeiro$/ })).toBeVisible();
		await expect(gaveta.getByRole('link', { name: /Alterar senha/i })).toBeVisible();
		await verificarSemOverflow(page, 'menu-movel');

		await gaveta.getByRole('link', { name: /^Financeiro$/ }).click();
		await expect(page).toHaveURL(/\/financeiro/);
		await expect(gaveta).toHaveCount(0);

		erros.verificar();
	});

	test('de um encontro aberto, "Próximo encontro" abre o outro, no computador e no celular', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await entrarComo(page, 'ana@eagles.local');
		const distante = await criarPelaApi(page, {
			title: 'Encontro distante (E2E)',
			startsAt: daquiADias(40, 19, 0).toISOString()
		});
		const proximo = await criarPelaApi(page, {
			title: 'Encontro que vem primeiro (E2E)',
			startsAt: await antesDosOutros(page)
		});
		const titulo = page.getByRole('heading', { level: 1 });
		const atalho = { name: /Próximo encontro: Encontro que vem primeiro/ };

		await page.goto(`/eventos/${distante}`, { waitUntil: 'networkidle' });
		await page.getByRole('link', atalho).click();
		await expect(page).toHaveURL(new RegExp(`/eventos/${proximo}$`));
		await expect(titulo).toHaveText('Encontro que vem primeiro (E2E)');

		await page.goBack();
		await expect(titulo).toHaveText('Encontro distante (E2E)');

		await page.setViewportSize({ width: 390, height: 844 });
		await page
			.getByRole('navigation', { name: 'Atalhos' })
			.getByRole('link', { name: 'Menu' })
			.click();
		await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', atalho).click();
		await expect(titulo).toHaveText('Encontro que vem primeiro (E2E)');

		await cancelarPelaApi(page, proximo);
		await cancelarPelaApi(page, distante);
		erros.verificar();
	});

	test('troca a própria senha conferindo a atual e entra com a nova', async ({ page }) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		const NOVA_SENHA = 'Uma frase nova e comprida';
		// Vira true no clique que troca a senha: a troca pode chegar ao servidor mesmo
		// que a tela falhe depois (ex.: a página recarregar antes de "Senha alterada").
		let podeTerTrocado = false;

		try {
			await entrarComo(page, 'leticia@eagles.local');
			await page.goto('/conta/senha', { waitUntil: 'networkidle' });

			await page.getByLabel('Senha atual').fill('não é a senha');

			// O guia embaixo do campo marca o que a senha já cumpre.
			const guia = page.getByRole('list', { name: 'O que a senha precisa ter' });
			const item = (texto: string) => guia.getByRole('listitem').filter({ hasText: texto });
			await page.getByRole('textbox', { name: 'Nova senha', exact: true }).fill('abc');
			await expect(item('Pelo menos 6 caracteres')).toHaveAttribute('data-ok', 'false');
			await expect(item('Uma letra maiúscula')).toHaveAttribute('data-ok', 'false');
			await expect(item('Uma letra minúscula')).toHaveAttribute('data-ok', 'true');
			await expect(
				page.getByText(
					'Falta: pelo menos 6 caracteres, uma letra maiúscula, as duas senhas iguais.'
				)
			).toBeAttached();

			await page.getByRole('textbox', { name: 'Nova senha', exact: true }).fill(NOVA_SENHA);
			await page.getByLabel('Repita a nova senha').fill(NOVA_SENHA);
			await expect(guia.locator('li[data-ok="true"]')).toHaveCount(4);
			await expect(page.getByText('A senha cumpre todos os requisitos.')).toBeAttached();
			await page.getByRole('button', { name: /Salvar nova senha/i }).click();
			await expect(page.getByText('A senha atual não confere.')).toBeVisible();
			// O 400 da senha errada é a resposta esperada; o navegador o registra no console.
			const semO400 = erros.consoleErrors.filter((e) => !/status of 400/i.test(e));
			erros.consoleErrors.splice(0, erros.consoleErrors.length, ...semO400);

			await page.getByLabel('Senha atual').fill(SENHA_DEV);
			podeTerTrocado = true;
			await page.getByRole('button', { name: /Salvar nova senha/i }).click();
			await expect(page.getByRole('heading', { name: 'Senha alterada' })).toBeVisible();
			await verificarSemOverflow(page, 'senha-alterada');

			await page.getByRole('button', { name: /^Sair$/i }).click();
			await expect(page).toHaveURL(/\/entrar/);
			await entrarComo(page, 'leticia@eagles.local', NOVA_SENHA);
			await expect(page).toHaveURL(/\/inicio/);

			erros.verificar();
		} finally {
			if (podeTerTrocado) await restaurarSenhaPadrao(page, 'leticia@eagles.local', NOVA_SENHA);
		}
	});
});

/**
 * Volta a senha padrão pela API, sem depender da tela: vale mesmo se a página
 * recarregou ou saiu da conta no meio do teste. Entra com a senha nova; se ela
 * não vale (401), a troca não chegou ao servidor e não há o que restaurar. As
 * conferências são `expect.soft` para não esconder o erro que parou o teste.
 */
async function restaurarSenhaPadrao(
	page: Page,
	identificador: string,
	senhaNova: string
): Promise<void> {
	const login = await page.request.post('/api/auth/login', {
		data: { identificador, senha: senhaNova }
	});
	if (login.status() === 401) return;
	expect.soft(login.status(), 'Entrar com a senha nova para restaurar a padrão').toBe(200);
	if (!login.ok()) return;
	if (process.env.E2E_CONTAR_LOGINS === '1') console.log(`[e2e] login real: ${identificador}`);

	const { token } = await login.json();
	const restaurada = await page.request.post('/api/conta/senha', {
		headers: { Authorization: `Bearer ${token}` },
		data: { senhaAtual: senhaNova, novaSenha: SENHA_DEV, desconectarOutros: false }
	});
	expect.soft(restaurada.status(), 'Voltar à senha padrão').toBe(200);
}
