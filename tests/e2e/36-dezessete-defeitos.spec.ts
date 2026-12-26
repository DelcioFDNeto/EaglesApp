import { expect, test, type Page } from '@playwright/test';
import {
	cancelarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	idsDe,
	monitorarErros,
	responder
} from './helpers';

// Sem o service worker, para o teste segurar e derrubar respostas da API.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

/** Um encontro só com estas pessoas na chamada, aberto na aba dela. */
async function abrirChamada(page: Page, titulo: string, nomes: string[]): Promise<string> {
	const id = await criarPelaApi(page, {
		title: titulo,
		startsAt: daquiADias(12, 19, 0).toISOString(),
		audience: { scope: 'people', personIds: await idsDe(page, nomes) }
	});
	await page.goto(`/eventos/${id}?aba=chamada`, { waitUntil: 'networkidle' });
	return id;
}

const pessoaNaChamada = (page: Page, nome: string) =>
	page.getByRole('listitem').filter({ has: page.getByRole('button', { name: `${nome} veio` }) });
const desfazer = (page: Page, nome: string) =>
	page.getByRole('button', { name: `Desfazer o registro de ${nome}` });

test.describe('E2E 36 — Defeitos da auditoria', () => {
	test('chamada com internet lenta: a resposta atrasada não devolve quem já foi marcado', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const [joao, leticia] = ['João Vitor Cavalcanti', 'Letícia Ferreira dos Santos'];
		await abrirChamada(page, 'Chamada com internet lenta (E2E)', [joao, leticia]);

		// O servidor responde à primeira marcação antes da segunda existir, e isso só chega no fim.
		let listas = 0;
		let entregar = () => {};
		const segundaChegou = new Promise<void>((r) => (entregar = r));
		let guardada = () => {};
		const primeiraPronta = new Promise<void>((r) => (guardada = r));
		await page.route('**/api/eventos/*/presenca', async (rota) => {
			if (rota.request().method() !== 'GET') return rota.continue();
			const vez = ++listas;
			const resposta = await rota.fetch();
			if (vez === 1) {
				guardada();
				await segundaChegou;
			}
			await rota.fulfill({ response: resposta });
		});

		await page.getByRole('button', { name: `${joao} veio` }).click();
		await primeiraPronta;
		await page.getByRole('button', { name: `${leticia} veio` }).click();
		await expect(desfazer(page, leticia)).toBeVisible();

		const atrasada = page.waitForEvent('requestfinished', (r) => r.url().endsWith('/presenca'));
		entregar();
		await atrasada;
		// O tempo de a tela ler a resposta que chegou.
		await page.waitForTimeout(400);
		await expect(pessoaNaChamada(page, leticia)).toHaveCount(0);
		await expect(pessoaNaChamada(page, joao)).toHaveCount(0);
		await expect(desfazer(page, joao)).toBeVisible();
		await expect(desfazer(page, leticia)).toBeVisible();
		erros.verificar();
	});

	test('presença que não foi gravada: o aviso aparece ao lado da pessoa, à vista', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/eventos', { waitUntil: 'networkidle' });
		// Sem público escolhido, a lista é a da equipe toda: comprida, e rolada até o fim.
		const id = await criarPelaApi(page, {
			title: 'Chamada sem sinal (E2E)',
			startsAt: daquiADias(12, 19, 0).toISOString()
		});
		await page.goto(`/eventos/${id}?aba=chamada`, { waitUntil: 'networkidle' });

		const ultima = page
			.getByRole('listitem')
			.filter({ has: page.getByRole('button', { name: / veio$/ }) })
			.last();
		const nome = await ultima.locator('strong').innerText();
		const linha = pessoaNaChamada(page, nome);
		await linha.scrollIntoViewIfNeeded();

		await page.route('**/api/eventos/*/presenca', (rota) =>
			rota.request().method() === 'POST' ? rota.abort() : rota.continue()
		);
		await linha.getByRole('button', { name: `${nome} veio` }).click();
		const aviso = linha.getByRole('alert');
		await expect(aviso).toHaveText('Sem conexão. A presença não foi registrada.');
		await expect(aviso).toBeInViewport({ ratio: 1 });

		// Quem não foi gravado continua à vista mesmo que a busca mude.
		await page.getByLabel('Buscar pelo nome').fill('ninguém com este nome');
		await expect(aviso).toBeVisible();
		await page.getByLabel('Buscar pelo nome').fill('');

		await page.unroute('**/api/eventos/*/presenca');
		await linha.getByRole('button', { name: `${nome} veio` }).click();
		await expect(linha).toHaveCount(0);
		await expect(desfazer(page, nome)).toBeVisible();
	});

	test('confirmação de presença que falhou: o aviso fica no formulário, à vista', async ({
		page,
		browser
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const joao = 'João Vitor Cavalcanti';
		const id = await criarPelaApi(page, {
			title: 'Confirmação sem sinal (E2E)',
			startsAt: daquiADias(12, 19, 0).toISOString(),
			audience: { scope: 'people', personIds: await idsDe(page, [joao]) }
		});
		const celular = await browser.newContext({
			viewport: { width: 390, height: 844 },
			serviceWorkers: 'block'
		});
		const membro = await celular.newPage();
		await entrarComo(membro, 'joao@eagles.local');
		await membro.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });

		await membro.route('**/api/eventos/*/inscricoes', (rota) => rota.abort());
		await responder(membro, 'Confirmado');
		const aviso = membro.getByRole('alert').filter({ hasText: 'participação' });
		await expect(aviso).toBeInViewport({ ratio: 1 });

		await membro.unroute('**/api/eventos/*/inscricoes');
		await membro.getByRole('button', { name: 'Confirmar participação' }).click();
		await expect(membro.getByText('Sua resposta')).toBeVisible();
		await expect(aviso).toHaveCount(0);
		await celular.close();
	});

	test('sem ninguém confirmado no app, a chamada não diz "0%" de comparecimento', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const joao = 'João Vitor Cavalcanti';
		await abrirChamada(page, 'Chamada sem confirmações (E2E)', [joao]);
		await page.getByRole('button', { name: `${joao} veio` }).click();
		await expect(desfazer(page, joao)).toBeVisible();

		const quadro = page.locator('.stat').filter({ hasText: 'Comparecimento' });
		await expect(page.locator('.stat').filter({ hasText: 'Presentes' })).toContainText('1');
		await expect(quadro).toContainText('—');
		await expect(quadro).not.toContainText('%');
		erros.verificar();
	});

	test('o encontro que já começou continua no Início e no menu, até terminar', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const titulo = 'PG que já começou (E2E)';
		const id = await criarPelaApi(page, {
			title: titulo,
			startsAt: new Date(Date.now() - 5 * 60_000).toISOString()
		});
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		const cartao = page.getByRole('region', { name: titulo });
		await expect(cartao.getByText('Agora', { exact: true })).toBeVisible();

		await page
			.getByRole('navigation', { name: 'Atalhos' })
			.getByRole('link', { name: 'Menu' })
			.click();
		await expect(
			page.getByRole('link', { name: `Encontro acontecendo: ${titulo} agora` })
		).toBeVisible();
		await page.keyboard.press('Escape');

		await cartao.getByRole('link', { name: 'Ver encontro' }).click();
		await expect(page).toHaveURL(new RegExp(`/eventos/${id}$`));

		await cancelarPelaApi(page, id);
		erros.verificar();
	});
});
