import { expect, test, type Locator, type Page } from '@playwright/test';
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
const COMPUTADOR = { width: 1280, height: 800 };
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

async function idsDe(page: Page, nomes: string[]): Promise<string[]> {
	const headers = await autorizacao(page);
	const { pessoas } = await (await page.request.get('/api/pessoas', { headers })).json();
	return nomes.map((nome) => pessoas.find((p: { nome: string }) => p.nome === nome).id);
}

/**
 * Início para um encontro ser o próximo de todo mundo: antes de qualquer outro já marcado. Depois
 * do login de quem lidera, que vê todos.
 */
async function antesDosOutros(page: Page): Promise<string> {
	const headers = await autorizacao(page);
	const { proximoEvento } = await (await page.request.get('/api/inicio', { headers })).json();
	const agora = Date.now();
	const outro = proximoEvento ? new Date(proximoEvento.startsAt).getTime() : Infinity;
	return new Date(Math.min(agora + 40 * 60_000, (agora + outro) / 2)).toISOString();
}

async function cancelarPelaApi(page: Page, id: string): Promise<void> {
	const cancelado = await page.request.patch(`/api/eventos/${id}`, {
		headers: await autorizacao(page),
		data: { status: 'cancelled' }
	});
	expect(cancelado.ok()).toBe(true);
}

/** Liga ou desliga as notificações da equipe, que nascem desligadas. */
async function definirNotificacoes(page: Page, enabled: boolean): Promise<void> {
	const salvo = await page.request.put('/api/admin/flags', {
		headers: await autorizacao(page),
		data: { key: 'notificacoes_ativas', enabled }
	});
	expect(salvo.ok(), await salvo.text()).toBe(true);
}

