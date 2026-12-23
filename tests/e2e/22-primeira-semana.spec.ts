import { expect, test, type Browser, type Page } from '@playwright/test';
import { autorizacao, entrarComo, idsDe, monitorarErros, verificarSemOverflow } from './helpers';

/** Cadastra um membro, com telefone e sem e-mail, e devolve o caminho do convite dele. */
async function convidar(lider: Page, nome: string, telefone: string) {
	const headers = await autorizacao(lider);
	const criada = await lider.request.post('/api/pessoas', {
		headers,
		data: { nome, telefone, estagio: 'membro' }
	});
	expect(criada.ok(), await criada.text()).toBe(true);
	const { id } = (await criada.json()).pessoa;
	const convite = await lider.request.post(`/api/pessoas/${id}/convite`, { headers, data: {} });
	expect(convite.ok(), await convite.text()).toBe(true);
	return { id, convite: new URL((await convite.json()).url).pathname };
}

/** O celular de alguém: nada guardado, e nenhum erro inesperado até fechar. */
async function abrirCelular(browser: Browser) {
	const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } });
	const tela = await contexto.newPage();
	const erros = monitorarErros(tela);
	return {
		tela,
		fechar: async () => {
			// Fora o corte de rede que o próprio teste faz.
			expect(erros.consoleErrors.filter((e) => !/ERR_FAILED/.test(e))).toEqual([]);
			expect(erros.pageErrors).toEqual([]);
			expect(erros.serverErrors).toEqual([]);
			await contexto.close();
		}
	};
}

test.describe('E2E 22 — Primeira semana', () => {
	test('esqueceu a senha: pede pelo telefone, cria outra pelo link e já entra', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const { id, convite } = await convidar(page, 'Ciclano Souza', '(91) 98877-1001');

		const celular = await abrirCelular(browser);
		let pessoa = celular.tela;

		// O convite: o telefone de entrar vai no mesmo formulário da senha, para o aparelho salvar os dois.
		await pessoa.goto(convite, { waitUntil: 'networkidle' });
		await expect(pessoa.getByRole('heading', { name: 'Oi, Ciclano!' })).toBeVisible();
		const usuario = () => pessoa.locator('form input[autocomplete="username"]');
		await expect(usuario()).toHaveValue('(91) 98877-1001');
		await expect(pessoa.getByLabel('Você entra com o telefone')).not.toBeEditable();
		await verificarSemOverflow(pessoa, 'convite');
		await pessoa.locator('#senha').fill('Primeira senha longa');
		await pessoa.locator('#confirmacao').fill('Primeira senha longa');
		await pessoa.getByRole('button', { name: 'Criar meu acesso' }).click();
		await pessoa.waitForURL(/\/inicio/);
		await pessoa.waitForLoadState('networkidle');
		await celular.fechar();

		// Outro dia, noutro aparelho, sem lembrar a senha.
		const outro = await abrirCelular(browser);
		pessoa = outro.tela;
		await pessoa.goto('/entrar', { waitUntil: 'networkidle' });
		await pessoa.locator('#identificador').fill('91988771001');
		await pessoa.getByRole('link', { name: 'Esqueci minha senha' }).click();
		await expect(pessoa.getByRole('heading', { name: 'Esqueci minha senha' })).toBeVisible();
		await expect(pessoa.getByLabel('E-mail ou telefone')).toHaveValue('91988771001');
		await verificarSemOverflow(pessoa, 'esqueci a senha');

		// Sem internet a tela avisa e deixa tentar de novo.
		await pessoa.route('**/api/auth/esqueci-senha', (rota) => rota.abort());
		await pessoa.getByRole('button', { name: 'Pedir o link' }).click();
		await expect(pessoa.getByRole('alert')).toContainText('Não foi possível conectar');
		await pessoa.unroute('**/api/auth/esqueci-senha');
		await pessoa.getByRole('button', { name: 'Pedir o link' }).click();
		await expect(pessoa.getByRole('heading', { name: 'Pedido enviado' })).toBeFocused();
		await verificarSemOverflow(pessoa, 'pedido enviado');

		// O app não tem como enviar aqui: o pedido fica com a liderança.
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		const administracao = page.getByRole('link', { name: /^Administração/ });
		await expect(administracao).toContainText('1 pendente');
		await page.getByRole('link', { name: /Pedidos de senha/ }).click();
		const painel = page.locator(`#painel-${id}`);
		const dispensar = painel.getByRole('button', { name: 'Dispensar pedido' });
		await expect(dispensar).toBeVisible();
		await verificarSemOverflow(page, 'pedido de senha');
		await painel.getByRole('button', { name: 'Gerar link de nova senha' }).click();
		// Resolvido o pedido, a conta fica na tela, com o link para mandar.
		const link = new URL(await painel.locator('code').innerText());
		await expect(dispensar).toHaveCount(0);
		await expect(administracao).not.toContainText('pendente');

		await pessoa.goto(link.pathname + link.search, { waitUntil: 'networkidle' });
		await expect(pessoa.getByRole('heading', { name: 'Oi, Ciclano!' })).toBeVisible();
		await expect(usuario()).toHaveValue('(91) 98877-1001');
		expect(pessoa.url()).not.toContain('token=');
		await verificarSemOverflow(pessoa, 'nova senha');
		await pessoa.locator('#senha').fill('Segunda senha longa');
		await pessoa.locator('#confirmacao').fill('Segunda senha longa');
		await pessoa.getByRole('button', { name: 'Salvar e entrar' }).click();
		await pessoa.waitForURL(/\/inicio/);
		await expect(pessoa.getByRole('heading', { name: /Ciclano/ })).toBeVisible();

		// O mesmo link, de novo: diz que não vale e leva a pedir outro.
		await pessoa.goto(link.pathname + link.search, { waitUntil: 'networkidle' });
		await expect(pessoa.getByRole('heading', { name: 'Este link não vale mais' })).toBeVisible();
		await verificarSemOverflow(pessoa, 'link vencido');
		await pessoa.getByRole('link', { name: 'Pedir outro link' }).click();
		await expect(pessoa.getByLabel('E-mail ou telefone')).toBeVisible();

		await outro.fechar();
	});

	test('aviso tocado com a Administração já aberta abre a conta da pessoa', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const [joao] = await idsDe(page, ['João Vitor Cavalcanti']);
		await page.goto('/admin', { waitUntil: 'networkidle' });
		await page.getByRole('tab', { name: 'Auditoria' }).click();

		// O que o service worker manda à janela aberta quando a pessoa toca no aviso.
		await page.evaluate(
			(href) =>
				navigator.serviceWorker.dispatchEvent(
					new MessageEvent('message', { data: { type: 'EAGLES_NAVIGATE', href } })
				),
			`/admin?aba=contas&pessoa=${joao}`
		);
		await expect(page.locator(`#painel-${joao}`).getByText('Entra com')).toBeVisible();
	});
});
