import { expect, test, type Browser, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
	autorizacao,
	convidarPelaApi,
	entrarComo,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

/** O que faz a pessoa chegar ao fim da ficha: nada trava, nada se perde e nada confunde. */

let link = '';

const titulo = (p: Page, nome: string | RegExp) => p.getByRole('heading', { level: 1, name: nome });
/** O botão que leva adiante, no pé da ficha. */
const botao = (p: Page) => p.locator('.rodape button[type="submit"]');

/** O celular de quem recebeu o link, com a consulta de CEP simulada (o ViaCEP é de fora). */
async function abrirFicha(browser: Browser) {
	const contexto = await browser.newContext({
		viewport: { width: 390, height: 844 },
		isMobile: true,
		hasTouch: true,
		// O service worker faria a consulta do CEP por fora da simulação.
		serviceWorkers: 'block'
	});
	const p = await contexto.newPage();
	const erros = monitorarErros(p);
	await p.route('**/api/cadastro/publico/*/cep/*', (rota) => {
		const existe = !rota.request().url().endsWith('/99999999');
		return rota.fulfill({
			status: existe ? 200 : 404,
			contentType: 'application/json',
			body: JSON.stringify(
				existe
					? { encontrado: true, bairro: 'Nazaré', cidade: 'Belém', uf: 'PA' }
					: { encontrado: false }
			)
		});
	});
	await p.goto('/entrar', { waitUntil: 'networkidle' });
	await p.goto(link, { waitUntil: 'networkidle' });
	return { p, erros, fechar: () => contexto.close() };
}

/**
 * Um toque a menos de 300 ms da troca de etapa é o segundo de quem tocou duas vezes, e a ficha o
 * ignora: o teste respira como uma pessoa.
 */
const respirar = (p: Page) => p.waitForTimeout(320);

/** Toca no botão da etapa e espera a próxima estar no lugar. */
async function seguir(p: Page, proxima: string | RegExp, rotulo = 'Continuar') {
	await respirar(p);
	await p.getByRole('button', { name: rotulo, exact: true }).tap();
	await expect(titulo(p, proxima)).toBeFocused();
}

async function preencherVoce(p: Page) {
	await seguir(p, 'Quem é você?', 'Começar');
	await p.locator('#nome').fill('Fulano de Tal');
	await p.locator('#nascimento').pressSequentially('12031999');
	await expect(p.locator('#nascimento-nota')).toHaveText(/\d+ anos/);
}

async function preencherAteRegiao(p: Page) {
	await preencherVoce(p);
	await seguir(p, 'Fulano, qual é o seu celular?');
	await p.locator('#telefone').pressSequentially('91988887766');
	await seguir(p, 'Onde você mora?');
}

/** Metade de cima vermelha, metade de baixo azul: dá para saber que parte ficou no quadro. */
const fotoDeDuasCores = () =>
	sharp({ create: { width: 600, height: 1200, channels: 3, background: '#c81e1e' } })
		.composite([
			{
				input: {
					create: { width: 600, height: 600, channels: 3, background: '#1e3cc8' }
				},
				top: 600,
				left: 0
			}
		])
		.jpeg()
		.toBuffer();

/** A cor média de uma imagem da página: [vermelho, verde, azul]. */
const corDe = (p: Page, seletor: string) =>
	p.locator(seletor).evaluate(async (img: HTMLImageElement) => {
		await img.decode();
		const tela = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
		const ctx = tela.getContext('2d')!;
		ctx.drawImage(img, 0, 0, 1, 1);
		return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
	});

test.describe('E2E 25 — Ficha até o fim', () => {
	test.beforeAll(async ({ browser }) => {
		const lider = await browser.newPage();
		await entrarComo(lider, 'ana@eagles.local');
		const headers = await autorizacao(lider);
		const criado = await lider.request.post('/api/cadastro/link', { headers, data: {} });
		expect(criado.ok(), await criado.text()).toBe(true);
		link = `/cadastro/${(await criado.json()).link.token}`;
		await lider.close();
	});

	test('do começo ao fim: sabe para onde vão os dados, cada etapa cabe na tela, muda, envia e reabre', async ({
		browser
	}) => {
		test.setTimeout(90_000);
		const { p, erros, fechar } = await abrirFicha(browser);

		// Antes de tudo: é uso interno, sem precisar rolar, e quem vê o quê.
		const aviso = p.getByRole('region', { name: 'Uso 100% interno' });
		await expect(aviso).toBeInViewport({ ratio: 1 });
		await expect(aviso).toContainText('Suas informações ficam guardadas só com a liderança');
		await expect(aviso).toContainText('Nada aqui é público');
		await aviso.getByText('Quem vê o quê').tap();
		await expect(aviso.getByText('Os visitantes')).toBeVisible();
		await aviso.getByText('Quem vê o quê').tap();
		await expect(p.getByText('O resto dá para pular.')).toBeVisible();

		// Cada etapa cabe na tela, e o botão não sai do lugar.
		const lugar = (await botao(p).boundingBox())!.y;
		const cabe = async (etapa: string) => {
			await verificarSemOverflow(p, etapa);
			await expect
				.poll(() => p.evaluate(() => document.documentElement.scrollHeight - innerHeight), etapa)
				.toBeLessThanOrEqual(0);
			expect((await botao(p).boundingBox())!.y, etapa).toBeCloseTo(lugar, 0);
		};
		await cabe('abertura');

		await preencherVoce(p);
		await cabe('você');
		await seguir(p, 'Fulano, qual é o seu celular?');
		await p.locator('#telefone').pressSequentially('91988887766');
		await expect(p.locator('#telefone')).toHaveValue('(91) 98888-7766');
		await cabe('contato');
		await seguir(p, 'Onde você mora?');
		await p.locator('#cep').pressSequentially('66035140');
		await expect(p.locator('#cep-nota')).toHaveText('Nazaré, Belém/PA');
		await cabe('região');

		// Opcionais: em branco, o botão diz "Pular"; respondeu, "Continuar".
		await seguir(p, 'Como você chegou?');
		await cabe('chegada');
		await expect(botao(p)).toHaveText('Pular');
		await expect(p.locator('#convidadoPor')).toHaveCount(0);
		await p.getByRole('radio', { name: 'Pelas redes sociais' }).tap();
		await expect(p.locator('#convidadoPor')).toHaveCount(0);
		await p.getByRole('radio', { name: 'Estou chegando agora' }).tap();
		await expect(botao(p)).toHaveText('Continuar');
		await seguir(p, 'Quando você pode participar?');
		await p.getByRole('button', { name: 'Qua', exact: true }).tap();
		await p.getByRole('radio', { name: 'Sim' }).first().tap();
		await expect(p.getByText('Pode dar carona de vez em quando?')).toBeVisible();
		await cabe('agenda');
		await seguir(p, 'Como você gosta de servir?');
		await cabe('talentos');
		// Dois toques seguidos andam uma etapa só, sem bronca na seguinte.
		await respirar(p);
		await p.getByRole('button', { name: 'Pular' }).dblclick();
		await expect(titulo(p, 'Sua foto')).toBeVisible();
		await expect(p.getByText('Envie uma foto sua para continuar.')).toHaveCount(0);

		// A foto em pé não perde mais a cabeça: a pessoa escolhe o que fica no quadro.
		await cabe('foto');
		await p.getByLabel('Escolher da galeria').setInputFiles({
			name: 'eu.jpg',
			mimeType: 'image/jpeg',
			buffer: await fotoDeDuasCores()
		});
		const previa = p.getByRole('img', { name: 'Prévia da sua foto' });
		await expect(previa).toBeVisible();
		await cabe('foto aberta');
		const quadro = (await p.locator('.quadro').boundingBox())!;
		const meio = { x: quadro.x + quadro.width / 2, y: quadro.y + quadro.height / 2 };
		await p.mouse.move(meio.x, meio.y);
		await p.mouse.down();
		await p.mouse.move(meio.x, meio.y - 400, { steps: 8 });
		await p.mouse.up();
		await seguir(p, 'Suas medidas');
		const anel = '.topo img.foto-perfil';
		await expect(p.locator(anel)).toBeVisible();
		const [vermelho, , azul] = await corDe(p, anel);
		expect(azul, 'arrastou para cima: ficou a parte de baixo').toBeGreaterThan(vermelho! + 100);

		await p.locator('#altura').pressSequentially('175');
		await expect(p.locator('#altura')).toHaveValue('1,75');
		await cabe('medidas');
		await seguir(p, 'Como você se avalia?');
		await cabe('avaliação');
		await seguir(p, 'Confira e envie', 'Pular');

		// A conferência mostra tudo, até o que ficou em branco, e lembra que é uso interno.
		const voce = p.getByRole('region', { name: 'Você', exact: true });
		await expect(voce).toContainText('Fulano de Tal');
		await expect(voce).toContainText('12/03/1999');
		await expect(p.getByText('Em branco.')).toHaveCount(2);
		await expect(p.getByRole('region', { name: 'Uso 100% interno' })).toHaveCount(1);
		await p.getByRole('button', { name: 'Mudar: Contato' }).tap();
		await expect(titulo(p, 'Fulano, qual é o seu celular?')).toBeFocused();
		await p.locator('#email').fill('fulano.e2e@eagles.local');
		await p.getByRole('button', { name: 'Salvar e voltar' }).tap();
		await expect(titulo(p, 'Confira e envie')).toBeVisible();
		// De volta ao mesmo ponto, não ao topo.
		await expect(p.getByRole('button', { name: 'Mudar: Contato' })).toBeFocused();
		await expect(p.getByText('fulano.e2e@eagles.local')).toBeInViewport();

		// Sem a autorização, o aviso aparece e some assim que ela marca.
		const enviar = p.getByRole('button', { name: 'Enviar minha ficha' });
		await respirar(p);
		await enviar.tap();
		await expect(p.getByText('Para enviar, marque que está ciente e autoriza.')).toBeVisible();
		const ciente = p.getByRole('checkbox', { name: /^Estou ciente e autorizo/ });
		await expect(ciente).toBeFocused();
		await ciente.check();
		await expect(p.getByText('Para enviar, marque que está ciente e autoriza.')).toHaveCount(0);
		await enviar.tap();
		await expect(titulo(p, 'Ficha enviada!')).toBeVisible();
		await expect(p.getByRole('main')).toContainText('O que acontece agora');
		// O número que vai receber o convite fica à vista, para a pessoa conferir.
		await expect(p.getByText('(91) 98888-7766')).toBeVisible();
		erros.verificar();

		// Voltar sai da ficha de uma vez, sem passar pelas etapas de novo.
		await p.goBack();
		await expect(p).toHaveURL(/\/entrar$/);

		// Reabrir o link: nada de ficha pela metade; ela sabe que já foi.
		await p.goto(link, { waitUntil: 'networkidle' });
		await expect(titulo(p, 'Sua ficha já foi enviada')).toBeVisible();
		await p.getByRole('button', { name: 'Preencher a de outra pessoa' }).tap();
		await expect(titulo(p, 'Sua ficha nos Eagles')).toBeVisible();
		await expect(botao(p)).toHaveText('Começar');
		await seguir(p, 'Quem é você?', 'Começar');
		await expect(p.locator('#nome')).toHaveValue('');
		await fechar();
	});

	test('o voltar do celular volta uma etapa, e recarregar continua na mesma', async ({
		browser
	}) => {
		const { p, erros, fechar } = await abrirFicha(browser);
		await preencherAteRegiao(p);

		await p.goBack();
		await expect(titulo(p, 'Fulano, qual é o seu celular?')).toBeVisible();
		await expect(p.locator('#telefone')).toHaveValue('(91) 98888-7766');
		await p.goForward();
		await expect(titulo(p, 'Onde você mora?')).toBeVisible();
		await p.getByRole('button', { name: 'Voltar' }).tap();
		await expect(titulo(p, 'Fulano, qual é o seu celular?')).toBeVisible();

		await p.reload({ waitUntil: 'networkidle' });
		await expect(titulo(p, 'Fulano, qual é o seu celular?')).toBeVisible();
		await expect(p.locator('#telefone')).toHaveValue('(91) 98888-7766');
		await p.goBack();
		await expect(titulo(p, 'Quem é você?')).toBeVisible();
		await expect(p.locator('#nome')).toHaveValue('Fulano de Tal');
		await p.goBack();
		await expect(titulo(p, 'Sua ficha nos Eagles')).toBeVisible();

		// Quem reabre o link depois continua de onde parou, e pergunta antes de apagar.
		await p.goto(link, { waitUntil: 'networkidle' });
		await expect(p.getByText('Você já tinha começado.')).toBeVisible();
		await p.getByRole('button', { name: 'Começar de novo' }).tap();
		const pergunta = p.getByRole('dialog', { name: 'Começar de novo?' });
		await pergunta.getByRole('button', { name: 'Cancelar' }).tap();
		await expect(pergunta).toBeHidden();
		await p.getByRole('button', { name: 'Continuar de onde parei' }).tap();
		await expect(titulo(p, /Quem é você\?|qual é o seu celular\?/)).toBeVisible();
		erros.verificar();
		await fechar();
	});

	test('recomeçar abre a ficha limpa, na abertura, e o foco vai para o título', async ({
		browser
	}) => {
		const { p, erros, fechar } = await abrirFicha(browser);
		await seguir(p, 'Quem é você?', 'Começar');
		await p.locator('#nome').fill('Beltrana de Tal');
		await p.locator('#nascimento').fill(`02/01/${new Date().getFullYear() - 16}`);
		await seguir(p, 'Quem é o seu responsável?');
		await p.locator('#responsavelNome').fill('Ciclano Souza');
		await p.locator('#responsavelTelefone').fill('91988887766');
		await seguir(p, 'Confira e envie');
		await respirar(p);
		await p.getByRole('button', { name: 'Enviar minha ficha' }).tap();
		await expect(titulo(p, 'Ficha enviada!')).toBeVisible();

		// Da tela final: a conferência não pisca, vazia, por cima da abertura.
		const abertas = await p.evaluateHandle(() => {
			const titulos: string[] = [];
			new MutationObserver((mudancas) => {
				for (const no of mudancas.flatMap((m) => [...m.addedNodes])) {
					if (!(no instanceof Element)) continue;
					for (const h1 of no.querySelectorAll('.etapa h1')) titulos.push(h1.textContent!.trim());
				}
			}).observe(document.body, { childList: true, subtree: true });
			return titulos;
		});
		await p.getByRole('button', { name: 'Preencher a de outra pessoa' }).tap();
		await expect(titulo(p, 'Sua ficha nos Eagles')).toBeFocused();
		expect(await abertas.jsonValue()).toEqual(['Sua ficha nos Eagles']);

		// Da abertura: apaga o que estava guardado.
		await seguir(p, 'Quem é você?', 'Começar');
		await expect(p.locator('#nome')).toHaveValue('');
		await p.locator('#nome').fill('Fulano de Tal');
		await p.goBack();
		await p.getByRole('button', { name: 'Começar de novo' }).tap();
		await p.getByRole('button', { name: 'Apagar e começar' }).tap();
		await expect(titulo(p, 'Sua ficha nos Eagles')).toBeFocused();
		await expect(botao(p)).toHaveText('Começar');
		// Nada ficou no aparelho: quem reabre o link vê só que a primeira já foi.
		await p.reload({ waitUntil: 'networkidle' });
		await expect(titulo(p, 'Sua ficha já foi enviada')).toBeVisible();
		erros.verificar();
		await fechar();
	});

	test('os erros dizem o que falta, somem ao corrigir, e o Enter leva ao próximo campo', async ({
		browser
	}) => {
		const { p, fechar } = await abrirFicha(browser);
		await seguir(p, 'Quem é você?', 'Começar');

		await respirar(p);
		await botao(p).tap();
		await expect(p.locator('#nome')).toBeFocused();
		await expect(p.locator('#nome-nota')).toHaveText('Escreva seu nome e sobrenome.');
		await expect(p.locator('#nascimento-nota')).toHaveText('Informe sua data de nascimento.');
		await p.keyboard.type('Fulano de Tal');
		await expect(p.locator('#nome-nota')).toHaveText('');
		await p.keyboard.press('Enter');
		await expect(p.locator('#apelido')).toBeFocused();
		await p.keyboard.press('Enter');
		await expect(p.locator('#nascimento')).toBeFocused();
		await p.keyboard.type('31021999');
		await expect(p.locator('#nascimento-nota')).toHaveText(
			'Esse dia não existe. Confira o dia e o mês.'
		);
		await p.locator('#nascimento').fill('');
		await p.keyboard.type('5/3/1999');
		await expect(p.locator('#nascimento')).toHaveValue('05/03/1999');
		await p.keyboard.press('Enter');

		await expect(titulo(p, 'Fulano, qual é o seu celular?')).toBeVisible();
		await p.locator('#telefone').pressSequentially('91988887766');
		await p.keyboard.press('Enter');
		await expect(p.locator('#email')).toBeFocused();
		await p.keyboard.press('Enter');

		// CEP que não existe para aqui, e não só no envio, oito etapas depois.
		await expect(titulo(p, 'Onde você mora?')).toBeVisible();
		await p.locator('#cep').pressSequentially('99999999');
		await expect(p.locator('#cep-nota')).toHaveText(
			'Não encontramos esse CEP. Confira os números.'
		);
		await p.keyboard.press('Enter');
		await expect(titulo(p, 'Onde você mora?')).toBeVisible();
		await p.locator('#cep').fill('66035140');
		await expect(p.locator('#cep-nota')).toHaveText('Nazaré, Belém/PA');
		await p.keyboard.press('Enter');
		await expect(titulo(p, 'Como você chegou?')).toBeVisible();

		// Com perguntas embaixo, o Enter só fecha o teclado.
		await p.getByRole('radio', { name: /Um amigo/ }).tap();
		await p.locator('#convidadoPor').fill('Ciclano Souza');
		await p.keyboard.press('Enter');
		await expect(p.locator('#convidadoPor')).not.toBeFocused();
		await expect(titulo(p, 'Como você chegou?')).toBeVisible();
		await fechar();
	});

	test('link que não vale oferece solicitar acesso; sem internet, tentar de novo', async ({
		browser
	}) => {
		const { p, fechar } = await abrirFicha(browser);

		await p.goto('/cadastro/um-link-que-nao-existe', { waitUntil: 'networkidle' });
		await expect(titulo(p, 'Este link não vale mais')).toBeVisible();
		await p.getByRole('link', { name: 'Solicitar acesso' }).tap();
		await expect(titulo(p, 'Solicitar acesso')).toBeVisible();

		const ficha = '**/api/cadastro/publico/*';
		await p.route(ficha, (rota) => rota.abort());
		await p.goto(link, { waitUntil: 'networkidle' });
		await expect(titulo(p, 'Sem conexão')).toBeVisible();
		await expect(p.getByRole('link', { name: 'Solicitar acesso' })).toHaveCount(0);
		await p.unroute(ficha);
		await p.getByRole('button', { name: 'Tentar de novo' }).tap();
		await expect(titulo(p, 'Sua ficha nos Eagles')).toBeVisible();
		await fechar();
	});

	test('no convite, o erro leva ao campo que falta corrigir', async ({ page, browser }) => {
		await entrarComo(page, 'ana@eagles.local');
		const { convite } = await convidarPelaApi(page, 'Ciclano da Ficha', '(91) 98877-2501');
		const { p, fechar } = await abrirFicha(browser);
		await p.goto(convite, { waitUntil: 'networkidle' });
		await expect(titulo(p, 'Oi, Ciclano!')).toBeVisible();
		await p.locator('#senha').fill('Uma frase boa');
		await p.locator('#confirmacao').fill('Uma frase bao');
		const criar = p.getByRole('button', { name: 'Criar meu acesso' });
		await criar.tap();
		await expect(p.locator('#confirmacao')).toBeFocused();
		await expect(p.locator('#confirmacao')).toHaveAttribute('aria-invalid', 'true');
		await p.locator('#confirmacao').fill('Uma frase boa');
		await criar.tap();
		await expect(p).toHaveURL(/\/inicio/);
		await fechar();
	});
});
