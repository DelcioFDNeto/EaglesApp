import { expect, test, type Page } from '@playwright/test';
import {
	abrirCelular,
	autorizacao,
	entrarComo,
	esperarImagemCarregada,
	monitorarErros,
	pngDeTeste,
	verificarSemOverflow
} from './helpers';

const ANA = 'Ana Beatriz Nogueira';
const ANTIGO = 'Ciclano Souza (E2E)';

const mural = (page: Page) => page.getByRole('region', { name: 'Hall dos Líderes' });
const retrato = (page: Page, nome: string) =>
	mural(page).getByRole('button', { name: new RegExp(nome.replace(/[()]/g, '\\$&')) });

async function abrirMural(page: Page): Promise<void> {
	await page.goto('/hall-da-fama?aba=lideres', { waitUntil: 'networkidle' });
	await expect(mural(page)).toBeVisible();
}

test.describe('E2E 33 — Hall dos Líderes', () => {
	test('a liderança põe no mural quem veio antes do app; o membro percorre a história', async ({
		page,
		browser
	}) => {
		test.setTimeout(90_000);
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await page.getByRole('tab', { name: 'Líderes' }).click();
		await expect(page).toHaveURL(/aba=lideres/);

		// Quem tem mandato entra sozinho.
		await expect(mural(page).getByRole('heading', { name: 'Lideram hoje' })).toBeVisible();
		await expect(retrato(page, ANA)).toBeVisible();

		// O que falta aparece junto do campo.
		await page.getByRole('button', { name: 'Acrescentar líder' }).click();
		const novo = page.getByRole('dialog', { name: 'Novo retrato' });
		const guardar = novo.getByRole('button', { name: 'Pôr no mural' });
		await guardar.click();
		await expect(novo.getByText('Escolha quem liderou.')).toBeVisible();
		await novo.getByRole('radio', { name: 'Só o nome' }).click();
		await novo.getByRole('textbox', { name: 'Nome' }).fill(ANTIGO);
		await guardar.click();
		await expect(novo.getByText('Diga quando essa pessoa liderou.')).toBeVisible();
		await novo.getByRole('combobox', { name: 'Mês em que começou, opcional' }).selectOption('3');
		await novo.getByRole('textbox', { name: 'Ano em que começou' }).fill('2018');
		await novo.getByRole('textbox', { name: 'Ano em que terminou' }).fill('2015');
		await guardar.click();
		await expect(novo.getByText('O fim vem antes do começo.')).toBeVisible();
		await novo.getByRole('textbox', { name: 'Ano em que terminou' }).fill('2020');

		await novo
			.locator('input[type="file"]')
			.setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: await pngDeTeste() });
		await expect(novo.getByRole('img', { name: 'Prévia do retrato' })).toBeVisible();

		// Fechar sem querer não apaga o que foi escrito.
		await page.keyboard.press('Escape');
		await expect(novo).toBeHidden();
		await page.getByRole('button', { name: 'Acrescentar líder' }).click();
		await expect(novo.getByText('Continuando de onde você parou.')).toBeVisible();
		await expect(novo.getByRole('textbox', { name: 'Nome' })).toHaveValue(ANTIGO);

		await novo.getByText('Frase e história').click();
		await novo.getByRole('textbox', { name: 'Frase' }).fill('Chegue antes, saia depois.');
		await novo.getByRole('textbox', { name: 'História' }).fill('Abriu o segundo subgrupo.');
		await guardar.click();
		await expect(novo).toBeHidden();

		// Entra no lugar certo da linha do tempo, com a foto.
		await expect(mural(page).getByRole('heading', { name: 'mar. de 2018 a 2020' })).toBeVisible();
		await expect(mural(page).getByText('Chegue antes, saia depois.')).toBeVisible();
		await esperarImagemCarregada(retrato(page, ANTIGO).locator('img'));

		// O membro abre, lê e percorre, e não edita.
		const { tela, fechar } = await abrirCelular(browser);
		await entrarComo(tela, 'joao@eagles.local');
		await abrirMural(tela);
		await verificarSemOverflow(tela, 'mural no celular');
		await expect(tela.getByRole('button', { name: 'Acrescentar líder' })).toHaveCount(0);
		await retrato(tela, ANTIGO).click();
		const aberto = tela.getByRole('dialog', { name: ANTIGO });
		await expect(aberto.getByText('março de 2018 a 2020')).toBeVisible();
		await expect(aberto.getByText('Abriu o segundo subgrupo.')).toBeVisible();
		await expect(aberto.getByRole('button', { name: 'Editar' })).toHaveCount(0);
		await verificarSemOverflow(tela, 'retrato aberto no celular');
		await aberto.getByRole('button', { name: 'Próximo líder' }).click();
		await expect(tela.getByRole('dialog', { name: ANTIGO })).toHaveCount(0);
		await tela.keyboard.press('ArrowLeft');
		await expect(aberto).toBeVisible();
		await tela.keyboard.press('Escape');
		await expect(aberto).toBeHidden();
		await expect(retrato(tela, ANTIGO)).toBeFocused();

		// A porta do servidor também está fechada.
		const recusado = await tela.request.post('/api/hall/lideres', {
			headers: await autorizacao(tela),
			data: { nome: 'Sem permissão', periodos: [] }
		});
		expect(recusado.status()).toBe(403);

		// Quem tem mandato não sai: a liderança conta a história ou esconde.
		await retrato(page, ANA).click();
		await page
			.getByRole('dialog', { name: ANA })
			.getByRole('button', { name: 'Contar esta história' })
			.click();
		const deAna = page.getByRole('dialog', { name: `Retrato de ${ANA}` });
		await expect(deAna.getByRole('textbox', { name: 'Frase' })).toBeFocused();
		await expect(deAna.getByRole('button', { name: 'Tirar do mural' })).toHaveCount(0);
		await deAna.getByRole('button', { name: 'Esconder do mural' }).click();
		await expect(deAna).toBeHidden();
		await expect(retrato(page, ANA)).toHaveCount(0);
		await page.getByText('Escondidos do mural (1)').click();
		await page.getByRole('button', { name: `Mostrar ${ANA} no mural` }).click();
		await expect(retrato(page, ANA)).toBeVisible();

		// Quem não tem mandato sai de vez, com confirmação.
		await retrato(page, ANTIGO).click();
		await page
			.getByRole('dialog', { name: ANTIGO })
			.getByRole('button', { name: 'Editar' })
			.click();
		await page
			.getByRole('dialog', { name: `Retrato de ${ANTIGO}` })
			.getByRole('button', { name: 'Tirar do mural' })
			.click();
		await page
			.getByRole('dialog', { name: `Tirar ${ANTIGO} do mural?` })
			.getByRole('button', { name: 'Tirar do mural' })
			.click();
		await expect(retrato(page, ANTIGO)).toHaveCount(0);
		await abrirMural(tela);
		await expect(retrato(tela, ANTIGO)).toHaveCount(0);

		await fechar();
		expect(erros.pageErrors).toEqual([]);
		expect(erros.consoleErrors).toEqual([]);
	});

	test.describe('com o servidor ainda sem o mural', () => {
		test.use({ serviceWorkers: 'block' });

		test('a aba diz que ele chega na próxima atualização', async ({ page }) => {
			await entrarComo(page, 'joao@eagles.local');
			await page.route('**/api/hall/lideres', (rota) =>
				rota.fulfill({ status: 404, json: { erro: 'Não encontrado.' } })
			);
			await page.goto('/hall-da-fama?aba=lideres', { waitUntil: 'networkidle' });
			await expect(page.getByRole('heading', { name: 'O mural está a caminho' })).toBeVisible();
		});
	});
});
