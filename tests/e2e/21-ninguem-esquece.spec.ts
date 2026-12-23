import { devices, expect, test, type Page } from '@playwright/test';
import {
	antesDosOutros,
	aparelhosComAlertas,
	autorizacao,
	cancelarPelaApi,
	configurarAlertas,
	convidarAInstalar,
	criarPelaApi,
	daquiADias,
	definirNotificacoes,
	entrarComo,
	idsDe,
	monitorarErros,
	perguntasDeInstalar,
	preencherEntrada,
	simularAlertas,
	verificarSemOverflow
} from './helpers';

const CELULAR = { width: 390, height: 844 };
const JOAO = 'João Vitor Cavalcanti';

/** Coloca a pessoa na escala do encontro e devolve o nome da função. */
async function escalar(page: Page, eventoId: string, nome: string): Promise<string> {
	const headers = await autorizacao(page);
	const { responsabilidades } = await (
		await page.request.get('/api/responsabilidades', { headers })
	).json();
	const [personId] = await idsDe(page, [nome]);
	const criada = await page.request.post('/api/escalas', {
		headers,
		data: { eventoId, responsabilidadeId: responsabilidades[0].id, personId }
	});
	expect(criada.ok(), await criada.text()).toBe(true);
	return responsabilidades[0].nome;
}

/** Entra com uma sessão só deste aparelho. */
async function entrarNoAparelho(tela: Page, email: string): Promise<void> {
	await tela.goto('/entrar', { waitUntil: 'networkidle' });
	await preencherEntrada(tela, email);
	await tela.waitForURL(/\/inicio/);
}