/** O texto que o link do WhatsApp leva pronto. */
async function recadoDo(link: Locator): Promise<string> {
	return new URL((await link.getAttribute('href'))!).searchParams.get('text')!;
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
		// O Início mostra o encontro mais próximo.
		const id = await criarPelaApi(page, {
			title: 'Encontro de agora há pouco (E2E)',
			startsAt: await antesDosOutros(page)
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
		const id = await criarPelaApi(page, {
			title: 'Encontro com respostas (E2E)',
			startsAt: daquiADias(6, 19, 0).toISOString(),
			audience: {
				scope: 'people',
				personIds: await idsDe(page, ['João Vitor Cavalcanti', 'Rafael Monteiro'])
			}
		});
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		const secao = page.getByRole('region', { name: 'Quem falta responder' });
		const noGrupo = secao.getByRole('link', { name: 'Lembrar no WhatsApp' });

		// Ao grupo, só quantas faltam e o link: nenhum nome.
		await expect(secao.getByText('2 pessoas')).toBeVisible();
		expect(await recadoDo(noGrupo)).toContain('Ainda faltam 2 respostas para *Encontro com');
		expect(await recadoDo(noGrupo)).toContain(`Responda por aqui: ${page.url()}`);
		expect(await recadoDo(noGrupo)).not.toMatch(/João|Rafael/);
		await verificarSemOverflow(page, 'quem falta responder');

		// Rafael ainda não criou a senha: o recado não leva um link que não abre para ele.
		const rafael = secao.getByRole('listitem').filter({ hasText: 'Rafael Monteiro' });
		await expect(rafael.getByText('Sem acesso ao app')).toBeVisible();
		const chamar = rafael.getByRole('link', { name: 'Chamar Rafael Monteiro no WhatsApp' });
		expect(await chamar.getAttribute('href')).toContain('https://wa.me/5591988880001?');
		expect(await recadoDo(chamar)).toMatch(/^Oi, Rafael! Você vai participar de/);
		expect(await recadoDo(chamar)).not.toContain('http');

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
		expect(await recadoDo(noGrupo)).toContain('Ainda falta 1 resposta');
		erros.verificar();
	});

	test('cancelar deixa o recado do grupo pronto', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize(CELULAR);
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro cancelado (E2E)',
			startsAt: await antesDosOutros(page),
			location: 'Rua Exemplo, 100'
		});
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		// No computador, a lateral mostra o próximo encontro.
		const proximo = page.getByRole('link', { name: 'Próximo encontro: Encontro cancelado (E2E)' });
		await page.setViewportSize(COMPUTADOR);
		await expect(proximo).toBeVisible();
		await page.setViewportSize(CELULAR);
		await page.getByRole('button', { name: 'Cancelar evento' }).click();
		const caixa = page.getByRole('group', { name: 'Cancelar este evento?' });
		// Com as notificações desligadas, a tela não promete aviso.
		await expect(caixa.getByText('O app avisa as pessoas.')).toHaveCount(0);
		await caixa.getByLabel('Motivo (opcional, aparece para todos)').fill('chuva forte');
		await caixa.getByRole('button', { name: 'Cancelar evento' }).click();

		// O cartão recebe o foco: aparece mesmo para quem estava mais abaixo na página.
		const cartao = page.getByRole('region', { name: 'Avise o grupo' });
		await expect(cartao.getByRole('heading')).toBeFocused();
		await expect(cartao).toBeInViewport({ ratio: 1 });
		await expect(cartao.getByText('as notificações estão desligadas')).toBeVisible();
		await expect(cartao.getByText('Motivo: chuva forte.')).toBeVisible();
		const recado = await recadoDo(cartao.getByRole('link', { name: 'Enviar no WhatsApp' }));
		expect(recado).toContain('O encontro *Encontro cancelado (E2E)* foi cancelado.');
		expect(recado).toContain('Motivo: chuva forte.');
		expect(recado).not.toContain('Confirme sua presença');
		await verificarSemOverflow(page, 'avise o grupo');

		await cartao.getByRole('button', { name: 'Fechar' }).click();
		await expect(cartao).toHaveCount(0);

		// Cancelado, deixa de ser o próximo, sem precisar passar pelo Início.
		await page.setViewportSize(COMPUTADOR);
		await expect(page.getByRole('link', { name: 'Eventos', exact: true }).first()).toBeVisible();
		await expect(proximo).toHaveCount(0);
		erros.verificar();
	});

	test('mudar o local: a tela diz que avisa, o app avisa e o recado sai pronto', async ({
		page,
		browser
	}) => {
		const erros = monitorarErros(page);
		await page.setViewportSize(CELULAR);
		await entrarComo(page, 'ana@eagles.local');
		await definirNotificacoes(page, true);
		try {
			const id = await criarPelaApi(page, {
				title: 'Encontro que muda (E2E)',
				startsAt: daquiADias(6, 19, 0).toISOString(),
				location: 'Rua Exemplo, 100',
				audience: { scope: 'people', personIds: await idsDe(page, ['João Vitor Cavalcanti']) }
			});
			await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
			const endereco = page.url();
			await page.getByRole('link', { name: 'Editar', exact: true }).click();

			// Só o que interessa a quem vai: a descrição muda sem avisar ninguém.
			const dica = page.getByText('Ao salvar, o app avisa as pessoas da mudança.');
			await page.locator('#descricao').fill('Tragam a Bíblia.');
			await expect(dica).toHaveCount(0);
			await page.locator('#local').fill('Rua Nova, 20');
			await expect(dica).toBeVisible();
			await page.getByRole('button', { name: 'Salvar alterações' }).click();
			await page.waitForURL(endereco, ESPERA);

			const cartao = page.getByRole('region', { name: 'Avise o grupo' });
			await expect(cartao.getByText('O app avisou 1 pessoa.')).toBeVisible();
			const recado = await recadoDo(cartao.getByRole('link', { name: 'Enviar no WhatsApp' }));
			expect(recado).toContain('O encontro *Encontro que muda (E2E)* mudou de lugar.');
			expect(recado).toContain('📍 Local: Rua Nova, 20 (era Rua Exemplo, 100)');
			expect(recado).toContain(`✅ Confirme sua presença: ${endereco}`);

			// Vale para esta visita: voltar pelo histórico não reabre um recado que pode estar velho.
			await page.getByRole('link', { name: 'Duplicar' }).click();
			await expect(page.getByRole('heading', { name: 'Duplicar evento' })).toBeVisible();
			await page.goBack();
			await expect(
				page.getByRole('heading', { name: /Encontro que muda/, level: 1 })
			).toBeVisible();
			await expect(cartao).toHaveCount(0);

			// Antes de cancelar, a tela também diz.
			await page.getByRole('button', { name: 'Cancelar evento' }).click();
			await expect(page.getByText('O app avisa as pessoas.')).toBeVisible();
			await page
				.getByRole('group', { name: 'Cancelar este evento?' })
				.getByRole('button', { name: 'Cancelar evento' })
				.click();
			await expect(cartao.getByText('foi cancelado.')).toBeVisible();

			// Outra mudança com o recado aberto: o novo toma o lugar e recebe o foco.
			await page.getByText('Ao reativar, o app avisa as pessoas.').waitFor();
			await page.getByRole('button', { name: 'Reativar evento' }).click();
			await expect(cartao.getByText('vai acontecer.')).toBeVisible();
			await expect(cartao.getByRole('heading')).toBeFocused();

			const outro = await browser.newContext({ viewport: CELULAR });
			const membro = await outro.newPage();
			await entrarComo(membro, 'joao@eagles.local');
			await membro.goto('/notificacoes', { waitUntil: 'networkidle' });
			for (const aviso of ['Mudou de lugar', 'Foi cancelado', 'Vai acontecer']) {
				await expect(membro.getByText(`${aviso}: Encontro que muda (E2E)`)).toBeVisible();
			}
			await expect(membro.getByText('Local: Rua Nova, 20 (era Rua Exemplo, 100).')).toBeVisible();
			await outro.close();
		} finally {
			await definirNotificacoes(page, false);
		}
		erros.verificar();
	});
});
