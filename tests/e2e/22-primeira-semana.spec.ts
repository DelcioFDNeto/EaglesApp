import { expect, test, type Page } from '@playwright/test';
import { autorizacao, entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

const CELULAR = { width: 390, height: 844 };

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

test.describe('E2E 22 — Primeira semana', () => {
	test('esqueceu a senha: pede pelo telefone, cria outra pelo link e já entra', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const { id, convite } = await convidar(page, 'Ciclano Souza', '(91) 98877-1001');

		const celular = await browser.newContext({ viewport: CELULAR });
		const pessoa = await celular.newPage();
		const erros = monitorarErros(pessoa);

		// O convite: o telefone de entrar vai no mesmo formulário da senha, para o aparelho salvar os dois.
		await pessoa.goto(convite, { waitUntil: 'networkidle' });
		await expect(pessoa.getByRole('heading', { name: 'Oi, Ciclano!' })).toBeVisible();
		const usuario = pessoa.locator('form input[autocomplete="username"]');
		await expect(usuario).toHaveValue('(91) 98877-1001');
		await expect(pessoa.getByLabel('Você entra com o telefone')).not.toBeEditable();
		await verificarSemOverflow(pessoa, 'convite');
		await pessoa.locator('#senha').fill('Primeira senha longa');
		await pessoa.locator('#confirmacao').fill('Primeira senha longa');
		await pessoa.getByRole('button', { name: 'Criar meu acesso' }).click();
		await pessoa.waitForURL(/\/inicio/);
		await pessoa.waitForLoadState('networkidle');

		// Outro dia, noutro aparelho, sem lembrar a senha.
		await pessoa.evaluate(() => localStorage.clear());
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

		const emitido = await page.request.post(`/api/admin/contas/${id}`, {
			headers: await autorizacao(page),
			data: { acao: 'link_senha' }
		});
		expect(emitido.ok(), await emitido.text()).toBe(true);
		const link = new URL((await emitido.json()).link);

		await pessoa.goto(link.pathname + link.search, { waitUntil: 'networkidle' });
		await expect(pessoa.getByRole('heading', { name: 'Oi, Ciclano!' })).toBeVisible();
		await expect(usuario).toHaveValue('(91) 98877-1001');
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

		const semRede = erros.consoleErrors.filter((e) => !/ERR_FAILED/.test(e));
		expect(semRede).toEqual([]);
		expect(erros.pageErrors).toEqual([]);
		expect(erros.serverErrors).toEqual([]);
		await celular.close();
	});
});
