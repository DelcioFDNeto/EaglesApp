import { expect, test, type Locator, type Page } from '@playwright/test';
import { entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

const ANUNCIAR_CATEGORIAS = 'Anunciar categorias (1 por 1) após os troféus';
const ROLAR_CREDITOS = 'Rolar os créditos no fim com cada categoria e vencedor';

/** Abre o Estúdio 3D no Hall. Na aba Troféus, as abas da cerimônia ficam atrás de um botão. */
async function abrirEstudioNoHall(page: Page) {
	await page.getByRole('button', { name: 'Estúdio 3D' }).click();
	const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
	await expect(estudio).toBeVisible();
	await estudio.getByRole('button', { name: /Mostrar opções de cerimônia/ }).click();
	return estudio;
}

/** Abre o Estúdio 3D no Hall e vai para a aba Encerramento. */
async function abrirAbaEncerramento(page: Page) {
	const estudio = await abrirEstudioNoHall(page);
	await estudio.getByRole('button', { name: 'Encerramento', exact: true }).click();
	return estudio;
}

/** Na aba Intro do estúdio, liga o anúncio das categorias da noite. */
async function anunciarCategorias(estudio: Locator) {
	await estudio.getByRole('button', { name: 'Intro', exact: true }).click();
	// O desenho do interruptor cobre a caixa: o toque é no texto, como faz uma pessoa.
	await estudio.getByText(ANUNCIAR_CATEGORIAS).click();
	await expect(estudio.getByLabel(ANUNCIAR_CATEGORIAS)).toBeChecked();
}

type RegistroTeste = { nomeGrupo: null; venceu: boolean; membros: { nome: string }[] };
type CategoriaTeste = { nome: string; tituloTematico?: string; registros: RegistroTeste[] };

/** Cria a premiação do ano pela API e grava as categorias (rascunho). */
async function criarPremiacaoPelaApi(page: Page, ano: number, categorias: CategoriaTeste[]) {
	const token = await page.evaluate(() => localStorage.getItem('eagles_token'));
	const headers = { Authorization: `Bearer ${token}` };
	const criada = await page.request.post('/api/hall/premiacoes', {
		headers,
		data: { ano, copiarAnterior: false }
	});
	expect(criada.status()).toBe(201);
	const salva = await page.request.put(`/api/hall/premiacoes/${ano}`, {
		headers,
		data: { revisao: 0, categorias }
	});
	expect(salva.status()).toBe(200);
}

const digitado = (nome: string, venceu: boolean): RegistroTeste => ({
	nomeGrupo: null,
	venceu,
	membros: [{ nome }]
});

/** Categorias com títulos temáticos longos (58 caracteres) e dois vencedores digitados em cada. */
function categoriasDeTeste(n: number): CategoriaTeste[] {
	return Array.from({ length: n }, (_, k) => {
		const i = k + 1;
		const ii = String(i).padStart(2, '0');
		return {
			nome: `Categoria de teste ${i}`,
			tituloTematico: `Capítulo ${ii}: A Longa Jornada Pelas Terras Geladas do Norte`,
			registros: [digitado(`Fulano ${i}`, true), digitado(`Beltrana ${i}`, true)]
		};
	});
}

/** Avança com a seta até o anúncio para leitor de tela ter o texto. */
async function avancarAte(page: Page, texto: string, tentativas = 14) {
	const anuncio = page.locator('p.anuncio');
	for (let i = 0; i < tentativas; i++) {
		if (((await anuncio.textContent())?.trim() ?? '') === texto) return;
		await page.keyboard.press('ArrowRight');
		await page.waitForTimeout(700);
	}
	await expect(anuncio).toHaveText(texto);
}

/** O cabeçalho da categoria termina acima de cada card (caixas medidas na tela). */
async function cabecaAcimaDe(page: Page, seletorDoCard: string) {
	const cabeca = await page.locator('.cena .cabeca').boundingBox();
	const cards = page.locator(seletorDoCard);
	const total = await cards.count();
	expect(total).toBeGreaterThan(0);
	for (let i = 0; i < total; i++) {
		const card = await cards.nth(i).boundingBox();
		expect(cabeca!.y + cabeca!.height, `${seletorDoCard} ${i}`).toBeLessThanOrEqual(card!.y + 0.5);
	}
}

/** Cada elemento do seletor cabe inteiro no palco. */
async function cabeNoPalco(page: Page, seletor: string) {
	const palco = await page.locator('.palco').boundingBox();
	const itens = page.locator(seletor);
	const total = await itens.count();
	expect(total).toBeGreaterThan(0);
	for (let i = 0; i < total; i++) {
		const caixa = await itens.nth(i).boundingBox();
		expect(caixa!.x, `${seletor} ${i}`).toBeGreaterThanOrEqual(palco!.x - 0.5);
		expect(caixa!.y, `${seletor} ${i}`).toBeGreaterThanOrEqual(palco!.y - 0.5);
		expect(caixa!.x + caixa!.width, `${seletor} ${i}`).toBeLessThanOrEqual(
			palco!.x + palco!.width + 0.5
		);
		expect(caixa!.y + caixa!.height, `${seletor} ${i}`).toBeLessThanOrEqual(
			palco!.y + palco!.height + 0.5
		);
	}
}

/** Cada elemento do seletor termina acima do rodapé das telas (caixas medidas na tela). */
async function acimaDoRodape(page: Page, seletor: string) {
	const rodape = await page.locator('.rodape-palco').boundingBox();
	const itens = page.locator(seletor);
	const total = await itens.count();
	expect(total).toBeGreaterThan(0);
	for (let i = 0; i < total; i++) {
		const caixa = await itens.nth(i).boundingBox();
		expect(caixa!.y + caixa!.height, `${seletor} ${i}`).toBeLessThanOrEqual(rodape!.y + 0.5);
	}
}

/** O ponto mais baixo da franja do bandô, em pixels do palco de 1280×720. */
const FRANJA_DO_BANDO_PX = 145;

/** O elemento começa abaixo da franja do bandô (caixa medida na tela, em pixels do palco). */
async function abaixoDoBando(page: Page, seletor: string) {
	const palco = await page.locator('.palco').boundingBox();
	const caixa = await page.locator(seletor).boundingBox();
	const topo = ((caixa!.y - palco!.y) * 720) / palco!.height;
	expect(topo, seletor).toBeGreaterThanOrEqual(FRANJA_DO_BANDO_PX);
}

/**
 * Com a barra de controles à vista, os botões dela que ficam sobre o texto do rodapé (se o
 * rodapé aparece). Com a barra escondida, nenhum.
 */
async function botoesSobreORodape(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const barra = document.querySelector('.controles');
		const rodape = document.querySelector('.rodape-palco');
		if (!barra || !rodape || Number(getComputedStyle(barra).opacity) < 0.5) return [];
		const estilo = getComputedStyle(rodape);
		if (estilo.visibility === 'hidden' || Number(estilo.opacity) < 0.05) return [];
		const faixa = document.createRange();
		faixa.selectNodeContents(rodape);
		const r = faixa.getBoundingClientRect();
		return [...barra.querySelectorAll('button')]
			.map((b) => ({ texto: b.textContent?.trim() ?? '', c: b.getBoundingClientRect() }))
			.filter(
				({ c }) =>
					c.width > 0 &&
					c.left < r.right &&
					c.right > r.left &&
					c.top < r.bottom &&
					c.bottom > r.top
			)
			.map(({ texto }) => texto);
	});
}

