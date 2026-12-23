import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	autorizacao,
	cancelarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	idsDe,
	maisOpcoes,
	monitorarErros,
	pngDeTeste,
	valorLocal,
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
			startsAt: daquiADias(8, 19, 0).toISOString(),
			location: 'Rua Exemplo, 100, Bairro de Exemplo, perto da praça'
		});
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });

		// Endereço comprido: o alfinete fica ao lado dele, e o link do mapa tem altura para o dedo.
		const mapa = page.getByRole('link', { name: /^Abrir no Maps/ });
		const linha = page.getByRole('paragraph').filter({ has: mapa });
		const medir = async (l: Locator) => (await l.boundingBox())!;
		const [alfinete, endereco] = [
			await medir(linha.locator('svg')),
			await medir(linha.getByText('Rua Exemplo, 100'))
		];
		expect(endereco.x).toBeGreaterThan(alfinete.x + alfinete.width);
		expect(endereco.y).toBeLessThan(alfinete.y + alfinete.height);
		expect((await medir(mapa)).height).toBeGreaterThanOrEqual(44);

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
		await expect(page.getByRole('heading', { level: 1, name: 'Responsabilidades' })).toBeVisible();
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
		// O nome de cada botão tem a palavra que aparece nele: é por ela que o comando de voz acha.
		for (const palavra of ['Veio', 'Atrasou', 'Faltou']) {
			const nome = new RegExp(`^João Vitor Cavalcanti ${palavra}$`, 'i');
			await expect(page.getByRole('button', { name: nome })).toHaveText(palavra);
		}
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

	test('novo evento cabe na primeira tela, e “Mais opções” diz o que está valendo', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'bruno@eagles.local');
		// Um local recente com endereço comprido também não empurra o botão para fora da tela.
		for (const numero of [100, 200, 300]) {
			await criarPelaApi(page, {
				title: `Encontro na Rua Exemplo, ${numero} (E2E)`,
				startsAt: daquiADias(30, 19, 0).toISOString(),
				location: `Rua Exemplo do Endereço Comprido, ${numero} - Bairro Central`
			});
		}
		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		const mais = maisOpcoes(page);
		const criar = page.getByRole('button', { name: 'Criar evento' });

		// À vista, só o que todo encontro precisa.
		await expect(page.getByLabel('Nome do evento')).toBeVisible();
		await expect(page.getByLabel('Começa')).toBeVisible();
		await expect(page.getByLabel('Local', { exact: true })).toBeVisible();
		for (const campo of ['#tipo', '#grupo', '#fim', '#local-url', '#responsavel', '#descricao']) {
			await expect(page.locator(campo)).toBeHidden();
		}
		await expect(page.getByRole('group', { name: /Público-alvo|Confirmação|Repetir/ })).toHaveCount(
			0
		);
		await expect(mais).toContainText(
			'PG (Pequeno Grupo), para toda a equipe, com confirmação de presença, não se repete'
		);
		const barra = await page.getByRole('navigation', { name: 'Atalhos' }).boundingBox();
		const botao = await criar.boundingBox();
		expect(botao!.y + botao!.height).toBeLessThanOrEqual(barra!.y);
		await verificarSemOverflow(page, 'novo-evento-curto');

		// Um erro num campo guardado abre as opções e leva até ele.
		await page.getByLabel('Nome do evento').fill('Encontro curto (E2E)');
		await page.getByLabel('Começa').fill(valorLocal(daquiADias(12, 19, 30)));
		await mais.click();
		await page.getByLabel('Link do Google Maps').fill('maps sem https');
		await mais.click();
		await expect(page.getByLabel('Link do Google Maps')).toBeHidden();
		await criar.click();
		await expect(page.getByLabel('Link do Google Maps')).toBeFocused();
		await expect(page.getByText('Informe um link válido começando com https://')).toBeVisible();

		await page.getByLabel('Link do Google Maps').fill('');
		await page.getByRole('radio', { name: 'Subgrupos específicos' }).check();
		await verificarSemOverflow(page, 'novo-evento-mais-opcoes');
		await mais.click();
		await expect(mais).toContainText('público a escolher');
		await criar.click();
		await expect(page.getByRole('radio', { name: 'Subgrupos específicos' })).toBeFocused();
		await expect(page.getByText('Escolha pelo menos um subgrupo')).toBeInViewport();

		await page.getByRole('checkbox', { name: 'Subgrupo A' }).check();
		await expect(page.getByText('Escolha pelo menos um subgrupo')).toHaveCount(0);
		await mais.click();
		await expect(mais).toContainText('só para Subgrupo A');
		await criar.click();
		await page.waitForURL(/\/eventos\/[0-9a-f-]+$/);
		await expect(page.getByText('Público: Só para Subgrupo A')).toBeVisible();
		erros.verificar();
	});

	test('sem o que sugerir, tipo e subgrupo ficam à vista', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'bruno@eagles.local');
		// Um papel que só cuida de subgrupos, numa equipe com dois tipos e sem o PG.
		await page.route('**/api/eventos/opcoes', async (rota) => {
			const resposta = await rota.fetch();
			const opcoes = await resposta.json();
			const tipos = ['Culto', 'Passeio'].map((name, i) => ({ id: `tipo-${i}`, name }));
			await rota.fulfill({ response: resposta, json: { ...opcoes, tipos, podeSemGrupo: false } });
		});
		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		await expect(maisOpcoes(page)).toContainText('Para toda a equipe, com confirmação de presença');
		await page.getByLabel('Nome do evento').fill('Encontro sem sugestão (E2E)');
		await page.getByLabel('Começa').fill(valorLocal(daquiADias(12, 19, 30)));
		await page.getByRole('button', { name: 'Criar evento' }).click();
		await expect(page.locator('#tipo')).toBeFocused();
		await expect(page.getByText('Escolha o subgrupo deste evento.')).toBeVisible();

		// Escolhidos, continuam onde estão; o que mudou junto aparece no resumo.
		await page.locator('#tipo').selectOption({ label: 'Culto' });
		await page.locator('#grupo').selectOption({ label: 'Subgrupo A' });
		await expect(page.locator('#tipo')).toBeVisible();
		await expect(maisOpcoes(page)).toContainText('Só para Subgrupo A, com confirmação');
		await expect(page.locator('#fim')).toBeHidden();
		erros.verificar();
	});

	test('mudar o começo leva o término junto, e o link do mapa antigo não passa despercebido', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'bruno@eagles.local');
		const LINK = 'https://maps.app.goo.gl/exemplo';
		const id = await criarPelaApi(page, {
			title: 'Encontro com mapa (E2E)',
			startsAt: daquiADias(3, 19, 30).toISOString(),
			endsAt: daquiADias(3, 21, 30).toISOString(),
			location: 'Rua Exemplo, 100',
			locationUrl: LINK,
			recorrencia: { frequencia: 'semanal', ate: valorLocal(daquiADias(10, 12, 0)).slice(0, 10) }
		});
		const mais = maisOpcoes(page);

		// Na série, a pergunta de quantos encontros mudam continua à vista.
		await page.goto(`/eventos/${id}/editar`, { waitUntil: 'networkidle' });
		await expect(page.locator('#descricao')).toBeHidden();
		await expect(page.getByRole('radio', { name: 'Mudar só este encontro' })).toBeVisible();
		await expect(mais).toContainText(/com confirmação de presença\s*$/);

		await page.goto(`/eventos/novo?duplicar=${id}`, { waitUntil: 'networkidle' });
		await expect(mais).toContainText('termina às 21:30, com link do mapa');
		await page.getByLabel('Começa').fill(valorLocal(daquiADias(11, 20, 0)));
		await expect(mais).toContainText('termina às 22:00');

		const recado = page.getByText('O link do mapa não mudou.');
		await expect(recado).toHaveCount(0);
		await page.getByLabel('Local', { exact: true }).fill('Rua Nova, 20');
		await expect(recado).toBeVisible();
		await page.getByRole('button', { name: 'Tirar o link' }).click();
		await expect(recado).toHaveCount(0);
		await expect(page.getByText('Link do mapa tirado.')).toBeFocused();
		await expect(mais).not.toContainText('com link do mapa');
		await verificarSemOverflow(page, 'duplicar-evento');

		await page.getByRole('button', { name: 'Criar evento' }).click();
		await page.waitForURL(/\/eventos\/[0-9a-f-]+$/);
		await expect(page.getByText(/20:00.*22:00/)).toBeVisible();
		await expect(page.getByRole('link', { name: /Abrir no Maps/ })).toHaveAttribute(
			'href',
			/Rua(%20|\+)Nova/
		);
		erros.verificar();
	});
});
