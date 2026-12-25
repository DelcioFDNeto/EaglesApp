import { expect, test, type Page } from '@playwright/test';
import {
	abrirCelular,
	antesDosOutros,
	autorizacao,
	avisoDoEmblema,
	cancelarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	entregarEmblemaPelaApi,
	garantirFlagLigada,
	monitorarErros
} from './helpers';

const COMPUTADOR = { width: 1280, height: 800 };
const JOAO = 'João Vitor Cavalcanti';

const painel = (page: Page) => page.getByRole('dialog', { name: 'Asa', exact: true });
/** O cartão que espera o toque, pelo nome do botão dele. */
const cartao = (page: Page, botao: string) => painel(page).getByRole('group', { name: botao });
const tocar = (page: Page, botao: string) =>
	cartao(page, botao).getByRole('button', { name: botao, exact: true }).click();

/** Escreve para o Asa, com o painel por cima da tela em que a pessoa está. */
async function pedir(page: Page, texto: string): Promise<void> {
	if (!(await painel(page).isVisible())) {
		await page.getByRole('button', { name: 'Asa, assistente', exact: true }).click();
	}
	const campo = painel(page).getByRole('textbox', { name: 'Mensagem' });
	await campo.fill(texto);
	await campo.press('Enter');
}

/** Tira o painel da frente, para mexer na tela de baixo. */
const fechar = (page: Page) => painel(page).getByRole('button', { name: 'Fechar' }).click();

/** Quantas vezes o braço do Asa sobe daqui em diante, nesta tela. */
async function contarJoinhas(page: Page): Promise<() => Promise<number>> {
	await page.evaluate(() => {
		const { dataset } = document.documentElement;
		dataset.joinhas = '0';
		document.addEventListener('animationstart', (e) => {
			if (e.animationName.endsWith('subir-o-braco')) {
				dataset.joinhas = String(Number(dataset.joinhas) + 1);
			}
		});
	});
	return () => page.evaluate(() => Number(document.documentElement.dataset.joinhas));
}

/** A resposta da pessoa ao próximo encontro, como está guardada. */
async function respostaGuardada(page: Page): Promise<string | null> {
	const res = await page.request.get('/api/inicio', { headers: await autorizacao(page) });
	return (await res.json()).proximoEvento?.resposta?.minha?.option ?? null;
}