/** Liga, no ajuste pessoal do estúdio, o anúncio das categorias da noite. */
async function ligarAnuncioDasCategorias(page: Page) {
	await page.goto('/hall-da-fama?visao=detalhe', { waitUntil: 'networkidle' });
	const estudio = await abrirEstudioNoHall(page);
	await anunciarCategorias(estudio);
	await page.keyboard.press('Escape');
	await expect(estudio).toHaveCount(0);
}

/** Um rodapé perto do limite de 80 caracteres, para medir com a barra de controles à vista. */
const RODAPE_LONGO =
	'Edição de testes: uma noite para celebrar a caminhada de cada pessoa da equipe';

test.describe('E2E 18 — Título temático e encerramento do Eagles Awards', () => {
	test('estúdio: a aba Encerramento guarda os textos da noite e cabe no celular', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama?visao=detalhe', { waitUntil: 'networkidle' });

		const estudio = await abrirAbaEncerramento(page);
		await estudio.getByLabel('Despedida', { exact: true }).fill('Até a próxima temporada');
		await estudio.getByLabel('Mensagem', { exact: true }).fill('Obrigado por esta noite');
		await estudio.getByLabel('Rodapé das telas', { exact: true }).fill('Edição de testes');
		await estudio.getByText(ROLAR_CREDITOS).click();
		await expect(estudio.getByLabel(ROLAR_CREDITOS)).not.toBeChecked();
		await verificarSemOverflow(page, 'estudio-encerramento-390');

		await page.reload({ waitUntil: 'networkidle' });
		const depois = await abrirAbaEncerramento(page);
		await expect(depois.getByLabel('Despedida', { exact: true })).toHaveValue(
			'Até a próxima temporada'
		);
		await expect(depois.getByLabel('Mensagem', { exact: true })).toHaveValue(
			'Obrigado por esta noite'
		);
		await expect(depois.getByLabel('Rodapé das telas', { exact: true })).toHaveValue(
			'Edição de testes'
		);
		await expect(depois.getByLabel(ROLAR_CREDITOS)).not.toBeChecked();
		erros.verificar();
	});

	test('título temático: do cadastro à cerimônia e aos cards de resultados', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 6;

		await page.goto('/hall-da-fama/premiacoes', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Criar premiação' }).click();
		const criar = page.getByRole('dialog', { name: 'Criar premiação' });
		await criar.getByLabel('Ano').fill(String(ano));
		await criar.getByRole('button', { name: 'Criar' }).click();
		await expect(
			page.getByRole('heading', { level: 1, name: `Eagles Awards ${ano}` })
		).toBeVisible();
		await page.getByRole('button', { name: 'Adicionar categoria' }).click();
		await page.getByLabel('Nome da categoria').fill('Liderança');
		await page.getByLabel('Título temático (opcional)').fill('A Grande Estreia');
		for (const nome of ['Fulano de Tal', 'Ciclano Souza']) {
			await page.getByRole('button', { name: 'Adicionar registro' }).click();
			const folha = page.getByRole('dialog', { name: 'Novo registro' });
			await folha.getByRole('radio', { name: 'Nome digitado' }).click();
			await folha.getByLabel('Nome', { exact: true }).fill(nome);
			await folha.getByRole('button', { name: 'Salvar registro' }).click();
		}
		await page
			.getByRole('group', { name: 'Vencedores de Liderança' })
			.getByRole('checkbox', { name: 'Fulano de Tal' })
			.check();
		await page.getByRole('button', { name: 'Salvar alterações' }).click();
		await expect(page.getByRole('link', { name: 'Abrir cerimônia' })).toBeVisible();
		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.getByLabel('Título temático (opcional)')).toHaveValue('A Grande Estreia');

		await ligarAnuncioDasCategorias(page);
		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Começar' }).click();
		await avancarAte(page, 'Categorias desta noite: Liderança');
		await expect(page.locator('.item-cat-anuncio')).toContainText('A Grande Estreia');
		await avancarAte(page, 'Categoria: A Grande Estreia — Liderança');
		await expect(page.locator('.titulo-categoria')).toContainText('A Grande Estreia');
		await expect(page.locator('.nome-sob-titulo')).toHaveText('Liderança');
		await avancarAte(page, 'Indicados: Fulano de Tal e Ciclano Souza');
		await expect(page.locator('.cena .cabeca')).toContainText('A Grande Estreia');
		await cabecaAcimaDe(page, '.card');
		await avancarAte(page, 'Vencedor: Fulano de Tal');
		await cabecaAcimaDe(page, '.card.vence');

		const publicar = page.getByRole('button', { name: 'Publicar resultados' });
		for (let i = 0; i < 8 && !(await publicar.isVisible()); i++) {
			await page.keyboard.press('ArrowRight');
			await page.waitForTimeout(700);
		}
		await publicar.click();
		await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
		await expect(page.getByText('Resultados publicados')).toBeVisible();

		// A cerimônia pediu tela cheia ao começar, e a janela em tela cheia não muda de tamanho.
		await page.evaluate(async () => {
			if (document.fullscreenElement) await document.exitFullscreen();
		});
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/hall-da-fama?aba=premios&ano=${ano}`, { waitUntil: 'networkidle' });
		const card = page.getByRole('button', { name: /^Liderança: Fulano de Tal/ });
		await expect(card).toBeVisible();
		await expect(card).toContainText('A Grande Estreia');
		await verificarSemOverflow(page, 'cards-tema-390');
		erros.verificar();
	});

	test('título temático: o painel com 15 categorias cabe no palco abaixo do bandô, e com 30 não mostra o título', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const base = new Date().getFullYear();
		await criarPremiacaoPelaApi(page, base - 7, categoriasDeTeste(15));
		await criarPremiacaoPelaApi(page, base - 8, categoriasDeTeste(30));
		await ligarAnuncioDasCategorias(page);

		for (const [ano, n, temas] of [
			[base - 7, 15, 15],
			[base - 8, 30, 0]
		] as const) {
			await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
			await page.getByRole('button', { name: 'Começar' }).click();
			const nomes = Array.from({ length: n }, (_, k) => `Categoria de teste ${k + 1}`);
			const juntos = `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
			await avancarAte(page, `Categorias desta noite: ${juntos}`);
			await expect(page.locator('.item-cat-anuncio')).toHaveCount(n);
			await cabeNoPalco(page, '.item-cat-anuncio');
			await abaixoDoBando(page, '.anuncio-cabeca');
			await expect(page.locator('.cat-tema')).toHaveCount(temas);
		}
		erros.verificar();
	});

	test('encerramento: a despedida e a mensagem da equipe; com movimento, a águia volta e os fogos passam na frente da cortina', async ({
		page
	}) => {
		test.setTimeout(90_000);
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 9;
		await criarPremiacaoPelaApi(page, ano, [
			{
				nome: 'Liderança',
				registros: [digitado('Fulano de Tal', true), digitado('Ciclano Souza', false)]
			}
		]);

		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		await page.getByLabel('Começar por').selectOption({ label: 'Liderança' });
		await page.getByRole('button', { name: 'Começar' }).click();

		await page.keyboard.press('c');
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
		await estudio.getByRole('button', { name: 'Encerramento', exact: true }).click();
		await estudio.getByLabel('Despedida').fill('Até a próxima temporada');
		await estudio.getByLabel('Mensagem').fill('Obrigado por esta noite');
		await page.keyboard.press('Escape');
		await expect(estudio).toBeHidden();

		const despedida = 'Até a próxima temporada — Obrigado por esta noite';
		await avancarAte(page, despedida);
		await expect(page.locator('.fim')).toContainText('Até a próxima temporada');
		await expect(page.locator('.mensagem-encerramento')).toContainText('Obrigado por esta noite');

		// Com movimento: a águia mergulha de volta, pousa, e os fogos sobem acima da cortina.
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.keyboard.press('Escape');
		await page.getByLabel('Começar por').selectOption({ label: 'Liderança' });
		await page.getByRole('button', { name: 'Começar' }).click();
		await avancarAte(page, despedida, 25);
		await expect
			.poll(() =>
				page
					.locator('img.voo-encerramento')
					.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
			)
			.toBe(true);
		await expect(page.locator('img.aguia-pousada')).toBeVisible();
		await expect(page.locator('.particulas-palco')).toHaveClass(/acima-da-cortina/);
		erros.verificar();
	});

	test('créditos: parados e dentro do palco com 30 categorias e publicar neles; com movimento, sobem; voltar não repete o mergulho', async ({
		page
	}) => {
		test.setTimeout(120_000);
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 10;
		await criarPremiacaoPelaApi(page, ano, categoriasDeTeste(30));

		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		await page.getByLabel('Começar por').selectOption({ label: 'Categoria de teste 30' });
		await page.getByRole('button', { name: 'Começar' }).click();
		await avancarAte(page, 'Fim da premiação');
		await expect(page.getByRole('button', { name: 'Publicar resultados' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Ver créditos' })).toBeVisible();

		await avancarAte(page, 'Créditos da noite');
		const creditos = page.locator('.credito');
		await expect(creditos).toHaveCount(30);
		await expect(creditos.first()).toContainText('Capítulo 01');
		await expect(creditos.first()).toContainText('Categoria de teste 1');
		await expect(creditos.first()).toContainText('Fulano 1 e Beltrana 1');
		await expect(page.locator('.creditos')).toHaveClass(/parado/);
		await cabeNoPalco(page, '.credito');
		await cabeNoPalco(page, '.creditos-fecho');
		await expect(page.getByRole('button', { name: 'Publicar resultados' })).toBeVisible();

		// Com movimento: os créditos sobem, com as partículas na frente da cortina.
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.keyboard.press('Escape');
		await page.getByLabel('Começar por').selectOption({ label: 'Categoria de teste 30' });
		await page.getByRole('button', { name: 'Começar' }).click();
		await avancarAte(page, 'Créditos da noite', 25);
		const rolo = page.locator('.creditos-rolo.rolando');
		await expect(rolo).toHaveCount(1);
		expect(await rolo.evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none');
		await expect(page.locator('.particulas-palco')).toHaveClass(/acima-da-cortina/);

		// Mudar o ritmo no estúdio com o rolo andando: ele acelera de onde está, sem pular.
		await page.keyboard.press('c');
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
		await estudio.getByRole('button', { name: 'Tempos', exact: true }).click();
		await expect(estudio.getByLabel('Ritmo global das animações')).toBeVisible();
		await page.waitForTimeout(2000);
		const troca = await page.evaluate(async () => {
			const el = document.querySelector('.creditos-rolo') as HTMLElement;
			const ritmo = [...document.querySelectorAll('input[type="range"]')].find((i) =>
				i.closest('label')?.textContent?.includes('Ritmo global das animações')
			) as HTMLInputElement;
			const y = () => new DOMMatrix(getComputedStyle(el).transform).m42;
			const quadro = () => new Promise((ok) => requestAnimationFrame(() => ok(null)));
			await quadro();
			const antes = y();
			ritmo.value = '2';
			ritmo.dispatchEvent(new Event('input', { bubbles: true }));
			await quadro();
			await quadro();
			await quadro();
			const depois = y();
			const t0 = performance.now();
			await new Promise((ok) => setTimeout(ok, 1000));
			const pxPorSegundo = ((depois - y()) * 1000) / (performance.now() - t0);
			return { antes, depois, pxPorSegundo };
		});
		expect(Math.abs(troca.depois - troca.antes)).toBeLessThan(30);
		expect(troca.pxPorSegundo).toBeGreaterThan(70);
		await page.keyboard.press('Escape');
		await expect(estudio).toBeHidden();

		// Voltar dos créditos mostra o encerramento pronto, sem repetir o mergulho.
		await page.keyboard.press('ArrowLeft');
		await expect(page.locator('p.anuncio')).toHaveText('Fim da premiação');
		await expect(page.locator('img.voo-encerramento')).toHaveCount(0);
		erros.verificar();
	});

	test('rodapé: aparece nas telas das categorias sem encostar na grade, nos cards nem na barra, e some na abertura, no encerramento e nos créditos', async ({
		page
	}) => {
		test.setTimeout(120_000);
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 11;
		await criarPremiacaoPelaApi(page, ano, categoriasDeTeste(30));

		// O painel de categorias entra na sequência no "Começar": o estúdio abre no preparo.
		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Estúdio 3D' }).click();
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
		await anunciarCategorias(estudio);
		await estudio.getByRole('button', { name: 'Encerramento', exact: true }).click();
		await estudio.getByLabel('Rodapé das telas').fill(RODAPE_LONGO);
		await page.keyboard.press('Escape');
		await expect(estudio).toBeHidden();

		await page.getByRole('button', { name: 'Começar' }).click();
		const rodape = page.locator('.rodape-palco');
		await expect(page.locator('p.anuncio')).toHaveText(`Eagles Awards ${ano}`);
		await expect(rodape).toHaveCount(0);

		const nomes = Array.from({ length: 30 }, (_, k) => `Categoria de teste ${k + 1}`);
		await avancarAte(
			page,
			`Categorias desta noite: ${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`
		);
		await expect(rodape).toBeVisible();
		await expect(rodape).toHaveText(RODAPE_LONGO);
		await acimaDoRodape(page, '.item-cat-anuncio');

		// Com a barra à vista (pelo mouse ou pelo foco num botão dela), nenhum botão fica por
		// cima do rodapé; com a barra escondida, ele volta.
		await page.mouse.move(640, 360);
		await page.mouse.move(660, 380);
		await expect.poll(() => botoesSobreORodape(page), { timeout: 1500 }).toEqual([]);
		const voltar = page.locator('.controles').getByRole('button', { name: 'Voltar' });
		await voltar.focus();
		await page.waitForTimeout(3500);
		await expect(page.locator('.controles')).toHaveClass(/escondidos/);
		await expect.poll(() => botoesSobreORodape(page), { timeout: 1500 }).toEqual([]);
		await voltar.blur();
		await expect(rodape).toBeVisible();

		await avancarAte(page, 'Vencedores: Fulano 1 e Beltrana 1');
		await expect(rodape).toBeVisible();
		await acimaDoRodape(page, '.card.vence');

		await page.keyboard.press('Escape');
		await page.getByLabel('Começar por').selectOption({ label: 'Categoria de teste 30' });
		await page.getByRole('button', { name: 'Começar' }).click();
		await avancarAte(page, 'Fim da premiação');
		await expect(rodape).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Ver créditos' })).toBeVisible();
		await avancarAte(page, 'Créditos da noite');
		await expect(rodape).toHaveCount(0);
		erros.verificar();
	});
});
