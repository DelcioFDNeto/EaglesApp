import { expect, test, type Page } from '@playwright/test';
import {
	abrirCelular,
	aceitarConvite,
	autorizacao,
	avisoDoEmblema,
	conselheiroDoSubgrupo,
	convidarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	entregarEmblemaPelaApi,
	escalarPelaApi,
	monitorarErros,
	pngDeTeste,
	responder,
	verificarSemOverflow
} from './helpers';

const JOAO = 'João Vitor Cavalcanti';
const LETICIA = 'Letícia Ferreira dos Santos';

const secaoDe = (tela: Page) => tela.getByRole('region', { name: 'Seus emblemas' });
const ganhosDe = (tela: Page) =>
	secaoDe(tela).getByRole('list', { name: 'Seus emblemas' }).getByRole('button');
const naCartaDe = (tela: Page) =>
	tela
		.getByRole('article', { name: 'Seu cartão Eagles' })
		.getByRole('list', { name: 'Emblemas' })
		.getByRole('listitem');

/** Abre a página de um emblema pela lista. */
async function abrirEmblema(page: Page, nome: string): Promise<void> {
	await page.goto('/emblemas', { waitUntil: 'networkidle' });
	await page.getByRole('main').getByRole('link', { name: nome }).click();
	await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
}

const quemTem = (page: Page) => page.getByRole('region', { name: 'Quem tem' });

/** Os que a API ainda acha que o app não mostrou, na próxima vez que ele perguntar. */
const aindaNovos = async (tela: Page): Promise<string[]> => {
	const conferido = await tela.waitForResponse(
		(r) => r.url().endsWith('/api/emblemas/conferir') && r.request().method() === 'POST'
	);
	return (await conferido.json()).novos.map((e: { nome: string }) => e.nome);
};

