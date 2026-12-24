import { expect, test, type Page } from '@playwright/test';
import {
	cancelarPelaApi,
	entrarComo,
	garantirFlagLigada,
	maisOpcoes,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

/** Abre os feriados do ano, a partir do calendário, e anda até o ano pedido. */
async function abrirAno(page: Page, ano: number) {
	const botao = page.getByRole('button', { name: /^Feriados de \d{4}$/ });
	const aberto = Number((await botao.innerText()).match(/\d{4}/)![0]);
	await botao.click();
	const folha = page.getByRole('dialog', { name: /^Feriados de \d{4}$/ });
	const passo = folha.getByRole('button', { name: ano < aberto ? 'Ano anterior' : 'Próximo ano' });
	for (let i = 0; i < Math.abs(ano - aberto); i++) await passo.click();
	await expect(folha.getByRole('heading', { name: `Feriados de ${ano}` })).toBeVisible();
	return folha;
}

test.describe('E2E 28 — Feriados e pontos facultativos', () => {
	// As respostas simuladas não passariam pelo service worker.
	test.use({ serviceWorkers: 'block' });

	test('o calendário traz os de qualquer ano, e tocar numa data leva ao dia', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 320, height: 700 });
		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/eventos', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Mês', exact: true }).click();

		// 2026 é a lista que o governo confirmou.
		const folha = await abrirAno(page, 2026);
		await expect(folha.getByRole('listitem')).toHaveCount(19);
		await expect(
			folha.getByRole('button', {
				name: /18 de fevereiro.*Quarta-feira de Cinzas, ponto facultativo até as 14h/
			})
		).toBeVisible();
		await expect(folha.getByRole('button', { name: /previsto/ })).toHaveCount(0);
		await verificarSemOverflow(page, 'feriados-do-ano-320');

		// 2027 ainda não tem portaria: só os pontos facultativos são previstos.
		await folha.getByRole('button', { name: 'Próximo ano' }).click();
		await expect(folha.getByRole('listitem')).toHaveCount(17);
		await expect(folha.getByRole('button', { name: /previsto/ })).toHaveCount(7);

		await folha.getByRole('button', { name: /26 de março.*Paixão de Cristo/ }).click();
		await expect(folha).toBeHidden();
		await expect(page.locator('#calendario-titulo')).toHaveText(/março de 2027/i);
		const paixao = page.getByRole('button', {
			name: /^sexta-feira, 26 de março, Paixão de Cristo, feriado nacional/
		});
		await expect(paixao).toHaveAttribute('aria-pressed', 'true');
		await expect(paixao).toBeFocused();
		await expect(page.locator('.agenda-dia')).toContainText('Paixão de Cristo, feriado nacional');
		await expect(
			page.getByRole('list', { name: 'Feriados de março de 2027' }).getByRole('listitem')
		).toHaveText([/26\s*Paixão de Cristo, feriado nacional/]);
		await verificarSemOverflow(page, 'agenda-mes-feriado-320');

		// A semana é a do dia escolhido.
		await page.getByRole('button', { name: 'Semana', exact: true }).click();
		await expect(page.locator('.semana')).toContainText('Paixão de Cristo, feriado nacional');
		await verificarSemOverflow(page, 'agenda-semana-feriado-320');

		erros.verificar();
	});

	test('sem nenhum encontro, ou com um filtro vazio, o calendário continua à mão', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		const responder = (corpo: object) =>
			page.route(
				(url) => url.pathname === '/api/eventos',
				(rota) => rota.fulfill({ json: corpo })
			);
		await entrarComo(page, 'joao@eagles.local');

		await responder({ eventos: [], tipos: [], podeCriar: false });
		await page.goto('/eventos', { waitUntil: 'networkidle' });
		await expect(page.getByText('Nenhum evento por aqui')).toBeVisible();
		await page.getByRole('button', { name: 'Mês', exact: true }).click();
		await expect(page.getByText('Nenhum evento por aqui')).toHaveCount(0);
		await expect(page.getByRole('group', { name: /Dias de .+/i })).toBeVisible();
		await expect(page.locator('.agenda-dia')).toContainText('Nenhum evento neste dia.');

		await responder({
			eventos: [
				{ id: 'a', title: 'Culto', startsAt: new Date().toISOString(), status: 'scheduled' }
			],
			tipos: [{ id: 't', name: 'Retiro', slug: 'retiro', color: null }],
			podeCriar: false
		});
		await page.reload({ waitUntil: 'networkidle' });
		// Da lista, "Semana" abre na de hoje.
		await page.getByRole('button', { name: 'Semana', exact: true }).click();
		await expect(page.locator('.semana').getByText('Culto')).toBeVisible();
		await page.getByRole('button', { name: 'Lista', exact: true }).click();

		await page.getByRole('button', { name: 'Retiro' }).click();
		await expect(page.getByText('Nenhum evento deste tipo')).toBeVisible();
		await page.getByRole('button', { name: 'Mês', exact: true }).click();
		await expect(page.getByRole('group', { name: /Dias de .+/i })).toBeVisible();
		await page.getByRole('button', { name: 'Ver todos' }).click();
		await expect(page.locator('.agenda-dia').getByText('Culto')).toBeVisible();

		erros.verificar();
	});

	test('o Asa responde, e o botão dele abre o calendário no dia', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 320, height: 640 });
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);
		const ano = new Date().getFullYear() + 1;
		const painel = page.getByRole('dialog', { name: 'Asa', exact: true });
		const perguntar = async (texto: string, resposta: string, dia: string) => {
			await page.getByRole('button', { name: 'Asa, assistente', exact: true }).click();
			const campo = painel.getByRole('textbox', { name: 'Mensagem' });
			await campo.fill(texto);
			await campo.press('Enter');
			await expect(painel.getByText(resposta).last()).toBeVisible();
			await painel.getByRole('link', { name: 'Ver no calendário' }).last().click();
			await expect(page).toHaveURL(`/eventos?dia=${ano}-${dia}`);
			await expect(page.locator(`#dia-${ano}-${dia}`)).toHaveAttribute('aria-pressed', 'true');
			await expect(page.locator(`#dia-${ano}-${dia}`)).toBeFocused();
			await expect(page.locator(`#dia-${ano}-${dia}`)).toBeInViewport();
		};

		// De outra tela, e depois já no calendário.
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await perguntar(`Dia 21/4/${ano} é feriado?`, 'Tiradentes, feriado nacional.', '04-21');
		await expect(page.locator('.agenda-dia')).toContainText('Tiradentes, feriado nacional');
		await perguntar(`Quando é o Natal de ${ano}?`, 'Natal, feriado nacional', '12-25');
		await expect(page.locator('.agenda-dia')).toContainText('Natal, feriado nacional');
		await verificarSemOverflow(page, 'agenda-pelo-asa-320');

		// Um endereço sem data de verdade abre a tela como sempre.
		await page.goto('/eventos?dia=amanha', { waitUntil: 'networkidle' });
		await expect(page.getByRole('button', { name: 'Lista', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		erros.verificar();
	});

	test('quem marca um encontro num feriado fica sabendo, e a lista também diz', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		const ano = new Date().getFullYear() + 1;
		const titulo = `PG no feriado ${Date.now()}`;
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		await expect(maisOpcoes(page)).toBeVisible();

		const inicio = page.locator('input[type="datetime-local"]').first();
		const recado = page.getByText('Tiradentes, feriado nacional');
		await inicio.fill(`${ano}-04-22T19:30`);
		await expect(recado).toHaveCount(0);
		await inicio.fill(`${ano}-04-21T19:30`);
		await expect(recado).toBeVisible();

		// É só um aviso: dá para marcar assim mesmo.
		await page.locator('input[placeholder*="PG de quinta-feira"]').fill(titulo);
		await page.getByRole('button', { name: /Criar evento/i }).click();
		await page.waitForURL(/\/eventos\/[0-9a-f-]{36}/i);
		const id = page.url().match(/[0-9a-f-]{36}/i)![0];

		await page.goto('/eventos', { waitUntil: 'networkidle' });
		await expect(page.locator('.evento-item', { hasText: titulo })).toContainText(
			'Tiradentes, feriado nacional'
		);
		await cancelarPelaApi(page, id);
		erros.verificar();
	});
});
