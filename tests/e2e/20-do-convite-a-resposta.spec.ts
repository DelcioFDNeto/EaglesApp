import { expect, test, type Page } from '@playwright/test';
import {
	criarEvento,
	daquiADias,
	entrarComo,
	monitorarErros,
	SENHA_DEV,
	verificarSemOverflow
} from './helpers';

const CELULAR = { width: 390, height: 844 };
const ESPERA = { timeout: 15_000 };

/** Preenche a entrada que já está aberta, sem passar pelo `/entrar` limpo do `entrarComo`. */
async function preencherEntrada(page: Page, identificador: string): Promise<void> {
	await page.locator('#identificador').fill(identificador);
	await page.locator('#senha').fill(SENHA_DEV);
	await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

test.describe('E2E 20 — Do convite à resposta', () => {
	test('o convite leva ao encontro, sem o código do check-in', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize(CELULAR);
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'PG do link (E2E)', daquiADias(5, 19, 0));
		const endereco = page.url();
		const linha = `✅ Confirme sua presença: ${endereco}`;

		const secao = page.getByRole('region', { name: 'Convite', exact: true });
		const campo = secao.getByLabel('Texto do convite');
		const incluir = secao.getByRole('button', { name: 'Incluir o link' });
		const ultimaLinha = async () => (await campo.inputValue()).split('\n').at(-1);
		expect(await ultimaLinha()).toBe(linha);
		await expect(incluir).toHaveCount(0);

		// Um texto próprio que não diz onde responder: o app oferece a linha.
		await campo.fill('Venham todos!');
		await expect(secao.getByText('Este texto não diz onde confirmar presença.')).toBeVisible();
		await verificarSemOverflow(page, 'convite sem o link');
		await incluir.click();
		await expect(campo).toHaveValue(`Venham todos!\n${linha}`);
		await expect(incluir).toHaveCount(0);

		// Aberta pelo QR de check-in, a página não espalha o código dele no convite.
		await page.goto(`${endereco}?checkin=eagles-checkin-teste`, { waitUntil: 'networkidle' });
		expect(await ultimaLinha()).toBe(linha);

		erros.verificar();
	});

	test('o link aberto sem sessão volta ao encontro depois do login', async ({ page, browser }) => {
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'Encontro do link (E2E)', daquiADias(6, 19, 30));
		const doConvite = `${page.url()}?checkin=eagles-checkin-teste`;
		const titulo = { name: 'Encontro do link (E2E)', level: 1 };

		// Quem recebeu o convite no celular e ainda não tinha entrado.
		const celular = await browser.newContext({ viewport: CELULAR, serviceWorkers: 'block' });
		const convidado = await celular.newPage();
		const erros = monitorarErros(convidado, { permitir401Console: true });
		await convidado.goto(doConvite);
		await convidado.waitForURL(/\/entrar\?destino=/, ESPERA);
		await expect(convidado.getByText('para abrir o encontro.')).toBeVisible();
		await preencherEntrada(convidado, 'joao@eagles.local');
		await convidado.waitForURL(doConvite, ESPERA);
		await expect(convidado.getByRole('heading', titulo)).toBeVisible();

		// Com senha provisória, a senha nova vem antes, e o encontro logo depois.
		const comSenhaProvisoria = (caminho: string) =>
			convidado.route(caminho, async (rota) => {
				const resposta = await rota.fetch();
				const corpo = await resposta.json();
				await rota.fulfill({ response: resposta, json: { ...corpo, trocarSenha: true } });
			});
		const criarSenhaEVoltar = async () => {
			await convidado.waitForURL(/\/conta\/senha\?destino=/, ESPERA);
			await convidado.locator('#senha-nova').fill('Coragem-para-voar-7');
			await convidado.locator('#senha-confirmar').fill('Coragem-para-voar-7');
			await convidado.getByRole('button', { name: 'Criar minha senha' }).click();
			await convidado.waitForURL(doConvite, ESPERA);
			await expect(convidado.getByRole('heading', titulo)).toBeVisible();
		};
		await convidado.route('**/api/conta/senha', (rota) =>
			rota.fulfill({
				json:
					rota.request().method() === 'GET'
						? { trocaObrigatoria: true, exigeSenhaAtual: false, alteradaEm: null }
						: { ok: true, mensagem: 'Senha criada.' }
			})
		);

		// Quem já entrou e deixou a senha nova para depois:
		await comSenhaProvisoria('**/api/inicio');
		await convidado.goto(doConvite);
		await criarSenhaEVoltar();

		// Quem entra agora:
		await comSenhaProvisoria('**/api/auth/login');
		await convidado.evaluate(() => localStorage.removeItem('eagles_token'));
		await convidado.goto(doConvite);
		await convidado.waitForURL(/\/entrar\?destino=/, ESPERA);
		await preencherEntrada(convidado, 'joao@eagles.local');
		await criarSenhaEVoltar();

		erros.verificar();
		await celular.close();
	});
});