test.describe('E2E 31 — Emblemas', () => {
	test('quem faz ganha: resposta, ficha e foto do encontro, e a carta é de quem escolhe', async ({
		page,
		browser
	}) => {
		test.setTimeout(90_000);
		await entrarComo(page, 'ana@eagles.local');
		const encontro = await criarPelaApi(page, {
			title: 'PG dos emblemas (E2E)',
			startsAt: daquiADias(8, 19, 0).toISOString()
		});
		const { convite } = await convidarPelaApi(page, 'Beltrana Ramos', '(91) 98877-1031');
		const { tela, fechar } = await abrirCelular(browser);
		await tela.goto(convite, { waitUntil: 'networkidle' });
		await aceitarConvite(tela);

		// "Não vou" também vale: o emblema é por avisar.
		await tela.goto(`/eventos/${encontro}`, { waitUntil: 'networkidle' });
		await responder(tela, 'Não vou');
		const palavra = avisoDoEmblema(tela, 'Palavra dada');
		await expect(palavra).toContainText('Responder se vai a um encontro.');
		await verificarSemOverflow(tela, 'aviso de emblema');
		await palavra.getByRole('link', { name: 'Ver no perfil' }).click();
		await tela.waitForURL(/\/perfil#emblemas$/);
		await expect(palavra).toHaveCount(0);
		await expect(secaoDe(tela).getByRole('heading', { name: 'Seus emblemas' })).toBeFocused();
		await expect(ganhosDe(tela)).toHaveText(['Palavra dada']);
		await expect(naCartaDe(tela)).toHaveText(['Palavra dada']);
		await verificarSemOverflow(tela, 'perfil com emblemas');

		// Do que falta ganhar direto ao campo do perfil.
		const faltam = secaoDe(tela).getByRole('list', { name: 'Para ganhar' });
		await faltam.getByRole('button', { name: 'Vestiu a camisa' }).click();
		const folha = tela.getByRole('dialog', { name: 'Vestiu a camisa' });
		await folha.getByRole('button', { name: 'Completar a ficha' }).click();
		await expect(tela.locator('#altura')).toBeFocused();
		await tela.locator('#altura').fill('168');
		await tela.locator('#peso').fill('61');
		await tela.locator('#lateralidade').selectOption('destro');
		await tela.locator('#camiseta').selectOption('M');
		await tela.getByRole('button', { name: 'Salvar alterações' }).click();
		await expect(avisoDoEmblema(tela, 'Vestiu a camisa')).toBeVisible();
		await expect(ganhosDe(tela)).toHaveText(['Vestiu a camisa', 'Palavra dada']);
		await expect(naCartaDe(tela)).toHaveText(['Vestiu a camisa', 'Palavra dada']);
		await expect(faltam.getByRole('button', { name: 'Vestiu a camisa' })).toHaveCount(0);

		// A pessoa tira um da carta, e a escolha fica.
		await ganhosDe(tela).filter({ hasText: 'Palavra dada' }).click();
		const mostrar = tela.getByRole('switch', { name: 'Mostrar na minha carta' });
		await expect(mostrar).toBeChecked();
		await mostrar.click();
		await expect(naCartaDe(tela)).toHaveText(['Vestiu a camisa']);
		await tela.reload({ waitUntil: 'networkidle' });
		await expect(ganhosDe(tela)).toHaveCount(2);
		await expect(naCartaDe(tela)).toHaveText(['Vestiu a camisa']);

		// Mudar a resposta não avisa outra vez.
		await tela.goto(`/eventos/${encontro}`, { waitUntil: 'networkidle' });
		await tela.getByRole('button', { name: 'Alterar resposta' }).click();
		const novos = aindaNovos(tela);
		await responder(tela, 'Confirmado');
		expect(await novos).toEqual([]);
		await expect(tela.locator('.avisos').getByRole('group')).toHaveCount(0);

		// A foto conta quando fica pronta.
		await tela.reload({ waitUntil: 'networkidle' });
		await tela.getByLabel('Adicionar fotos e vídeos').setInputFiles({
			name: 'momento.png',
			mimeType: 'image/png',
			buffer: await pngDeTeste()
		});
		await expect(avisoDoEmblema(tela, 'Olhar atento')).toBeVisible({ timeout: 30_000 });
		await fechar();
	});

	test('a liderança cria com regra, ajusta, para e apaga', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'ana@eagles.local');
		const minutosAtras = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
		const encontro = await criarPelaApi(page, {
			title: 'PG do som (E2E)',
			startsAt: minutosAtras(200),
			endsAt: minutosAtras(1)
		});
		await escalarPelaApi(page, encontro, JOAO);

		await page.goto('/emblemas', { waitUntil: 'networkidle' });
		await page.getByRole('link', { name: 'Novo emblema' }).click();
		const criar = page.getByRole('button', { name: 'Criar emblema' });
		await criar.click();
		await expect(page.getByText('Dê um nome ao emblema.')).toBeVisible();
		await expect(page.getByText('Diga como se ganha.')).toBeVisible();
		const nome = page.getByLabel('Nome');
		await expect(nome).toBeFocused();

		// Um nome que já existe: o que foi preenchido fica.
		await nome.fill('De casa');
		await page.getByRole('radio', { name: 'O app, sozinho' }).click();
		await page.getByLabel('Por qual motivo').selectOption({ label: 'Encontros em que serviu' });
		const quantos = page.getByLabel('A partir de quantos encontros');
		await quantos.fill('');
		await criar.click();
		await expect(page.getByText('Use um número inteiro.')).toBeVisible();
		await quantos.fill('1');
		await expect(page.getByLabel('Como se ganha')).toHaveValue('Servir em um encontro.');
		for (const desenho of ['Música', 'Hexágono', 'Azul']) {
			// O botão de rádio de verdade fica escondido sob o desenho.
			await page.locator('form label').filter({ hasText: desenho }).click();
			await expect(page.getByRole('radio', { name: desenho })).toBeChecked();
		}
		await verificarSemOverflow(page, 'novo emblema');
		await criar.click();
		await expect(page.getByRole('alert')).toContainText('Já existe um emblema com esse nome.');

		// Quem já fez ganha na hora.
		await nome.fill('Guardião do som (E2E)');
		await criar.click();
		await page.waitForURL(/\/emblemas\/[0-9a-f-]{36}$/);
		await expect(page.getByText(/^Emblema criado\. Já ganharam: \d+ pessoas?\.$/)).toBeVisible();
		const joao = quemTem(page).getByRole('listitem').filter({ hasText: JOAO });
		await expect(joao).toBeVisible();
		// O que o app deu, ninguém tira à mão.
		await expect(joao.getByRole('button')).toHaveCount(0);
		await verificarSemOverflow(page, 'emblema');

		// Sair sem salvar pergunta; ficar mantém o que foi escrito.
		await page.getByRole('link', { name: 'Editar' }).click();
		await nome.fill('Mesa de som (E2E)');
		await page.getByRole('main').getByRole('link', { name: 'Guardião do som (E2E)' }).click();
		const sair = page.getByRole('dialog', { name: 'Sair sem salvar?' });
		await sair.getByRole('button', { name: 'Cancelar' }).click();
		await expect(sair).toHaveCount(0);
		await expect(nome).toHaveValue('Mesa de som (E2E)');
		await page.getByRole('button', { name: 'Salvar' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mesa de som (E2E)');
		await expect(joao).toBeVisible();

		await page.getByRole('button', { name: 'Parar de entregar' }).click();
		await expect(page.getByRole('button', { name: 'Voltar a entregar' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Entregar', exact: true })).toHaveCount(0);
		await page.getByRole('main').getByRole('link', { name: 'Emblemas' }).click();
		const parados = page.getByRole('region', { name: 'Parados' });
		await parados.getByRole('link', { name: 'Mesa de som (E2E)' }).click();

		await page.getByRole('button', { name: 'Apagar' }).click();
		const apagar = page.getByRole('dialog', { name: 'Apagar Mesa de som (E2E)?' });
		await expect(apagar).toContainText('Não dá para desfazer');
		await apagar.getByRole('button', { name: 'Apagar' }).click();
		await page.waitForURL(/\/emblemas$/);
		await expect(page.getByRole('link', { name: 'De casa' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Mesa de som (E2E)' })).toHaveCount(0);

		// O único erro é o do nome repetido, que o próprio teste causa.
		expect(erros.consoleErrors.filter((e) => !/status of 409/.test(e))).toEqual([]);
		expect(erros.pageErrors).toEqual([]);
		expect(erros.serverErrors).toEqual([]);
	});

	test('a liderança entrega com o motivo, a carta cheia troca, e a ficha tira', async ({
		page,
		browser
	}) => {
		test.setTimeout(90_000);
		await entrarComo(page, 'ana@eagles.local');
		for (const nome of ['Um (E2E)', 'Dois (E2E)', 'Três (E2E)']) {
			await entregarEmblemaPelaApi(page, nome, [LETICIA]);
		}

		// Pela tela: a busca não liga para acento, e quem já tem sai da lista.
		await abrirEmblema(page, 'Mão estendida');
		await page.getByRole('button', { name: 'Entregar', exact: true }).click();
		const folha = page.getByRole('dialog', { name: 'Entregar Mão estendida' });
		await expect(folha.getByRole('button', { name: 'Entregar' })).toBeDisabled();
		const busca = folha.getByLabel('Para quem');
		await busca.fill('leticia');
		await folha.getByRole('checkbox', { name: LETICIA }).check();
		await busca.fill('joao');
		await folha.getByRole('checkbox', { name: JOAO }).check();
		await folha.getByLabel(/^Por quê/).fill('Montaram o som do retiro.');
		await folha.getByRole('button', { name: 'Entregar a 2 pessoas' }).click();
		await expect(page.getByText('Mão estendida entregue a 2 pessoas.')).toBeVisible();
		const leticia = quemTem(page).getByRole('listitem').filter({ hasText: LETICIA });
		await expect(leticia).toContainText('“Montaram o som do retiro.”');
		await expect(leticia).toContainText('por Ana Beatriz Nogueira');
		await page.getByRole('button', { name: 'Entregar', exact: true }).click();
		await expect(folha.getByRole('checkbox', { name: 'Pedro' })).toBeVisible();
		await expect(folha.getByRole('checkbox', { name: LETICIA })).toHaveCount(0);
		await folha.getByRole('button', { name: 'Fechar' }).click();

		// Vários de uma vez chegam num aviso só.
		const { tela, fechar } = await abrirCelular(browser);
		await entrarComo(tela, 'leticia@eagles.local');
		const aviso = avisoDoEmblema(tela, 'Mão estendida');
		await expect(aviso).toContainText(/Você ganhou \d+ emblemas/);
		await verificarSemOverflow(tela, 'aviso de vários emblemas');
		await tela.keyboard.press('Escape');
		await expect(aviso).toHaveCount(0);

		// A carta mostra os três mais recentes. O quarto entra no lugar de um deles.
		const jaVistos = aindaNovos(tela);
		await tela.goto('/perfil', { waitUntil: 'networkidle' });
		expect(await jaVistos).toEqual([]);
		await expect(naCartaDe(tela)).toHaveText(['Mão estendida', 'Três (E2E)', 'Dois (E2E)']);
		await ganhosDe(tela).filter({ hasText: 'Um (E2E)' }).click();
		const detalhe = tela.getByRole('dialog', { name: 'Um (E2E)' });
		await expect(detalhe).toContainText('Sua carta já tem três.');
		await verificarSemOverflow(tela, 'troca na carta');
		await detalhe.getByRole('button', { name: 'Trocar Três (E2E) por Um (E2E)' }).click();
		await expect(detalhe.getByRole('switch', { name: 'Mostrar na minha carta' })).toBeChecked();
		await expect(naCartaDe(tela)).toHaveText(['Mão estendida', 'Um (E2E)', 'Dois (E2E)']);
		await detalhe.getByRole('button', { name: 'Fechar' }).click();
		await ganhosDe(tela).filter({ hasText: 'Mão estendida' }).click();
		const mao = tela.getByRole('dialog', { name: 'Mão estendida' });
		await expect(mao).toContainText('Montaram o som do retiro.');
		await expect(mao).toContainText('Entregue pela liderança em');

		// Na ficha, a liderança tira o que entregou.
		await leticia.getByRole('link', { name: LETICIA }).click();
		const naFicha = page.getByRole('region', { name: 'Emblemas', exact: true });
		await naFicha.getByRole('button', { name: 'Mão estendida' }).click();
		await page
			.getByRole('dialog', { name: 'Mão estendida' })
			.getByRole('button', { name: 'Tirar de Letícia' })
			.click();
		await page.getByRole('dialog').getByRole('button', { name: 'Tirar', exact: true }).click();
		await expect(page.getByText('Letícia não tem mais o emblema Mão estendida.')).toBeVisible();
		await expect(naFicha.getByRole('button', { name: 'Mão estendida' })).toHaveCount(0);
		await tela.reload({ waitUntil: 'networkidle' });
		await expect(naCartaDe(tela)).toHaveText(['Um (E2E)', 'Dois (E2E)']);
		await fechar();
	});

	test('conselheiro do subgrupo entrega só a quem é dele, e o membro não vê a tela', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const { id, convite } = await convidarPelaApi(page, 'Fulana Prado', '(91) 98877-1032');
		await conselheiroDoSubgrupo(page, id, 'Subgrupo A');

		const conselheira = await abrirCelular(browser);
		await conselheira.tela.goto(convite, { waitUntil: 'networkidle' });
		await aceitarConvite(conselheira.tela);
		await abrirEmblema(conselheira.tela, 'Trouxe um amigo');
		await expect(conselheira.tela.getByRole('link', { name: 'Editar' })).toHaveCount(0);
		await expect(conselheira.tela.getByRole('button', { name: 'Apagar' })).toHaveCount(0);
		await conselheira.tela.getByRole('button', { name: 'Entregar', exact: true }).click();
		const folha = conselheira.tela.getByRole('dialog', { name: 'Entregar Trouxe um amigo' });
		await folha.getByRole('checkbox', { name: JOAO }).check();
		// A Letícia é do outro subgrupo.
		await expect(folha.getByRole('checkbox', { name: LETICIA })).toHaveCount(0);
		await folha.getByRole('button', { name: 'Entregar a 1 pessoa' }).click();
		await expect(quemTem(conselheira.tela)).toContainText('por Fulana Prado');
		await conselheira.tela.goto('/menu', { waitUntil: 'networkidle' });
		await conselheira.tela
			.getByRole('main')
			.getByRole('link')
			.filter({ hasText: /^\s*Emblemas/ })
			.click();
		await expect(conselheira.tela.getByRole('link', { name: 'Trouxe um amigo' })).toBeVisible();
		await expect(conselheira.tela.getByRole('link', { name: 'Novo emblema' })).toHaveCount(0);
		await conselheira.fechar();

		const { tela, fechar } = await abrirCelular(browser);
		await entrarComo(tela, 'joao@eagles.local');
		const negado = await tela.request.get('/api/emblemas', { headers: await autorizacao(tela) });
		expect(negado.status()).toBe(403);
		await tela.goto('/menu', { waitUntil: 'networkidle' });
		const modulos = tela.getByRole('main').getByRole('link');
		await expect(modulos.filter({ hasText: /^\s*Hall da Fama/ })).toBeVisible();
		await expect(modulos.filter({ hasText: /^\s*Emblemas/ })).toHaveCount(0);
		await fechar();
	});
});
