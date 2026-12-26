/**
 * O tour guiado mostra a cada papel o que ele pode fazer, no app de verdade: abre as telas e as abas,
 * ilumina cada botão e nunca aperta nenhum. O percurso inteiro é andado nos quatro papéis.
 */
import { expect, test, type Page } from '@playwright/test';
import {
	aceitarConvite,
	autorizacao,
	cancelarPelaApi,
	convidarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

const doTour = (page: Page) => page.getByRole('dialog', { name: /^Tour guiado/ });
const noPasso = (page: Page, titulo: string) =>
	page.getByRole('dialog', { name: `Tour guiado: ${titulo}`, exact: true });
const modulo = (page: Page, titulo: string) =>
	page
		.getByRole('list', { name: 'Módulos' })
		.getByRole('listitem')
		.filter({ has: page.getByText(titulo, { exact: true }) })
		.getByRole('button');
const aba = (page: Page, valor: string) => page.locator(`button[role="tab"][data-aba="${valor}"]`);

async function abrirTour(page: Page) {
	await page.getByRole('button', { name: /tour guiado pelo sistema/i }).click();
	await expect(
		page.getByRole('heading', { name: 'Tudo o que você pode fazer no app' })
	).toBeVisible();
}

/** Longe dos anos que os outros testes usam. */
const PREMIACAO = '/api/hall/premiacoes/2001';

/** Uma premiação com uma disputa: a página dela só abre no tour quando há alguma. */
async function criarPremiacao(page: Page): Promise<number> {
	const headers = await autorizacao(page);
	const criada = await page.request.post('/api/hall/premiacoes', {
		headers,
		data: { ano: 2001, copiarAnterior: false }
	});
	expect(criada.status()).toBe(201);
	const quem = (nome: string, venceu: boolean) => ({
		nomeGrupo: null,
		venceu,
		membros: [{ nome }]
	});
	const registros = [quem('Fulano de Tal', true), quem('Fulana Prado', false)];
	const salva = await page.request.put(PREMIACAO, {
		headers,
		data: { revisao: 0, categorias: [{ nome: 'Espírito de equipe', registros }] }
	});
	expect(salva.status()).toBe(200);
	return (await salva.json()).revisao;
}

/**
 * O "voltar" do Android é um pedido de fechar. No computador, esse pedido vem do Esc: aqui ele
 * chega sem passar pelo teclado do tour.
 */
async function voltarDoAndroid(page: Page) {
	await page.evaluate(() =>
		addEventListener('keydown', (e) => e.stopImmediatePropagation(), { capture: true, once: true })
	);
	await page.keyboard.press('Escape');
}

type Passo = {
	id: string;
	modulo: string;
	titulo: string;
	texto: string;
	/** A luz achou o que o passo explica. */
	achou: boolean;
	/** Dá para ver o que a luz mostra: sem o cartão por cima, e mais do que uma tirinha. */
	aVista: boolean;
	/** No computador, o balão com a explicação está em cima do botão, ou embaixo dos controles. */
	balaoFora: boolean;
	/** A tela rola de lado. */
	larga: boolean;
	/** Botões fora da tela agora, sem dizer quando aparecem: é um que mudou de nome ou sumiu. */
	perdidos: string[];
};

/** Do "Começar" ao fim pelo teclado, que não espera a luz. Devolve o que cada passo mostrou. */
function andarAteOFim(page: Page): Promise<Passo[]> {
	return page.evaluate(async () => {
		const tour = document.querySelector<HTMLElement>('.cartao-tour')!;
		const quadro = () => new Promise((ok) => requestAnimationFrame(ok));
		const ler = (seletor: string) =>
			tour.querySelector(seletor)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
		const caixa = (seletor: string) => tour.querySelector(seletor)!.getBoundingClientRect();
		const cruza = (a: DOMRect, b: DOMRect) =>
			a.left + 4 < b.right && a.right - 4 > b.left && a.top + 4 < b.bottom && a.bottom - 4 > b.top;
		const passos: Passo[] = [];
		let antes = 'capa';
		while (passos.length < 600) {
			const comeco = performance.now();
			while (tour.dataset.pronto !== 'true' || tour.dataset.passo === antes) {
				if (performance.now() - comeco > 9000) throw new Error(`O tour parou depois de ${antes}`);
				await quadro();
			}
			// Mais dois quadros: a luz e o balão já estão no lugar.
			await quadro();
			await quadro();
			const id = tour.dataset.passo!;
			const achou = tour.dataset.alvo === 'achado';
			const [de, ate, cartao] = [caixa('.c0'), caixa('.c2'), caixa('.comando')];
			const luz = new DOMRect(de.left, de.top, ate.right - de.left, ate.bottom - de.top);
			const balao = tour.querySelector('.balao .folha')?.getBoundingClientRect();
			// Uma seção que enche a tela não deixa lugar ao lado; um botão, sempre.
			const cabeAoLado = achou && luz.height < 200;
			passos.push({
				id,
				modulo: ler('.comando .onde strong'),
				titulo: ler('h2'),
				texto: ler('.texto, .fim p'),
				achou,
				aVista: luz.width >= 30 && luz.height >= 30 && !cruza(luz, cartao),
				balaoFora: Boolean(balao && (cruza(balao, cartao) || (cabeAoLado && cruza(balao, luz)))),
				larga: document.documentElement.scrollWidth > innerWidth + 1,
				perdidos: [...tour.querySelectorAll('.ausentes li')]
					.filter((li) => !li.querySelector('.quando'))
					.map((li) => `${id} ${li.querySelector('strong')!.textContent}`)
			});
			if (id === 'fim') return passos;
			antes = id;
			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
		}
		throw new Error('O tour não chegou ao fim');
	});
}

test.describe('E2E 12 — Tour guiado', () => {
	test('no computador, abre telas e abas, explica o botão tocado e acha pelo nome', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');

		await test.step('a capa diz o que o papel abre', async () => {
			await abrirTour(page);
			const capa = page.getByRole('dialog', { name: 'Tour guiado', exact: true });
			await expect(capa.getByText('Líder', { exact: true })).toBeVisible();
			await expect(modulo(page, 'Administração')).toBeVisible();
			await verificarSemOverflow(page, 'tour-desktop-capa');
			await capa.getByRole('button', { name: 'Começar' }).click();
			await expect(noPasso(page, 'Início').getByText('O que você pode fazer')).toBeVisible();
		});

		await test.step('tocar em um botão da tela explica, e não aperta (TG-04)', async () => {
			await doTour(page).getByRole('button', { name: 'Todos os módulos' }).click();
			await modulo(page, 'Eventos').click();
			await expect(noPasso(page, 'Eventos')).toBeVisible();
			await doTour(page).getByRole('button', { name: 'Próximo' }).click();
			await expect(page).toHaveURL(/\/eventos$/);
			await doTour(page).getByRole('button', { name: 'Explicar: Novo evento' }).click();
			await expect(
				noPasso(page, 'Novo evento').getByText('Só para conselheiros e líderes')
			).toBeVisible();
			await expect(page).toHaveURL(/\/eventos$/);
		});

		await test.step('cada tela do módulo abre na aba dela', async () => {
			await doTour(page).getByRole('button', { name: 'Todos os módulos' }).click();
			await modulo(page, 'Escalas').click();
			await doTour(page).getByRole('button', { name: 'Próximo' }).click();
			await expect(noPasso(page, 'Aba Minhas')).toBeVisible();
			await expect(page).toHaveURL(/\/responsabilidades/);
			await expect(aba(page, 'minhas')).toHaveAttribute('aria-selected', 'true');
			await doTour(page).getByRole('button', { name: 'Pular tela' }).click();
			await expect(noPasso(page, 'Aba Escala por encontro')).toBeVisible();
			await expect(aba(page, 'escala')).toHaveAttribute('aria-selected', 'true');
			await verificarSemOverflow(page, 'tour-desktop-escalas');
		});

		await test.step('a busca leva direto ao que a pessoa procura', async () => {
			await doTour(page).getByRole('button', { name: 'Todos os módulos' }).click();
			const busca = page.getByRole('searchbox', { name: 'Achar um botão ou uma tela' });
			await busca.fill('papeis e permissoes');
			await page
				.getByRole('list', { name: 'Resultados' })
				.getByRole('button', { name: /^Aba Papéis e permissões/ })
				.click();
			await expect(noPasso(page, 'Aba Papéis e permissões')).toBeVisible();
			await expect(page).toHaveURL(/\/admin/);
			await expect(aba(page, 'rbac')).toHaveAttribute('aria-selected', 'true');
			await verificarSemOverflow(page, 'tour-desktop-admin');
		});

		await test.step('Esc fecha primeiro o índice, depois o tour', async () => {
			await doTour(page).getByRole('button', { name: 'Todos os módulos' }).click();
			await expect(modulo(page, 'Início')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(noPasso(page, 'Aba Papéis e permissões')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(doTour(page)).toHaveCount(0);
			await expect(page).toHaveURL(/\/admin/);
		});

		await test.step('"Explicar esta tela", na busca rápida, começa pela aba aberta', async () => {
			await page.keyboard.press('Control+k');
			await page.locator('dialog.paleta[open] input[role="combobox"]').fill('Explicar esta tela');
			await page.keyboard.press('Enter');
			await expect(noPasso(page, 'Aba Papéis e permissões')).toBeVisible();
			await doTour(page).getByRole('button', { name: 'Fechar o tour' }).click();
			await expect(doTour(page)).toHaveCount(0);
		});

		erros.verificar();
	});

	test('no celular, abre a gaveta do Menu, anda sozinho, guarda onde parou e sai pelo voltar', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'joao@eagles.local');
		const gaveta = page.getByRole('dialog', { name: 'Menu', exact: true });
		const atalhos = page.getByRole('navigation', { name: 'Atalhos' });
		// Uma tela antes desta, para o "voltar" do navegador ter para onde ir.
		await atalhos.getByRole('link', { name: 'Eventos' }).click();
		await expect(page).toHaveURL(/\/eventos$/);

		await test.step('a capa só tem o que o membro abre', async () => {
			await atalhos.getByRole('link', { name: 'Menu' }).click();
			await gaveta.getByRole('button', { name: /Tour guiado/i }).click();
			const capa = page.getByRole('dialog', { name: 'Tour guiado', exact: true });
			await expect(capa.getByText('Membro', { exact: true })).toBeVisible();
			await expect(modulo(page, 'Draft')).toBeVisible();
			for (const fechado of ['Pessoas', 'Frequência', 'Emblemas', 'Liderança', 'Administração']) {
				await expect(modulo(page, fechado)).toHaveCount(0);
			}
			await page.getByRole('searchbox', { name: 'Achar um botão ou uma tela' }).fill('Auditoria');
			await expect(capa.getByText(/Nada com esse nome no que o seu papel abre/)).toBeVisible();
			await capa.getByRole('button', { name: 'Limpar a busca' }).click();
			await verificarSemOverflow(page, 'tour-mobile-capa');
		});

		await test.step('o Menu abre sozinho para ser explicado', async () => {
			await modulo(page, 'Menu').click();
			await doTour(page).getByRole('button', { name: 'Próximo' }).click();
			await expect(noPasso(page, 'Barra de baixo e topo')).toBeVisible();
			await expect(gaveta).toHaveCount(0);
			await doTour(page).getByRole('button', { name: 'Pular tela' }).click();
			await expect(gaveta).toBeVisible();
			await expect(noPasso(page, 'Menu')).toHaveAttribute('data-pronto', 'true');
			await verificarSemOverflow(page, 'tour-mobile-gaveta');
		});

		await test.step('sai da gaveta e troca a aba do Hall da Fama', async () => {
			await doTour(page).getByRole('button', { name: 'Todos os módulos' }).click();
			await modulo(page, 'Hall da Fama').click();
			await expect(gaveta).toHaveCount(0);
			await doTour(page).getByRole('button', { name: 'Próximo' }).click();
			await expect(noPasso(page, 'Aba Troféus')).toBeVisible();
			await expect(page).toHaveURL(/\/hall-da-fama/);
			await doTour(page).getByRole('button', { name: 'Pular tela' }).click();
			await expect(noPasso(page, 'Aba Eagles Awards')).toBeVisible();
			await expect(aba(page, 'premios')).toHaveAttribute('aria-selected', 'true');
			await verificarSemOverflow(page, 'tour-mobile-hall');
		});

		await test.step('anda sozinho, no tempo da leitura, até pausar', async () => {
			await doTour(page).getByRole('button', { name: 'Passar sozinho' }).click();
			await expect(noPasso(page, 'Aba Eagles Awards')).toHaveCount(0, { timeout: 15_000 });
			await doTour(page).getByRole('button', { name: 'Pausar o tour' }).click();
			await expect(doTour(page).getByRole('button', { name: 'Passar sozinho' })).toBeVisible();
		});

		await test.step('o voltar do navegador fecha o tour, na mesma tela', async () => {
			await page.goBack();
			await expect(doTour(page)).toHaveCount(0);
			await expect(page).toHaveURL(/\/hall-da-fama/);
		});

		await test.step('da próxima vez, continua de onde parou', async () => {
			await page.goto('/inicio');
			await abrirTour(page);
			await doTour(page).getByRole('button', { name: 'Continuar de onde parei' }).click();
			await expect(page).toHaveURL(/\/hall-da-fama/);
			await expect(doTour(page).getByText('Hall da Fama', { exact: true })).toBeVisible();
		});

		// O app acabou de abrir: sem tela anterior, uma volta no histórico sairia dele.
		await test.step('o voltar do Android fecha o índice, e depois o tour', async () => {
			await doTour(page).getByRole('button', { name: 'Todos os módulos' }).click();
			await expect(modulo(page, 'Hall da Fama')).toBeVisible();
			await voltarDoAndroid(page);
			await expect(modulo(page, 'Hall da Fama')).toHaveCount(0);
			await expect(doTour(page)).toBeVisible();
			await voltarDoAndroid(page);
			await expect(doTour(page)).toHaveCount(0);
			await expect(page).toHaveURL(/\/hall-da-fama/);
		});

		// O pedido vai para a janela que abriu por último, e a gaveta abre depois do tour.
		await test.step('o voltar do Android fecha o tour também com o Menu aberto por ele', async () => {
			await atalhos.getByRole('link', { name: 'Menu' }).click();
			await gaveta.getByRole('button', { name: /Tour guiado/i }).click();
			await modulo(page, 'Menu').click();
			await doTour(page).getByRole('button', { name: 'Próximo' }).click();
			await doTour(page).getByRole('button', { name: 'Pular tela' }).click();
			await expect(gaveta).toBeVisible();
			await expect(noPasso(page, 'Menu')).toHaveAttribute('data-pronto', 'true');
			const aqui = page.url();
			await voltarDoAndroid(page);
			await expect(doTour(page)).toHaveCount(0);
			await expect(gaveta).toHaveCount(0);
			expect(page.url()).toBe(aqui);
		});

		erros.verificar();
	});

	// O percurso inteiro, andado de verdade: nenhum botão do roteiro pode apontar para o nada.
	const PAPEIS = [
		{
			papel: 'visitante',
			tela: { width: 390, height: 844 },
			abre: ['Início', 'Menu', 'Eventos', 'Avisos', 'Notificações', 'Sua conta'],
			fechado: ['Subgrupos', 'Escalas', 'Draft', 'Financeiro', 'Pessoas', 'Administração']
		},
		{
			papel: 'joao@eagles.local',
			tela: { width: 390, height: 844 },
			abre: ['Subgrupos', 'Escalas', 'Tarefas', 'Draft', 'Hall da Fama', 'Financeiro'],
			fechado: ['Pessoas', 'Frequência', 'Emblemas', 'Liderança', 'Administração']
		},
		{
			papel: 'pedro@eagles.local',
			tela: { width: 1280, height: 800 },
			abre: ['Escalas', 'Draft', 'Pessoas', 'Frequência', 'Emblemas', 'Financeiro'],
			fechado: ['Liderança', 'Administração']
		},
		{
			papel: 'ana@eagles.local',
			// A janela baixa de um notebook pequeno.
			tela: { width: 1024, height: 600 },
			abre: ['Pessoas', 'Frequência', 'Emblemas', 'Liderança', 'Administração'],
			fechado: []
		}
	];
	for (const { papel, tela, abre, fechado } of PAPEIS) {
		test(`do começo ao fim: ${papel.split('@')[0]}`, async ({ page, browser }) => {
			test.setTimeout(120_000);
			await entrarComo(page, 'ana@eagles.local');
			const encontro = await criarPelaApi(page, {
				title: 'Encontro do tour (E2E)',
				startsAt: daquiADias(5, 19, 30).toISOString()
			});
			const revisao = await criarPremiacao(page);

			const contexto = await browser.newContext({ viewport: tela });
			const p = await contexto.newPage();
			const erros = monitorarErros(p, {
				permitir401Console: true,
				permitir403Console: true,
				permitir404Console: true
			});
			if (papel === 'visitante') {
				const { convite } = await convidarPelaApi(
					page,
					'Beltrano Visitante',
					'(91) 98877-1012',
					'visitante'
				);
				await p.goto(convite);
				await aceitarConvite(p);
			} else {
				await entrarComo(p, papel);
			}

			await abrirTour(p);
			await doTour(p).getByRole('button', { name: 'Começar' }).click();
			const passos = await andarAteOFim(p);

			const botoes = passos.filter((x) => !/\+$|^fim$/.test(x.id));
			expect(
				botoes.filter((x) => !x.achou).map((x) => x.id),
				'todo passo ilumina alguma coisa'
			).toEqual([]);
			expect(
				passos.flatMap((x) => x.perdidos),
				'quem não está na tela diz quando aparece (TG-03)'
			).toEqual([]);
			expect(
				passos.filter((x) => x.achou && !x.aVista && tela.width < 960).map((x) => x.id),
				'no celular, o cartão nunca tapa o que ele explica'
			).toEqual([]);
			expect(
				passos.filter((x) => x.balaoFora).map((x) => x.id),
				'no computador, dá para ler a explicação e ver o botão ao mesmo tempo'
			).toEqual([]);
			expect(
				passos.filter((x) => x.larga).map((x) => x.id),
				'nenhuma tela passa da largura da janela'
			).toEqual([]);
			expect(
				passos.filter((x) => !x.titulo || !x.texto).map((x) => x.id),
				'todo passo diz o nome e o que faz'
			).toEqual([]);
			expect(new Set(passos.map((x) => x.id)).size, 'nenhum passo se repete').toBe(passos.length);

			const vistos = new Set(passos.map((x) => x.modulo));
			for (const m of abre) expect(vistos, `${papel} vê ${m}`).toContain(m);
			for (const m of fechado) expect(vistos, `${papel} não vê ${m}`).not.toContain(m);

			await expect(
				noPasso(p, 'Fim do tour').getByRole('heading', { name: 'Você conhece o app inteiro' })
			).toBeVisible();
			await doTour(p).getByRole('button', { name: 'Concluir tour' }).click();
			await expect(p).toHaveURL(/\/inicio$/);
			await expect(p.getByText('Tour concluído! Você pode refazê-lo quando quiser.')).toBeVisible();
			await expect(p.getByRole('button', { name: 'Tour guiado pelo sistema' })).toBeVisible();

			if (papel === 'visitante') {
				await test.step('com o celular deitado, o cartão fica ao lado do que ele explica', async () => {
					await p.setViewportSize({ width: 844, height: 390 });
					await abrirTour(p);
					await doTour(p)
						.getByRole('button', { name: /^Começar/ })
						.click();
					const deitado = (await andarAteOFim(p)).filter((x) => !/\+$|^fim$/.test(x.id));
					expect(deitado.length).toBe(botoes.length);
					expect(deitado.filter((x) => !x.achou || !x.aVista).map((x) => x.id)).toEqual([]);
				});
			}

			erros.verificar();
			await contexto.close();
			await cancelarPelaApi(page, encontro);
			const apagada = await page.request.delete(PREMIACAO, {
				headers: await autorizacao(page),
				data: { revisao }
			});
			expect(apagada.status()).toBe(200);
		});
	}
});