test.describe('E2E 27 — O Asa agindo no app', () => {
	test('"Confirma que eu vou": só o toque grava, e o Início acompanha', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);
		const titulo = 'Encontro do Asa (E2E)';
		// O Início mostra o encontro mais próximo.
		const id = await criarPelaApi(page, { title: titulo, startsAt: await antesDosOutros(page) });

		const celular = await abrirCelular(browser);
		const { tela } = celular;
		await entrarComo(tela, 'joao@eagles.local');
		const noInicio = tela.getByRole('region', { name: titulo });
		await expect(noInicio.getByRole('button', { name: 'Vou', exact: true })).toBeVisible();

		await pedir(tela, 'Confirma que eu vou');
		await expect(cartao(tela, 'Enviar resposta')).toContainText(titulo);
		// Escrever "sim" não grava: ele aponta o botão.
		await pedir(tela, 'sim');
		await expect(
			painel(tela).getByText('Falta só tocar em Enviar resposta, no cartão acima.')
		).toBeVisible();
		expect(await respostaGuardada(tela)).toBeNull();

		await entregarEmblemaPelaApi(page, 'Pelo Asa (E2E)', [JOAO]);
		await tocar(tela, 'Enviar resposta');
		const feita = painel(tela).getByText(`Resposta enviada. ${titulo}: você vai.`);
		await expect(feita).toBeFocused();
		await expect(cartao(tela, 'Enviar resposta')).toHaveCount(0);
		expect(await respostaGuardada(tela)).toBe('confirmado');

		// A tela de baixo já sabe, e a festa espera o painel sair da frente.
		const emblema = avisoDoEmblema(tela, 'Pelo Asa (E2E)');
		await expect(noInicio.getByText('Você vai', { exact: true })).toBeVisible();
		await expect(emblema).toHaveCount(0);
		await fechar(tela);
		await expect(emblema).toBeVisible();

		await celular.fechar();
		await cancelarPelaApi(page, id);
	});

	test('na página do encontro, o que a pessoa estava preenchendo fica', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize(COMPUTADOR);
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro com o Asa por cima (E2E)',
			startsAt: daquiADias(9, 19, 0).toISOString()
		});
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		const tela = page.getByRole('main');
		const observacoes = tela.getByLabel('Observações (opcional)');
		await tela.locator('label.opcao-label', { hasText: 'Talvez' }).click();
		await observacoes.fill('Levo o violão');

		// O encontro é o da página aberta. A função, quem escolhe é ela.
		await pedir(page, 'Coloca o João Vitor na escala');
		const funcao = cartao(page, 'Colocar na escala').getByLabel('Função');
		await tocar(page, 'Colocar na escala');
		await expect(cartao(page, 'Colocar na escala').getByRole('alert')).toHaveText(
			'Escolha a função.'
		);
		await expect(funcao).toBeFocused();
		await funcao.selectOption({ index: 1 });
		await tocar(page, 'Colocar na escala');
		await expect(painel(page).getByText(/^Escala atualizada: /)).toBeVisible();
		await expect(observacoes).toHaveValue('Levo o violão');
		await expect(tela.getByRole('radio', { name: 'Talvez' })).toBeChecked();
		await fechar(page);
		await tela.getByRole('tab', { name: 'Escala', exact: true }).click();
		await expect(tela.getByText(JOAO).first()).toBeVisible();
		await tela.getByRole('tab', { name: 'Encontro', exact: true }).click();

		// A resposta dela pelo Asa entra no lugar do formulário.
		await pedir(page, 'Não vou poder ir');
		await tocar(page, 'Enviar resposta');
		await expect(painel(page).getByText(/^Resposta enviada\. .*: você não vai\.$/)).toBeVisible();
		await expect(tela.locator('.rsvp-confirmado')).toContainText('Não vou');
		await expect(observacoes).toHaveCount(0);
		await fechar(page);
		await tela.getByRole('tab', { name: 'Respostas', exact: true }).click();
		await expect(tela.getByText('1 resposta', { exact: true })).toBeVisible();
		await tela.getByRole('tab', { name: 'Encontro', exact: true }).click();
		await tela.getByRole('button', { name: 'Alterar resposta' }).click();
		await expect(tela.getByRole('radio', { name: 'Não vou' })).toBeChecked();
		await expect(observacoes).toHaveValue('');

		await cancelarPelaApi(page, id);
		erros.verificar();
	});

	test('encontros, tarefas e escala: a lista de baixo mostra o que ele gravou', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.setViewportSize(COMPUTADOR);
		await entrarComo(page, 'ana@eagles.local');
		const tela = page.getByRole('main');

		await page.goto('/eventos', { waitUntil: 'networkidle' });
		await pedir(page, 'Marca um encontro para sábado às 19:30');
		const marcar = cartao(page, 'Marcar encontro');
		await marcar.getByLabel('Nome').fill('Noite do Asa (E2E)');
		await marcar.getByLabel('Tipo').selectOption({ index: 1 });
		await tocar(page, 'Marcar encontro');
		await expect(
			painel(page).getByText(/^Encontro marcado: Noite do Asa \(E2E\), sábado,/)
		).toBeVisible();
		await expect(tela.getByRole('link', { name: /Noite do Asa \(E2E\)/ })).toBeVisible();
		const link = await painel(page)
			.getByRole('link', { name: 'Ver encontro' })
			.getAttribute('href');

		await page.goto('/tarefas', { waitUntil: 'networkidle' });
		const joinhas = await contarJoinhas(page);
		await pedir(page, 'Cria uma tarefa para sábado: comprar pão');
		const criar = cartao(page, 'Criar tarefa');
		// "Enter" no teclado do celular não grava antes de a pessoa conferir o resto.
		await criar.getByLabel('O que precisa ser feito').press('Enter');
		await expect(criar).toBeVisible();
		await criar.getByLabel('O que precisa ser feito').fill('Comprar pão para a noite (E2E)');
		await tocar(page, 'Criar tarefa');
		await expect(
			painel(page).getByText('Tarefa criada: Comprar pão para a noite (E2E).')
		).toBeVisible();
		const tarefa = tela.getByRole('listitem').filter({ hasText: 'Comprar pão para a noite (E2E)' });
		await expect(tarefa).toBeVisible();
		// O joinha é uma vez só, e quem pede menos movimento o vê parado, já no lugar.
		await expect.poll(joinhas).toBe(1);
		await expect(painel(page).locator('.asa.mexe')).toHaveCount(0);
		await fechar(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await pedir(page, 'Terminei a tarefa do pão');
		await tocar(page, 'Concluir tarefa');
		await expect(painel(page).getByText(/^Tarefa concluída: /)).toBeVisible();
		await expect(tarefa).toHaveCount(0);
		await expect(painel(page).locator('.asa.joinha')).toHaveCount(2);
		await expect(painel(page).locator('.asa.joinha').last()).toHaveCSS('opacity', '1');
		expect(await joinhas()).toBe(1);

		await page.goto('/responsabilidades', { waitUntil: 'networkidle' });
		await tela.getByRole('tab', { name: 'Escala por encontro' }).click();
		const seletor = tela.getByRole('combobox', { name: 'Encontro' });
		await seletor.selectOption(
			(await seletor.locator('option', { hasText: 'Noite do Asa' }).getAttribute('value'))!
		);
		await pedir(page, 'Coloca o João Vitor na escala da Noite do Asa');
		await cartao(page, 'Colocar na escala').getByLabel('Função').selectOption({ index: 1 });
		await tocar(page, 'Colocar na escala');
		await expect(painel(page).getByText(/^Escala atualizada: /)).toBeVisible();
		await expect(tela.getByRole('listitem').filter({ hasText: JOAO })).toBeVisible();
		// "Ver escala" abre a daquele encontro mesmo para quem já está na tela.
		await fechar(page);
		await seletor.selectOption({ index: 0 });
		await tela.getByRole('tab', { name: /^Minhas/ }).click();
		await page.getByRole('button', { name: 'Asa, assistente', exact: true }).click();
		await painel(page).getByRole('link', { name: 'Ver escala' }).click();
		await expect(painel(page)).toHaveCount(0);
		await expect(seletor.locator('option:checked')).toContainText('Noite do Asa');
		await expect(tela.getByRole('listitem').filter({ hasText: JOAO })).toBeVisible();

		await cancelarPelaApi(page, link!.split('/').at(-1)!);
		erros.verificar();
	});
});