test.describe('E2E 21 — Ninguém esquece', () => {
	test('"Não posso" no Início: a liderança vê o motivo e troca', async ({ page, browser }) => {
		await page.setViewportSize(CELULAR);
		await entrarComo(page, 'ana@eagles.local');
		// O Início mostra o encontro mais próximo.
		const id = await criarPelaApi(page, {
			title: 'Encontro com escala (E2E)',
			startsAt: await antesDosOutros(page)
		});
		const funcao = await escalar(page, id, JOAO);

		const celular = await browser.newContext({ viewport: CELULAR });
		const membro = await celular.newPage();
		const errosDoMembro = monitorarErros(membro);
		await entrarComo(membro, 'joao@eagles.local');
		const cartao = membro.getByRole('region', { name: 'Encontro com escala (E2E)' });
		const minha = cartao.getByRole('group', { name: `Sua função: ${funcao}` });
		await expect(minha.getByRole('button', { name: 'Posso', exact: true })).toBeVisible();
		await verificarSemOverflow(membro, 'inicio com a função');

		await minha.getByRole('button', { name: 'Não posso' }).click();
		await expect(minha.getByText('Você avisou que não pode.')).toBeVisible();
		await expect(minha.getByRole('button', { name: 'Não posso' })).toHaveCount(0);
		const porQue = minha.getByRole('button', { name: 'Dizer por quê' });
		await expect(porQue).toBeFocused();
		await expect(membro.getByRole('link', { name: funcao }).getByText('Não posso')).toBeVisible();
		await porQue.click();
		const campo = minha.getByLabel('Por que você não pode? (opcional)');
		await expect(campo).toBeFocused();
		await campo.fill('Vou viajar');
		await verificarSemOverflow(membro, 'inicio com o motivo');
		await minha.getByRole('button', { name: 'Enviar', exact: true }).click();
		await expect(minha.getByText('Motivo: Vou viajar')).toBeVisible();
		errosDoMembro.verificar();

		// Quem cuida da escala: a pendência no Início leva ao encontro certo.
		const erros = monitorarErros(page);
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await page.getByRole('link', { name: /Escalas para trocar/ }).click();
		const item = page.getByRole('listitem').filter({ hasText: 'Motivo: Vou viajar' });
		await expect(item.getByText('Não pode', { exact: true })).toBeVisible();
		await expect(item.getByText(JOAO)).toBeVisible();
		await verificarSemOverflow(page, 'escala com quem não pode');
		await item.getByRole('button', { name: 'Trocar' }).click();
		await item.getByLabel('Substituir por').selectOption({ label: 'Bruno Henrique Lima' });
		await item.getByRole('button', { name: 'Salvar troca' }).click();
		await expect(item).toHaveCount(0);
		await expect(page.getByText('Sem resposta', { exact: true })).toBeVisible();
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await expect(page.getByRole('link', { name: /Escalas para trocar/ })).toHaveCount(0);
		erros.verificar();

		// A função saiu da pessoa.
		await membro.reload({ waitUntil: 'networkidle' });
		await expect(cartao.getByRole('button', { name: 'Vou', exact: true })).toBeVisible();
		await expect(minha).toHaveCount(0);
		await celular.close();
		await cancelarPelaApi(page, id);
	});

	test('"Não vou" ao encontro, mas a função eu consigo fazer', async ({ page, browser }) => {
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro da escala (E2E)',
			startsAt: daquiADias(8, 19, 0).toISOString()
		});
		const funcao = await escalar(page, id, JOAO);

		const celular = await browser.newContext({ viewport: CELULAR });
		const membro = await celular.newPage();
		const erros = monitorarErros(membro);
		await entrarComo(membro, 'joao@eagles.local');
		await membro.goto('/responsabilidades', { waitUntil: 'networkidle' });
		const item = membro.getByRole('listitem').filter({ hasText: 'Encontro da escala (E2E)' });
		await item.getByRole('button', { name: 'Posso', exact: true }).click();
		await expect(item.getByText('Você disse que pode.')).toBeVisible();
		await verificarSemOverflow(membro, 'minhas funções');

		// "Não vou" vale também para o que ele tinha aceitado.
		await item.getByRole('link', { name: 'Encontro da escala (E2E)' }).click();
		const minhas = membro.getByRole('region', { name: 'Suas funções neste encontro' });
		await expect(minhas.getByRole('group', { name: `Sua função: ${funcao}` })).toBeVisible();
		await expect(minhas.getByText('Você disse que pode.')).toBeVisible();
		await membro.locator('label.opcao-label', { hasText: 'Não vou' }).click();
		await membro.getByRole('button', { name: 'Confirmar participação' }).click();
		await expect(minhas.getByText('Você disse que não vai ao encontro')).toBeVisible();
		await verificarSemOverflow(membro, 'encontro com a função');
		await minhas.getByRole('button', { name: 'Consigo fazer mesmo assim' }).click();
		await expect(minhas.getByText('Você disse que pode.')).toBeVisible();
		await expect(minhas.getByRole('button', { name: 'Mudar resposta' })).toBeFocused();

		// Cancelado, some a pergunta.
		await cancelarPelaApi(page, id);
		await membro.reload({ waitUntil: 'networkidle' });
		await expect(membro.getByRole('heading', { name: 'Encontro da escala (E2E)' })).toBeVisible();
		await expect(minhas).toHaveCount(0);
		await membro.goto('/responsabilidades', { waitUntil: 'networkidle' });
		await expect(item.getByText('Cancelado', { exact: true })).toBeVisible();
		await expect(item.getByRole('button')).toHaveCount(0);
		erros.verificar();
		await celular.close();
	});

	test('Alertas: cada aparelho responde por si, e sair da conta desliga o dali', async ({
		page: master,
		browser
	}) => {
		await entrarComo(master, 'dev@eagles.local');
		await configurarAlertas(master);
		const abrir = async (nome: string) => {
			const aparelho = await browser.newContext({ viewport: CELULAR });
			await simularAlertas(aparelho, nome);
			const tela = await aparelho.newPage();
			await entrarNoAparelho(tela, 'joao@eagles.local');
			await tela.goto('/notificacoes', { waitUntil: 'networkidle' });
			return { tela, alertas: tela.getByRole('region', { name: 'Alertas neste aparelho' }) };
		};
		const ativar = { name: 'Ativar alertas neste aparelho' };

		const celular = await abrir('celular');
		const erros = monitorarErros(celular.tela);
		await celular.alertas.getByRole('button', ativar).click();
		await expect(celular.alertas.getByText('Ativo', { exact: true })).toBeVisible();
		await expect(celular.alertas.getByText(/outro aparelho/)).toHaveCount(0);
		await verificarSemOverflow(celular.tela, 'alertas ativos');

		// Quem os desligou em Preferências não vê "Ativo", e os dois links levam ao interruptor.
		const trocarPreferencia = async () => {
			const { tela } = celular;
			await tela.getByRole('switch', { name: /^Alertas com o app fechado/ }).click();
			const salva = tela.waitForResponse((r) => r.request().method() === 'PUT' && r.ok());
			await tela.getByRole('button', { name: 'Salvar preferências' }).click();
			await salva;
			await tela.goto('/notificacoes', { waitUntil: 'networkidle' });
		};
		await celular.alertas.getByRole('link', { name: 'horário de silêncio' }).click();
		await trocarPreferencia();
		await expect(celular.alertas.getByText('Desligado', { exact: true })).toBeVisible();
		await verificarSemOverflow(celular.tela, 'alertas desligados em Preferências');
		await celular.alertas.getByRole('link', { name: 'Preferências' }).click();
		await trocarPreferencia();
		await expect(celular.alertas.getByText('Ativo', { exact: true })).toBeVisible();

		// O segundo aparelho não se diz ativo por causa do primeiro, nem o cala ao desativar.
		const tablet = await abrir('tablet');
		await expect(tablet.alertas.getByText('Desligado', { exact: true })).toBeVisible();
		await expect(
			tablet.alertas.getByText('Você recebe alertas em 1 outro aparelho.')
		).toBeVisible();
		await tablet.alertas.getByRole('button', ativar).click();
		await expect(tablet.alertas.getByText('Ativo', { exact: true })).toBeVisible();
		expect(await aparelhosComAlertas(tablet.tela)).toEqual(['celular', 'tablet']);
		await verificarSemOverflow(tablet.tela, 'alertas em dois aparelhos');
		await tablet.alertas.getByRole('button', { name: 'Desativar neste aparelho' }).click();
		await expect(tablet.alertas.getByRole('button', ativar)).toBeFocused();
		expect(await aparelhosComAlertas(tablet.tela)).toEqual(['celular']);

		// Quem perdeu o celular desliga tudo de onde estiver.
		await tablet.alertas.getByRole('button', { name: 'Desativar em todos os aparelhos' }).click();
		const confirmar = tablet.tela.getByRole('dialog', { name: 'Desativar em todos os aparelhos?' });
		await confirmar.getByRole('button', { name: 'Desativar em todos' }).click();
		await expect(tablet.alertas.getByText(/outro aparelho/)).toHaveCount(0);
		expect(await aparelhosComAlertas(tablet.tela)).toEqual([]);
		await celular.tela.reload({ waitUntil: 'networkidle' });
		await expect(celular.alertas.getByText('Desligado', { exact: true })).toBeVisible();

		// Sair da conta desliga os alertas do aparelho, e só os dele.
		for (const { alertas } of [celular, tablet]) {
			await alertas.getByRole('button', ativar).click();
			await expect(alertas.getByText('Ativo', { exact: true })).toBeVisible();
		}
		await tablet.tela.goto('/menu', { waitUntil: 'networkidle' });
		await tablet.tela.getByRole('main').getByRole('button', { name: 'Sair da conta' }).click();
		await expect(tablet.tela).toHaveURL(/\/entrar/);
		expect(await aparelhosComAlertas(celular.tela)).toEqual(['celular']);
		const assinatura = (tela: Page) => tela.evaluate(() => localStorage.getItem('e2e:assinatura'));
		expect(await assinatura(tablet.tela)).toBeNull();

		// Sessão que acabou sem "Sair": quem entra depois não herda os alertas de quem usava antes.
		expect(await assinatura(celular.tela)).not.toBeNull();
		await celular.tela.evaluate(() => localStorage.removeItem('eagles_token'));
		await entrarNoAparelho(celular.tela, 'leticia@eagles.local');
		await expect.poll(() => assinatura(celular.tela)).toBeNull();
		erros.verificar();

		await definirNotificacoes(master, false);
		await celular.tela.context().close();
		await tablet.tela.context().close();
	});

	test('Depois do "Vou", o app oferece uma coisa: a que falta neste aparelho', async ({
		page: master,
		browser
	}) => {
		await entrarComo(master, 'dev@eagles.local');
		await configurarAlertas(master);
		// O Início mostra o encontro mais próximo.
		const id = await criarPelaApi(master, {
			title: 'Encontro da oferta (E2E)',
			startsAt: await antesDosOutros(master)
		});

		const celular = await browser.newContext({ viewport: CELULAR });
		await simularAlertas(celular, 'celular-da-oferta');
		const tela = await celular.newPage();
		const erros = monitorarErros(tela);
		const alertas = tela.getByRole('region', { name: 'Receba os lembretes neste aparelho' });
		const instalar = tela.getByRole('region', { name: 'Instale o Eagles neste aparelho' });

		// O navegador convida assim que o app abre, antes do Início. O app espera a hora certa.
		await tela.goto('/entrar', { waitUntil: 'networkidle' });
		await convidarAInstalar(tela, 'dismissed');
		await preencherEntrada(tela, 'joao@eagles.local');
		const cartao = tela.getByRole('region', { name: 'Encontro da oferta (E2E)' });
		await cartao.getByRole('button', { name: 'Não vou' }).click();
		await expect(cartao.getByText('Você não vai', { exact: true })).toBeVisible();
		await tela.waitForLoadState('networkidle');
		await expect(alertas).toHaveCount(0);
		await expect(tela.getByRole('button', { name: 'Instalar' })).toHaveCount(0);

		await cartao.getByRole('button', { name: 'Mudar resposta' }).click();
		await cartao.getByRole('button', { name: 'Vou', exact: true }).click();
		await expect(alertas).toBeVisible();
		await expect(instalar).toHaveCount(0);
		await verificarSemOverflow(tela, 'oferta dos alertas');
		await alertas.getByRole('button', { name: 'Ativar alertas' }).click();
		await expect(tela.getByText('Os lembretes vão chegar neste aparelho.')).toBeFocused();
		expect(await aparelhosComAlertas(tela)).toContain('celular-da-oferta');

		// Com os alertas ligados, a próxima resposta oferece instalar.
		const responderNoEncontro = async () => {
			await tela.getByRole('button', { name: 'Alterar resposta' }).click();
			await tela.locator('label.opcao-label', { hasText: 'Confirmado' }).click();
			await tela.getByRole('button', { name: 'Atualizar participação' }).click();
			await expect(tela.getByRole('button', { name: 'Alterar resposta' })).toBeVisible();
		};
		await cartao.getByRole('link', { name: 'Ver encontro' }).click();
		await responderNoEncontro();
		await expect(alertas).toHaveCount(0);
		await verificarSemOverflow(tela, 'oferta de instalar');
		await instalar.getByRole('button', { name: 'Instalar' }).click();
		await expect(tela.getByText('“Instalar o app” fica no Menu.')).toBeFocused();
		expect(await perguntasDeInstalar(tela)).toBe(1);

		// Quem recusou não é perguntado de novo tão cedo, e o Menu continua instalando.
		await convidarAInstalar(tela, 'accepted');
		await responderNoEncontro();
		await tela.waitForLoadState('networkidle');
		await expect(instalar).toHaveCount(0);
		await tela.getByRole('link', { name: 'Menu' }).click();
		const noMenu = tela
			.getByRole('dialog', { name: 'Menu' })
			.getByRole('button', { name: 'Instalar o app' });
		await noMenu.click();
		await expect(noMenu).toHaveCount(0);
		expect(await perguntasDeInstalar(tela)).toBe(2);

		// Um mês depois, a oferta volta.
		await tela.evaluate(() =>
			localStorage.setItem('eagles:oferta-dispensada', String(Date.now() - 31 * 86_400_000))
		);
		await tela.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		await convidarAInstalar(tela, 'accepted');
		await responderNoEncontro();
		await instalar.getByRole('button', { name: 'Agora não' }).click();
		await expect(tela.getByText('“Instalar o app” fica no Menu.')).toBeFocused();
		erros.verificar();

		await celular.close();
		await cancelarPelaApi(master, id);
		await definirNotificacoes(master, false);
	});

	test('No iPhone, primeiro a tela de início: é dela que os alertas dependem', async ({
		page: master,
		browser
	}) => {
		await entrarComo(master, 'dev@eagles.local');
		await configurarAlertas(master);
		const id = await criarPelaApi(master, {
			title: 'Encontro do iPhone (E2E)',
			startsAt: await antesDosOutros(master)
		});
		await escalar(master, id, 'Letícia Ferreira dos Santos');

		const iphone = await browser.newContext({ ...devices['iPhone 14'] });
		await iphone.addInitScript(() => {
			// O Safari só tem alertas no app aberto pela tela de início.
			delete (window as Partial<Window & typeof globalThis>).Notification;
			delete (window as Partial<Window & typeof globalThis>).PushManager;
		});
		const tela = await iphone.newPage();
		const erros = monitorarErros(tela);
		await entrarComo(tela, 'leticia@eagles.local');
		const cartao = tela.getByRole('region', { name: 'Encontro do iPhone (E2E)' });
		const passos = tela.getByRole('region', { name: 'Deixe o Eagles na tela de início' });
		await expect(cartao).toBeVisible();
		await expect(passos).toHaveCount(0);

		// "Posso" também é a hora: a pessoa acabou de se comprometer com a função.
		await cartao.getByRole('button', { name: 'Posso', exact: true }).click();
		await expect(passos.getByText('os lembretes só chegam')).toBeVisible();
		await expect(passos.getByText('Adicionar à Tela de Início')).toBeVisible();
		await verificarSemOverflow(tela, 'passos no iPhone');
		await passos.getByRole('button', { name: 'Agora não' }).click();
		await expect(tela.getByText('“Instalar o app” fica no Menu.')).toBeFocused();

		await tela.goto('/menu', { waitUntil: 'networkidle' });
		const noMenu = tela.getByRole('main').getByRole('button', { name: 'Instalar o app' });
		await expect(noMenu).toHaveAttribute('aria-expanded', 'false');
		await noMenu.click();
		await expect(noMenu).toHaveAttribute('aria-expanded', 'true');
		await expect(tela.getByText('Adicionar à Tela de Início')).toBeVisible();
		await verificarSemOverflow(tela, 'passos no Menu');
		erros.verificar();

		await iphone.close();
		await cancelarPelaApi(master, id);
		await definirNotificacoes(master, false);
	});
});
