import { expect, test, type Page } from '@playwright/test';
import {
	abrirCelular,
	autorizacao,
	entrarComo,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

const JOAO = 'João Vitor Cavalcanti';
const TITULO = 'Gincana do Draft (E2E)';

const aba = (page: Page, nome: string) =>
	page.getByRole('tablist', { name: 'Partes do Draft' }).getByRole('tab', { name: nome });

/** A carta de alguém no elenco, pela busca. */
async function abrirCarta(page: Page, nome: string): Promise<void> {
	await aba(page, 'Elenco').click();
	await page.getByRole('searchbox', { name: /Buscar por nome/ }).fill(nome);
	await page
		.getByRole('tabpanel', { name: 'Elenco' })
		.getByRole('button', { name: new RegExp(nome.split(' ')[0]!) })
		.click();
	await expect(page.getByRole('dialog', { name: nome })).toBeVisible();
}

test.describe('E2E 32 — Draft', () => {
	test('a liderança avalia, monta, ajusta e guarda; o membro descobre o time pelo convite', async ({
		page,
		browser
	}) => {
		test.setTimeout(90_000);
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/draft', { waitUntil: 'networkidle' });

		// Avaliar pela carta: o naipe aparece antes de salvar.
		await abrirCarta(page, JOAO);
		await page
			.getByRole('dialog', { name: JOAO })
			.getByRole('button', { name: /notas|Avaliar/ })
			.last()
			.click();
		const avaliar = page.getByRole('dialog', { name: 'Avaliar' });
		for (const [atributo, nota] of [
			['Físico', '6'],
			['Bíblico', '9'],
			['Mental', '5'],
			['Coordenação Motora', '5']
		] as const) {
			await avaliar.getByRole('slider', { name: atributo }).fill(nota);
		}
		await expect(avaliar.getByText('Naipe Bíblico')).toBeVisible();
		await avaliar.getByRole('button', { name: 'Salvar atributos' }).click();
		await expect(avaliar).toBeHidden();

		// Montar: tudo já vem respondido.
		await aba(page, 'Montar').click();
		const montar = page.getByRole('tabpanel', { name: 'Montar' });
		await montar.getByRole('radio', { name: '2', exact: true }).click();
		await montar.getByRole('button', { name: 'Montar os times' }).click();
		await expect(montar.getByRole('region', { name: 'Equilíbrio entre os times' })).toBeVisible();
		await montar.getByRole('button', { name: 'Usar tribos de Israel' }).click();
		await expect(montar.getByRole('textbox', { name: 'Nome do time 1' })).toHaveValue('Judá');

		// João vai para Levi, esteja onde estiver.
		const juda = montar.getByRole('region', { name: 'Judá' });
		const levi = montar.getByRole('region', { name: 'Levi' });
		if (await juda.getByRole('button', { name: /^João Vitor/ }).count()) {
			await juda.getByRole('button', { name: /^João Vitor/ }).click();
			await montar
				.getByRole('group', { name: `Mudar ${JOAO} de time` })
				.getByRole('button', { name: 'Levi' })
				.click();
		}
		await expect(levi.getByRole('button', { name: /^João Vitor/ })).toBeVisible();

		await montar.getByRole('button', { name: 'Guardar os times' }).click();
		await expect(montar.getByText('Dê um nome ao Draft')).toBeVisible();
		await montar.getByRole('textbox', { name: 'Nome do Draft' }).fill(TITULO);
		await montar.getByRole('button', { name: 'Guardar os times' }).click();
		const convite = montar.getByRole('link', { name: 'Convidar para a revelação' });
		await expect(convite).toBeVisible();

		// O recado leva o link e não conta quem caiu onde.
		const recado = new URL((await convite.getAttribute('href'))!).searchParams.get('text')!;
		expect(recado).toContain(TITULO);
		expect(recado).not.toContain('João');
		const caminho = recado.match(/\/draft\?draft=[0-9a-f-]+/)![0];

		// O membro abre o link, vê a cena e cai no resultado.
		const { tela, fechar } = await abrirMembro(browser);
		await tela.goto(caminho, { waitUntil: 'networkidle' });
		await expect(tela.getByRole('heading', { name: TITULO })).toBeVisible();
		await verificarSemOverflow(tela, 'Draft no celular');
		await tela.getByRole('button', { name: 'Revelar meu time' }).click();
		const cena = tela.getByRole('dialog', { name: `Revelação dos times: ${TITULO}` });
		await cena.getByRole('button', { name: 'Pular para o fim' }).click();
		await expect(cena.getByRole('heading', { name: 'Você está no time Levi' })).toBeVisible();
		await cena.getByRole('button', { name: 'Fechar' }).last().click();
		await expect(cena).toBeHidden();

		// Já visto neste aparelho: na volta, o time aparece direto, com a cena à mão.
		await tela.reload({ waitUntil: 'networkidle' });
		await expect(tela.getByRole('heading', { name: 'Você está no time Levi' })).toBeVisible();
		await expect(tela.getByRole('button', { name: 'Rever a revelação' })).toBeVisible();

		// Removido, o link explica o que houve.
		await aba(page, 'Times').click();
		const times = page.getByRole('tabpanel', { name: 'Times' });
		await times.getByText('Mais opções').first().click();
		await times.getByRole('button', { name: 'Remover' }).first().click();
		await page
			.getByRole('dialog', { name: 'Remover este Draft?' })
			.getByRole('button', { name: 'Remover' })
			.click();
		await expect(times.getByRole('heading', { name: TITULO })).toHaveCount(0);
		await tela.goto(caminho, { waitUntil: 'networkidle' });
		await expect(tela.getByText('O Draft desse link foi removido.')).toBeVisible();

		await fechar();
		expect(erros.pageErrors).toEqual([]);
		expect(erros.consoleErrors).toEqual([]);
	});

	test('o membro folheia o elenco, compara e simula, mas não avalia nem guarda', async ({
		browser
	}) => {
		test.setTimeout(60_000);
		const { tela, fechar } = await abrirMembro(browser);
		await tela.goto('/draft?aba=elenco', { waitUntil: 'networkidle' });
		await verificarSemOverflow(tela, 'elenco no celular');

		await abrirCarta(tela, JOAO);
		const carta = tela.getByRole('dialog', { name: JOAO });
		await expect(carta.getByRole('button', { name: /Avaliar|Rever as notas/ })).toHaveCount(0);
		await expect(carta.getByRole('link', { name: 'Abrir a ficha' })).toHaveCount(0);
		await carta.getByRole('button', { name: 'Fechar' }).click();
		await tela.getByRole('searchbox', { name: /Buscar por nome/ }).fill('');

		const elenco = tela.getByRole('tabpanel', { name: 'Elenco' });
		await elenco.getByRole('button', { name: 'Comparar' }).click();
		const cartas = elenco.getByRole('list').getByRole('button');
		await cartas.nth(0).click();
		await cartas.nth(1).click();
		await elenco.getByRole('button', { name: 'Comparar', exact: true }).click();
		await expect(
			tela.getByRole('dialog', { name: 'Lado a lado' }).getByRole('table')
		).toBeVisible();
		await tela.keyboard.press('Escape');

		await aba(tela, 'Montar').click();
		const montar = tela.getByRole('tabpanel', { name: 'Montar' });
		await montar.getByRole('button', { name: 'Montar os times' }).click();
		await expect(montar.getByRole('link', { name: 'Mandar no WhatsApp' })).toBeVisible();
		await expect(montar.getByRole('button', { name: 'Guardar os times' })).toHaveCount(0);

		// A porta do servidor também está fechada para quem não monta.
		const res = await tela.request.post('/api/draft/sessoes', {
			headers: await autorizacao(tela),
			data: { titulo: 'Sem permissão', foco: 'equilibrado', times: [] }
		});
		expect(res.status()).toBe(403);
		await fechar();
	});
});

/** João no celular, com a sessão dele. */
async function abrirMembro(browser: Parameters<typeof abrirCelular>[0]) {
	const aparelho = await abrirCelular(browser);
	await entrarComo(aparelho.tela, 'joao@eagles.local');
	return aparelho;
}
