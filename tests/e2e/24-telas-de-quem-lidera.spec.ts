import { expect, test, type Page } from '@playwright/test';
import {
	autorizacao,
	cancelarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	idsDe,
	monitorarErros,
	pngDeTeste,
	verificarSemOverflow
} from './helpers';

// Sem o service worker, para o teste segurar uma resposta da API.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

const aba = (page: Page, nome: string) => page.getByRole('tab', { name: nome, exact: true });
/** Os títulos das seções à vista, na ordem da tela. */
const secoes = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 });

test.describe('E2E 24 — Telas de quem lidera', () => {
	test('o encontro em abas: cada parte na sua, e a aba fica no endereço', async ({
		page,
		browser
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro em abas (E2E)',
			startsAt: daquiADias(8, 19, 0).toISOString()
		});
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });

		// As abas aparecem na primeira tela, sem rolar.
		const abas = page.getByRole('tablist', { name: 'Partes do encontro' });
		await expect(abas.getByRole('tab')).toHaveText(['Encontro', 'Escala', 'Respostas', 'Chamada']);
		await expect(aba(page, 'Encontro')).toHaveAttribute('aria-selected', 'true');
		await expect(abas).toBeInViewport({ ratio: 1 });
		await expect(secoes(page)).toHaveText(['Sua participação', 'Convite', 'Momentos', 'Anexos']);

		// Trocar de aba não perde o que estava sendo escrito.
		const texto = page.getByLabel('Texto do convite');
		await texto.fill('Rascunho do convite.');
		await aba(page, 'Escala').click();
		await expect(secoes(page)).toHaveText(['Categorias do encontro']);
		await aba(page, 'Encontro').click();
		await expect(texto).toHaveValue('Rascunho do convite.');

		// Quem falta vem antes de quem respondeu: é o que pede ação.
		await aba(page, 'Respostas').click();
		await expect(secoes(page)).toHaveText(['Quem falta responder', 'Quem respondeu']);
		await aba(page, 'Chamada').click();
		await expect(secoes(page)).toHaveText(['Chamada', 'Presença efetiva']);

		// Recarregar e voltar abrem na mesma aba.
		await aba(page, 'Escala').click();
		await expect(page).toHaveURL(`/eventos/${id}?aba=escala`);
		await page.reload({ waitUntil: 'networkidle' });
		await expect(aba(page, 'Escala')).toHaveAttribute('aria-selected', 'true');
		await page.getByRole('link', { name: 'Gerenciar escala' }).click();
		await page.waitForURL(/\/responsabilidades/);
		await page.goBack();
		await expect(aba(page, 'Escala')).toHaveAttribute('aria-selected', 'true');
		await expect(secoes(page)).toHaveText(['Categorias do encontro']);

		// Cabem num celular estreito, sem rolar para o lado.
		await page.setViewportSize({ width: 360, height: 640 });
		expect(await abas.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
		await verificarSemOverflow(page, 'encontro em abas (360 px)');

		// Quem só participa continua com a página inteira, na ordem de sempre.
		const outro = await browser.newContext({ viewport: { width: 390, height: 844 } });
		const membro = await outro.newPage();
		await entrarComo(membro, 'joao@eagles.local');
		await membro.goto(`/eventos/${id}?aba=escala`, { waitUntil: 'networkidle' });
		await expect(secoes(membro)).toHaveText([
			'Sua participação',
			'Categorias do encontro',
			'Convite',
			'Anexos',
			'Quem respondeu'
		]);
		await expect(membro.getByRole('tablist')).toHaveCount(0);
		await outro.close();
		erros.verificar();
	});

	test('na hora do encontro, a chamada abre primeiro e já está na tela', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro que vai começar (E2E)',
			startsAt: new Date(Date.now() + 50 * 60_000).toISOString(),
			audience: {
				scope: 'people',
				personIds: await idsDe(page, ['Ana Beatriz Nogueira', 'João Vitor Cavalcanti'])
			}
		});

		// Enquanto a lista chega, nada de um resultado vazio que depois sai do lugar.
		let soltar = () => {};
		const lista = new Promise<void>((r) => (soltar = r));
		await page.route('**/presenca', async (rota) => {
			await lista;
			await rota.continue();
		});
		await page.goto(`/eventos/${id}`);
		await expect(aba(page, 'Chamada')).toHaveAttribute('aria-selected', 'true');
		await expect(page.getByText('Carregando a chamada')).toBeAttached();
		await expect(secoes(page)).toHaveCount(0);
		soltar();
		await expect(secoes(page)).toHaveText(['Chamada', 'Presença efetiva']);
		await expect(page.getByRole('heading', { name: 'Chamada' })).toBeInViewport({ ratio: 1 });
		await expect(page.getByLabel('Buscar pelo nome')).toBeInViewport({ ratio: 1 });

		await page.getByRole('button', { name: 'João Vitor Cavalcanti veio' }).click();
		await expect(
			page.getByRole('button', { name: 'Desfazer o registro de João Vitor Cavalcanti' })
		).toBeVisible();

		// As fotos passam à frente do convite, e o link delas continua valendo.
		await aba(page, 'Encontro').click();
		await expect(secoes(page)).toHaveText(['Sua participação', 'Momentos', 'Convite', 'Anexos']);
		await page.goto(`/eventos/${id}#momentos`, { waitUntil: 'networkidle' });
		await page.reload({ waitUntil: 'networkidle' });
		await expect(aba(page, 'Encontro')).toHaveAttribute('aria-selected', 'true');
		await expect(page.getByRole('heading', { name: 'Momentos' })).toBeFocused();

		await cancelarPelaApi(page, id);
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		await expect(aba(page, 'Encontro')).toHaveAttribute('aria-selected', 'true');
		erros.verificar();
	});

	test('"Enviar convite" leva à aba do convite quando o aparelho não envia a arte', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro com arte (E2E)',
			startsAt: daquiADias(9, 19, 0).toISOString()
		});
		const arte = await page.request.post(`/api/eventos/${id}/convite/arte`, {
			headers: await autorizacao(page),
			multipart: {
				file: { name: 'arte.png', mimeType: 'image/png', buffer: await pngDeTeste() }
			}
		});
		expect(arte.ok(), await arte.text()).toBe(true);
		await page.goto(`/eventos/${id}?aba=escala`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Enviar convite' }).click();
		await expect(aba(page, 'Encontro')).toHaveAttribute('aria-selected', 'true');
		await expect(page.getByRole('link', { name: 'Baixar arte' })).toBeFocused();
		erros.verificar();
	});
});
