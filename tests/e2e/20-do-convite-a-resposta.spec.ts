import { expect, test, type Page } from '@playwright/test';
import {
	autorizacao,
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

/** Cria pela API um encontro que o formulário não faria tão direto, e devolve o identificador. */
async function criarPelaApi(page: Page, dados: Record<string, unknown>): Promise<string> {
	const headers = await autorizacao(page);
	const { tipos } = await (await page.request.get('/api/eventos/opcoes', { headers })).json();
	const criado = await page.request.post('/api/eventos', {
		headers,
		data: { eventTypeId: tipos[0].id, ...dados }
	});
	expect(criado.ok(), await criado.text()).toBe(true);
	return (await criado.json()).evento.id;
}

async function cancelarPelaApi(page: Page, id: string): Promise<void> {
	const cancelado = await page.request.patch(`/api/eventos/${id}`, {
		headers: await autorizacao(page),
		data: { status: 'cancelled' }
	});
	expect(cancelado.ok()).toBe(true);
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

	test('responder no Início, sem abrir o encontro', async ({ page, browser }) => {
		await entrarComo(page, 'ana@eagles.local');
		// O Início mostra o encontro mais próximo: este começa antes de qualquer outro da suíte.
		const id = await criarPelaApi(page, {
			title: 'Encontro de agora há pouco (E2E)',
			startsAt: new Date(Date.now() + 40 * 60_000).toISOString()
		});

		const celular = await browser.newContext({ viewport: CELULAR });
		const membro = await celular.newPage();
		const erros = monitorarErros(membro);
		await entrarComo(membro, 'joao@eagles.local');
		const cartao = membro.getByRole('region', { name: 'Encontro de agora há pouco (E2E)' });
		const vou = cartao.getByRole('button', { name: 'Vou', exact: true });
		const naoVou = cartao.getByRole('button', { name: 'Não vou', exact: true });
		const mudar = cartao.getByRole('button', { name: 'Mudar resposta' });
		await expect(naoVou).toBeVisible();
		await expect(cartao.getByRole('link', { name: 'Outras respostas' })).toHaveAttribute(
			'href',
			`/eventos/${id}`
		);
		await verificarSemOverflow(membro, 'inicio com a pergunta');

		await vou.click();
		await expect(cartao.getByText('Você vai', { exact: true })).toBeVisible();
		await expect(vou).toHaveCount(0);
		await expect(mudar).toBeFocused();
		await expect(membro.locator('.conquista', { hasText: 'Presença confirmada' })).toBeVisible();
		await expect(membro).toHaveURL(/\/inicio$/);
		await verificarSemOverflow(membro, 'inicio com a resposta');

		// A resposta é do servidor: continua lá ao reabrir, e dá para mudar de ideia ali mesmo.
		await membro.reload({ waitUntil: 'networkidle' });
		await expect(cartao.getByText('Você vai', { exact: true })).toBeVisible();
		await mudar.click();
		await cartao.getByRole('button', { name: 'Cancelar' }).click();
		await expect(cartao.getByText('Você vai', { exact: true })).toBeVisible();
		await mudar.click();
		await naoVou.click();
		await expect(cartao.getByText('Você não vai', { exact: true })).toBeVisible();
		await cartao.getByRole('link', { name: 'Ver encontro' }).click();
		await expect(membro.locator('.rsvp-confirmado')).toContainText('Não vou');
		erros.verificar();

		// Sem internet, a resposta anterior fica e a tela diz que nada foi enviado.
		await membro.goto('/inicio', { waitUntil: 'networkidle' });
		await mudar.click();
		await celular.setOffline(true);
		await vou.click();
		await expect(cartao.getByRole('alert')).toHaveText(
			'Sem conexão. Sua resposta não foi enviada; tente de novo.'
		);
		await cartao.getByRole('button', { name: 'Cancelar' }).click();
		await expect(cartao.getByText('Você não vai', { exact: true })).toBeVisible();

		await celular.close();
		await cancelarPelaApi(page, id);
	});

	test('editar o encontro mantém o que conta como "vou"', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro com lista de espera (E2E)',
			startsAt: daquiADias(20, 19, 0).toISOString(),
			rsvpOptions: [
				{ key: 'confirmado', label: 'Confirmado', confirma: true },
				{ key: 'lista_de_espera', label: 'Lista de espera', confirma: false }
			]
		});
		await page.goto(`/eventos/${id}/editar`, { waitUntil: 'networkidle' });
		const espera = page.locator('.opcao', { has: page.locator('#opcao-1') });
		await expect(espera.getByLabel('Conta como “vou”')).not.toBeChecked();
		erros.verificar();
	});

	test('quem falta responder: a lista e o recado prontos', async ({ page, browser }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize(CELULAR);
		await entrarComo(page, 'ana@eagles.local');
		const { pessoas } = await (
			await page.request.get('/api/pessoas', { headers: await autorizacao(page) })
		).json();
		const idDe = (nome: string) => pessoas.find((p: { nome: string }) => p.nome === nome).id;
		const id = await criarPelaApi(page, {
			title: 'Encontro com respostas (E2E)',
			startsAt: daquiADias(6, 19, 0).toISOString(),
			audience: {
				scope: 'people',
				personIds: [idDe('João Vitor Cavalcanti'), idDe('Rafael Monteiro')]
			}
		});
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		const secao = page.getByRole('region', { name: 'Quem falta responder' });
		const noGrupo = secao.getByRole('link', { name: 'Lembrar no WhatsApp' });
		const recado = async (link: typeof noGrupo) =>
			new URL((await link.getAttribute('href'))!).searchParams.get('text');

		// Ao grupo, só quantas faltam e o link: nenhum nome.
		await expect(secao.getByText('2 pessoas')).toBeVisible();
		expect(await recado(noGrupo)).toContain('Ainda faltam 2 respostas para *Encontro com');
		expect(await recado(noGrupo)).toContain(`Responda por aqui: ${page.url()}`);
		expect(await recado(noGrupo)).not.toMatch(/João|Rafael/);
		await verificarSemOverflow(page, 'quem falta responder');

		// Rafael ainda não criou a senha: o recado não leva um link que não abre para ele.
		const rafael = secao.getByRole('listitem').filter({ hasText: 'Rafael Monteiro' });
		await expect(rafael.getByText('Sem acesso ao app')).toBeVisible();
		const chamar = rafael.getByRole('link', { name: 'Chamar Rafael Monteiro no WhatsApp' });
		expect(await chamar.getAttribute('href')).toContain('https://wa.me/5591988880001?');
		expect(await recado(chamar)).toMatch(/^Oi, Rafael! Você vai participar de/);
		expect(await recado(chamar)).not.toContain('http');

		// Quem não organiza não vê a lista; respondendo, sai dela.
		const outro = await browser.newContext({ viewport: CELULAR });
		const membro = await outro.newPage();
		await entrarComo(membro, 'joao@eagles.local');
		await membro.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		await expect(membro.getByRole('heading', { name: 'Quem respondeu' })).toBeVisible();
		await expect(membro.getByRole('heading', { name: 'Quem falta responder' })).toHaveCount(0);
		const resposta = await membro.request.post(`/api/eventos/${id}/inscricoes`, {
			headers: await autorizacao(membro),
			data: { option: 'confirmado' }
		});
		expect(resposta.ok()).toBe(true);
		await outro.close();

		await page.reload({ waitUntil: 'networkidle' });
		await expect(secao.getByText('1 pessoa', { exact: true })).toBeVisible();
		await expect(secao.getByText('João Vitor Cavalcanti')).toHaveCount(0);
		expect(await recado(noGrupo)).toContain('Ainda falta 1 resposta');
		erros.verificar();
	});
});
