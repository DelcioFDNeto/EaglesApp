import { expect, test, type Browser, type Page } from '@playwright/test';
import {
	antesDosOutros,
	aparelhosComAlertas,
	autorizacao,
	cancelarPelaApi,
	configurarAlertas,
	convidarAInstalar,
	criarPelaApi,
	definirNotificacoes,
	entrarComo,
	idsDe,
	monitorarErros,
	perguntasDeInstalar,
	pngDeTeste,
	simularAlertas,
	verificarSemOverflow
} from './helpers';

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

/**
 * O celular de alguém: nada guardado, e nenhum erro inesperado até fechar. Com `alertas`, o navegador
 * dele recebe alertas, com esse nome.
 */
async function abrirCelular(browser: Browser, alertas?: string) {
	const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } });
	if (alertas) await simularAlertas(contexto, alertas);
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

/** Cria a senha na tela do convite, que já está aberta, e entra. */
async function aceitarConvite(tela: Page) {
	await tela.locator('#senha').fill('Primeira senha longa');
	await tela.locator('#confirmacao').fill('Primeira senha longa');
	await tela.getByRole('button', { name: 'Criar meu acesso' }).click();
	await tela.waitForURL(/\/inicio/);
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
		await aceitarConvite(pessoa);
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
		await pessoa.getByRole('button', { name: /Tentar de novo/ }).click();
		await expect(pessoa.getByRole('heading', { name: 'Esqueci minha senha' })).toBeFocused();
		await expect(pessoa.getByLabel('E-mail ou telefone')).toHaveValue('91988771001');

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

	test('quem chega vai do convite ao último dos primeiros passos', async ({
		page: master,
		browser
	}) => {
		await entrarComo(master, 'dev@eagles.local');
		await configurarAlertas(master);
		const id = await criarPelaApi(master, {
			title: 'Encontro da chegada (E2E)',
			startsAt: await antesDosOutros(master)
		});
		const { convite } = await convidar(master, 'Beltrana Lima', '(91) 98877-1002');

		const { tela, fechar } = await abrirCelular(browser, 'celular-da-beltrana');
		await tela.goto(convite, { waitUntil: 'networkidle' });
		await convidarAInstalar(tela, 'accepted');
		await aceitarConvite(tela);
		const cartao = tela.getByRole('region', { name: 'Primeiros passos' });
		await expect(cartao.getByText('Acesso criado, Beltrana.')).toBeVisible();
		await expect(cartao.getByText('0 de 4')).toBeVisible();
		await expect(tela.getByText('Acesso criado')).toHaveCount(1);
		// Sem subgrupo, frequência nem contribuição, não há o que resumir.
		await expect(tela.getByRole('heading', { name: 'Seu resumo' })).toHaveCount(0);
		await verificarSemOverflow(tela, 'primeiros passos');

		await cartao.getByRole('button', { name: /Dizer se vai/ }).click();
		const vou = tela
			.getByRole('region', { name: 'Encontro da chegada (E2E)' })
			.getByRole('button', { name: 'Vou', exact: true });
		await expect(vou).toBeFocused();
		await vou.click();
		await expect(cartao.getByText('1 de 4')).toBeVisible();

		const foto = cartao.getByLabel('Colocar sua foto');
		await foto.setInputFiles({
			name: 'eu.pdf',
			mimeType: 'application/pdf',
			buffer: Buffer.from('%PDF')
		});
		await expect(cartao.getByRole('alert')).toContainText('Escolha uma imagem');
		await verificarSemOverflow(tela, 'primeiros passos com erro');
		await foto.setInputFiles({
			name: 'eu.png',
			mimeType: 'image/png',
			buffer: await pngDeTeste()
		});
		await expect(cartao.getByText('2 de 4')).toBeVisible();
		await expect(cartao.getByRole('alert')).toHaveCount(0);
		await expect(cartao.getByRole('img', { name: 'Foto de Beltrana' })).toBeVisible();

		await cartao.getByRole('button', { name: /Instalar o Eagles/ }).click();
		await expect(cartao.getByText('3 de 4')).toBeVisible();
		await expect(cartao.getByRole('heading', { name: 'Primeiros passos' })).toBeFocused();
		expect(await perguntasDeInstalar(tela)).toBe(1);
		// O cartão já oferece os alertas: a oferta de depois do "Vou" não repete.
		await expect(tela.getByRole('button', { name: 'Ativar alertas' })).toHaveCount(0);

		await cartao.getByRole('button', { name: /Receber os lembretes/ }).click();
		await expect(tela.getByText('Primeiros passos completos.')).toBeFocused();
		await expect(cartao).toHaveCount(0);
		expect(await aparelhosComAlertas(tela)).toEqual(['celular-da-beltrana']);
		// Na fila, depois da "Presença confirmada".
		await expect(tela.getByText('Tudo pronto')).toBeVisible({ timeout: 10_000 });

		await tela.reload({ waitUntil: 'networkidle' });
		await expect(tela.getByRole('heading', { name: 'Encontro da chegada (E2E)' })).toBeVisible();
		await expect(cartao).toHaveCount(0);

		await fechar();
		await cancelarPelaApi(master, id);
		await definirNotificacoes(master, false);
	});

	test('quem chega faz o tour rápido, e "Agora não" guarda o cartão de vez', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const { convite } = await convidar(page, 'Beltrano Dias', '(91) 98877-1003');

		const { tela, fechar } = await abrirCelular(browser);
		await tela.goto(convite, { waitUntil: 'networkidle' });
		await aceitarConvite(tela);
		const cartao = tela.getByRole('region', { name: 'Primeiros passos' });
		await cartao.getByRole('button', { name: 'Tour rápido' }).click();
		const parada = (titulo: string) =>
			tela.getByRole('dialog', { name: `Tour guiado: ${titulo}`, exact: true });
		await expect(parada('Sua central dos Eagles').getByText('1 de 5')).toBeVisible();
		for (const titulo of [
			'Sua central dos Eagles',
			'Menu completo de módulos',
			'Agenda de encontros e PGs',
			'Central de notificações'
		]) {
			await parada(titulo).getByRole('button', { name: 'Próximo' }).click();
		}
		const ultima = parada('Seu perfil e cartão Eagles');
		await expect(ultima.getByText(/O tour completo, com todos os módulos/)).toBeVisible();
		await ultima.getByRole('button', { name: 'Concluir tour' }).click();

		// De volta ao Início, o cartão continua lá, e o tour completo ainda está por fazer.
		await expect(tela).toHaveURL(/\/inicio$/);
		await expect(cartao).toBeVisible();
		await expect(cartao.getByText('Acesso criado')).toHaveCount(0);
		await expect(tela.getByRole('button', { name: /^Fazer tour guiado/ })).toBeVisible();

		await cartao.getByRole('button', { name: 'Agora não' }).click();
		await expect(
			tela.getByText('Tudo bem. Quando quiser, coloque a foto no seu perfil.')
		).toBeFocused();
		await tela.reload({ waitUntil: 'networkidle' });
		await expect(tela.getByRole('heading', { name: /Beltrano/ })).toBeVisible();
		await expect(cartao).toHaveCount(0);

		await fechar();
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
