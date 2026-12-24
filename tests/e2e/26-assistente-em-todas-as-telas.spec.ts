import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	abrirCelular,
	autorizacao,
	criarPelaApi,
	daquiADias,
	entrarComo,
	garantirFlagLigada,
	monitorarErros,
	verificarSemOverflow
} from './helpers';
import { ollamaFalso, usarModelo } from './ollama-falso';

const TELAS = [
	'/inicio',
	'/menu',
	'/eventos',
	'/eventos/novo',
	'/eventos/tipos',
	'/grupos',
	'/responsabilidades',
	'/tarefas',
	'/comunicacao',
	'/draft',
	'/aniversariantes',
	'/hall-da-fama',
	'/notificacoes',
	'/pessoas',
	'/pessoas/cadastros',
	'/frequencia',
	'/financeiro',
	'/financeiro/lancamentos',
	'/financeiro/contribuicoes',
	'/financeiro/aprovacoes',
	'/financeiro/eventos',
	'/financeiro/ajustes',
	'/lideranca',
	'/admin',
	'/perfil',
	'/conta/senha',
	'/conta/sessoes'
];

const botao = (page: Page) => page.getByRole('button', { name: 'Asa, assistente', exact: true });
const painel = (page: Page) => page.getByRole('dialog', { name: 'Asa', exact: true });
const conversa = (page: Page) => painel(page).getByRole('list', { name: 'Conversa com o Asa' });

/** A imagem baixou e está à vista, com tudo o que há em volta dela. */
async function desenhada(imagem: Locator): Promise<void> {
	const quanto = (i: HTMLImageElement) => {
		let opacidade = i.complete && i.naturalWidth > 0 ? 1 : 0;
		for (let e: Element | null = i; e; e = e.parentElement) {
			opacidade *= Number(getComputedStyle(e).opacity);
		}
		return opacidade;
	};
	await expect.poll(() => imagem.evaluate(quanto)).toBe(1);
}

/** Troca de tela pelo roteador do app, sem recarregar a página. */
async function irPara(page: Page, tela: string): Promise<void> {
	await page.evaluate((href) => {
		const link = Object.assign(document.createElement('a'), { href });
		document.body.append(link);
		link.click();
		link.remove();
	}, tela);
	await page.waitForURL(`**${tela}`);
	await page.waitForLoadState('networkidle');
}

async function ligarAssistente(page: Page, ligado: boolean): Promise<void> {
	const res = await page.request.put('/api/admin/flags', {
		headers: await autorizacao(page),
		data: { key: 'ia_assistente', enabled: ligado }
	});
	expect(res.ok(), await res.text()).toBe(true);
}

async function semEncostar(a: Locator, b: Locator): Promise<void> {
	const [x, y] = [(await a.boundingBox())!, (await b.boundingBox())!];
	const separados =
		x.x + x.width <= y.x || y.x + y.width <= x.x || x.y + x.height <= y.y || y.y + y.height <= x.y;
	expect(separados, `${JSON.stringify(x)} e ${JSON.stringify(y)}`).toBe(true);
}

test.describe('E2E 26 — O Asa em todas as telas', () => {
	test('o botão está em todas as telas de dentro, menos na do Asa', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'dev@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);
		for (const tela of TELAS) {
			await irPara(page, tela);
			await expect(botao(page), tela).toBeVisible();
		}
		await irPara(page, '/assistente');
		await expect(page.getByRole('textbox', { name: 'Mensagem' })).toBeVisible();
		await expect(botao(page)).toHaveCount(0);
		erros.verificar();
	});

	test('abre por cima da tela, fecha de três jeitos, e a conversa acompanha', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await desenhada(botao(page).locator('img'));
		await botao(page).click();
		const campo = painel(page).getByRole('textbox', { name: 'Mensagem' });
		await expect(campo).toBeFocused();
		// O rosto dele: inteiro na boas-vindas, e no topo depois que a conversa começa.
		const saudacao = painel(page).getByRole('heading', { name: 'Oi, sou o Asa' });
		await expect(saudacao).toBeVisible();
		await desenhada(painel(page).locator('img').first());
		// Quem cumprimenta sabe com quem fala, e quem chama pelo nome recebe o dado na hora.
		await page.keyboard.type('Oi');
		await page.keyboard.press('Enter');
		await expect(conversa(page).getByText(/^Oi! Sou o Asa, assistente dos Eagles\./)).toBeVisible();
		await expect(saudacao).toHaveCount(0);
		await desenhada(painel(page).locator('img').first());
		await page.keyboard.type('Asa, tenho alguma tarefa pendente?');
		await page.keyboard.press('Enter');
		const resposta = conversa(page).getByText(/^(Você tem \d+|Você não tem) tarefas? aberta/);
		await expect(resposta).toBeVisible();

		await page.keyboard.press('Escape');
		await expect(painel(page)).toBeHidden();
		await expect(botao(page)).toBeFocused();

		// Outra tela, a mesma conversa.
		await page
			.getByRole('navigation')
			.getByRole('link', { name: /^Eventos/ })
			.first()
			.click();
		await page.waitForURL(/\/eventos/);
		await botao(page).click();
		await expect(resposta).toBeVisible();
		await page.mouse.click(420, 400);
		await expect(painel(page)).toBeHidden();
		await botao(page).click();
		await painel(page).getByRole('button', { name: 'Fechar' }).click();
		await expect(painel(page)).toBeHidden();

		// O botão da resposta leva à tela, sem o painel por cima.
		await botao(page).click();
		await conversa(page).getByRole('link', { name: 'Ver tarefas' }).click();
		await page.waitForURL(/\/tarefas/);
		await expect(painel(page)).toBeHidden();

		await botao(page).click();
		await painel(page).getByRole('link', { name: 'Abrir em tela cheia' }).click();
		await page.waitForURL(/\/assistente/);
		await expect(painel(page)).toHaveCount(0);
		await expect(page.getByRole('main').getByText(/tarefas? aberta/)).toBeVisible();
		erros.verificar();
	});

	test('na página de um encontro, a pergunta curta é dele', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 740 });
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);
		const evento = await criarPelaApi(page, {
			title: 'Encontro do painel (E2E)',
			startsAt: daquiADias(12, 19, 30).toISOString()
		});

		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await botao(page).click();
		await painel(page).getByRole('button', { name: 'Tenho alguma tarefa pendente?' }).click();
		await expect(conversa(page).getByText(/tarefas? aberta/)).toBeVisible();
		await painel(page).getByRole('button', { name: 'Fechar' }).click();

		await page.goto('/eventos', { waitUntil: 'networkidle' });
		await page
			.getByRole('link', { name: /Encontro do painel \(E2E\)/ })
			.first()
			.click();
		await page.waitForURL(`**/eventos/${evento}`);
		await botao(page).click();
		await verificarSemOverflow(page, 'painel-do-assistente-360');
		await painel(page).getByRole('button', { name: 'Quem está na escala?' }).click();
		await expect(conversa(page).getByText(/^Encontro do painel \(E2E\)/)).toBeVisible();
		// Já perguntou deste encontro: as sugestões saem do caminho.
		await expect(painel(page).getByRole('button', { name: 'Quem está na escala?' })).toHaveCount(0);
		erros.verificar();
	});

	test('no celular, não cobre o que a tela oferece', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 740 });
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await page.goto('/financeiro', { waitUntil: 'networkidle' });
		const lancar = page.locator('[data-no-canto]');
		await expect(lancar).toBeVisible();
		await semEncostar(botao(page), lancar);
		await page.setViewportSize({ width: 1280, height: 800 });
		await semEncostar(botao(page), lancar);
		await page.setViewportSize({ width: 360, height: 740 });

		// Quem rola até o fim vê tudo: o último cartão para acima do botão.
		await page.goto('/pessoas', { waitUntil: 'networkidle' });
		await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
		const fim = await page
			.getByRole('main')
			.evaluate((el) => Math.max(...[...el.children].map((c) => c.getBoundingClientRect().bottom)));
		expect(fim).toBeLessThanOrEqual((await botao(page).boundingBox())!.y);

		// Com a barra de mover integrantes no rodapé, o canto é dela.
		await page.goto('/grupos', { waitUntil: 'networkidle' });
		await page.locator('a[href^="/grupos/"]').first().click();
		await expect(botao(page)).toBeVisible();
		await page.getByRole('checkbox').first().check();
		await expect(page.getByRole('heading', { name: /Mover/ })).toBeVisible();
		await expect(botao(page)).toBeHidden();
		await page.getByRole('button', { name: 'Desmarcar todos' }).click();
		await expect(botao(page)).toBeVisible();
		erros.verificar();
	});

	test('avisa a resposta que chegou com o painel fechado, e some quando a liderança desliga', async ({
		page,
		browser
	}) => {
		const erros = monitorarErros(page);
		const ollama = await ollamaFalso();
		const master = await abrirCelular(browser);
		await entrarComo(master.tela, 'dev@eagles.local');
		await garantirFlagLigada(master.tela, /Assistente de IA/i);
		await usarModelo(master.tela, ollama.url);
		try {
			await entrarComo(page, 'joao@eagles.local');
			await page.goto('/eventos', { waitUntil: 'networkidle' });
			await botao(page).click();
			const campo = painel(page).getByRole('textbox', { name: 'Mensagem' });
			await campo.fill('Como animar um amigo triste?');
			await campo.press('Enter');
			await expect(painel(page).getByText('Pensando…')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(painel(page)).toBeHidden();
			const aviso = page.getByRole('status').filter({ hasText: 'O Asa respondeu.' });
			await expect(aviso).toHaveCount(0);
			await ollama.escrever('Escute primeiro.');
			await ollama.terminar();
			await expect(aviso).toHaveCount(1);
			await botao(page).click();
			await expect(conversa(page).getByText('Escute primeiro.')).toBeVisible();
			await expect(aviso).toHaveCount(0);

			// Quem perguntou na tela cheia e foi ver outra coisa também é avisado.
			await page.goto('/assistente', { waitUntil: 'networkidle' });
			const naTela = page.getByRole('textbox', { name: 'Mensagem' });
			await naTela.fill('E um amigo com raiva?');
			await naTela.press('Enter');
			await expect(page.getByText('Pensando…')).toBeVisible();
			await irPara(page, '/eventos');
			await ollama.escrever('Ouça antes de falar.');
			await ollama.terminar();
			await expect(aviso).toHaveCount(1);

			await ligarAssistente(master.tela, false);
			await page.goto('/eventos', { waitUntil: 'networkidle' });
			await expect(botao(page)).toHaveCount(0);
			erros.verificar();
		} finally {
			await ligarAssistente(master.tela, true);
			await usarModelo(master.tela, null);
			await master.fechar();
			await ollama.fechar();
		}
	});
});
