import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
	autorizacao,
	avancarAte,
	avancarAteOFim,
	entrarComo,
	enviarImagemPelaApi,
	monitorarErros,
	pngDeTeste,
	verificarSemOverflow
} from './helpers';

test.describe('E2E 10 — Hall da Fama', () => {
	test('casca: menu, abas e estante vazia', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1, name: 'Hall da Fama' })).toBeVisible();
		await expect(page.getByText('A estante ainda está vazia')).toBeVisible();
		await expect(page.getByRole('link', { name: 'Cadastrar troféu' }).first()).toBeVisible();
		await page.getByRole('tab', { name: 'Eagles Awards' }).click();
		await expect(page.getByText('Nenhuma premiação publicada')).toBeVisible();
		await verificarSemOverflow(page, 'hall-360');
		erros.verificar();
	});

	test('membro: chega pelo menu e não vê o cadastro', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'joao@eagles.local');
		await page.getByRole('link', { name: 'Hall da Fama' }).first().click();
		await expect(page.getByRole('heading', { level: 1, name: 'Hall da Fama' })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Cadastrar troféu' })).toHaveCount(0);
		erros.verificar();
	});

	test('estante: o troféu cadastrado aparece na prateleira do ano', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 1;
		const token = await page.evaluate(() => localStorage.getItem('eagles_token'));
		const res = await page.request.post('/api/hall/trofeus', {
			headers: { Authorization: `Bearer ${token}` },
			data: {
				nome: 'Campeões do Outside (E2E)',
				ano,
				eventoId: null,
				eventoNome: 'Outside',
				forma: 'taca',
				emblema: 'barraca',
				metal: 'ouro',
				arte: null,
				texto: 'Tema: Sacrifício.',
				fotos: []
			}
		});
		expect(res.status()).toBe(201);
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await expect(page.locator('.placa', { hasText: String(ano) })).toBeVisible();
		await expect(
			page.getByRole('button', { name: `Campeões do Outside (E2E), ${ano}` })
		).toBeVisible();
		await verificarSemOverflow(page, 'estante-360');
		erros.verificar();
	});

	test('detalhe: abre pela estante e mostra o que foi cadastrado', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /^Campeões do Outside \(E2E\)/ }).click();
		await expect(
			page.getByRole('heading', { level: 2, name: 'Campeões do Outside (E2E)' })
		).toBeVisible();
		await expect(page.getByText('Tema: Sacrifício.')).toBeVisible();
		await expect(page.getByText('1 de 1')).toBeVisible();
		await expect(page.getByRole('link', { name: 'Editar' })).toBeVisible();
		erros.verificar();
	});

	test('detalhe: o membro não vê Editar nem Apagar', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/hall-da-fama?visao=detalhe', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
		await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Apagar' })).toHaveCount(0);
		erros.verificar();
	});

	test('cadastro: troféu com evento digitado, arte e foto', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama/trofeus/novo', { waitUntil: 'networkidle' });
		await page.getByLabel('Nome do troféu').fill('Vitória na gincana (E2E)');
		await page.getByRole('radio', { name: 'Digitar' }).click();
		await page.getByLabel('Nome do evento').fill('Gincana da igreja');
		await page.getByRole('radio', { name: 'Escudo' }).click();
		await page.getByRole('radio', { name: 'Igreja' }).click();
		await page.getByRole('radio', { name: 'Prata' }).click();
		const imagem = (w: number, h: number, cor: string) =>
			sharp({ create: { width: w, height: h, channels: 3, background: cor } })
				.jpeg()
				.toBuffer();
		await page.getByLabel('Arte do evento').setInputFiles({
			name: 'arte.jpg',
			mimeType: 'image/jpeg',
			buffer: await imagem(600, 800, '#7a1d2a')
		});
		await expect(page.locator('.quadro-arte img')).toBeVisible();
		await page.getByLabel('Fotos').setInputFiles({
			name: 'foto.jpg',
			mimeType: 'image/jpeg',
			buffer: await imagem(800, 600, '#335577')
		});
		await expect(page.getByRole('button', { name: 'Tirar foto 1' })).toBeVisible();
		await page.getByRole('button', { name: 'Salvar troféu' }).click();
		await expect(
			page.getByRole('heading', { level: 2, name: 'Vitória na gincana (E2E)' })
		).toBeVisible();
		await expect(page.getByText('Gincana da igreja')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Abrir foto 1 de 1' })).toBeVisible();
		await verificarSemOverflow(page, 'trofeu-390');
		erros.verificar();
	});

	test('premiação: com indicados, título direto em grupo e uma revelada direto', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear();
		await page.goto('/hall-da-fama/premiacoes', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Criar premiação' }).click();
		await page
			.getByRole('dialog', { name: 'Criar premiação' })
			.getByRole('button', { name: 'Criar' })
			.click();
		await expect(
			page.getByRole('heading', { level: 1, name: `Eagles Awards ${ano}` })
		).toBeVisible();

		await page.getByRole('button', { name: 'Adicionar categoria' }).click();
		await page.getByLabel('Nome da categoria').nth(0).fill('Mais animado');
		await page.getByRole('button', { name: 'Adicionar registro' }).nth(0).click();
		let folha = page.getByRole('dialog', { name: 'Novo registro' });
		await folha.getByLabel('Buscar pessoa').fill('joao');
		await folha.getByRole('button', { name: 'João Vitor Cavalcanti' }).click();
		await folha.getByRole('button', { name: 'Salvar registro' }).click();
		await page.getByRole('button', { name: 'Adicionar registro' }).nth(0).click();
		folha = page.getByRole('dialog', { name: 'Novo registro' });
		await folha.getByRole('radio', { name: 'Nome digitado' }).click();
		await folha.getByLabel('Nome', { exact: true }).fill('Pedro Antigo');
		await folha.getByRole('button', { name: 'Salvar registro' }).click();
		await page
			.getByRole('group', { name: 'Vencedores de Mais animado' })
			.getByRole('checkbox', { name: 'João Vitor Cavalcanti' })
			.check();

		await page.getByRole('button', { name: 'Adicionar categoria' }).click();
		await page.getByLabel('Nome da categoria').nth(1).fill('Melhor dupla');
		await page.getByRole('button', { name: 'Adicionar registro' }).nth(1).click();
		folha = page.getByRole('dialog', { name: 'Novo registro' });
		await folha.getByRole('radio', { name: 'Grupo' }).click();
		await folha.getByLabel('Buscar pessoa').fill('letícia');
		await folha.getByRole('button', { name: 'Letícia Ferreira dos Santos' }).click();
		await folha.getByLabel('Buscar pessoa').fill('marina');
		await folha.getByRole('button', { name: 'Marina Souza Albuquerque' }).click();
		await folha.getByLabel('Nome do grupo (opcional)').fill('Dupla dinâmica');
		await folha.getByRole('button', { name: 'Salvar registro' }).click();
		await page
			.getByRole('group', { name: 'Vencedores de Melhor dupla' })
			.getByRole('checkbox', { name: 'Dupla dinâmica' })
			.check();
		// Com um registro só, não há o que escolher: a categoria já é direta.
		await expect(
			page.getByRole('radiogroup', { name: 'Como revelar Melhor dupla na cerimônia' })
		).toHaveCount(0);

		await page.getByRole('button', { name: 'Adicionar categoria' }).click();
		await page.getByLabel('Nome da categoria').nth(2).fill('Revelação');
		for (const nome of ['Carla Nova', 'Bruno Novo']) {
			await page.getByRole('button', { name: 'Adicionar registro' }).nth(2).click();
			folha = page.getByRole('dialog', { name: 'Novo registro' });
			await folha.getByRole('radio', { name: 'Nome digitado' }).click();
			await folha.getByLabel('Nome', { exact: true }).fill(nome);
			await folha.getByRole('button', { name: 'Salvar registro' }).click();
		}
		await page
			.getByRole('group', { name: 'Vencedores de Revelação' })
			.getByRole('checkbox', { name: 'Carla Nova' })
			.check();
		const revelar = page.getByRole('radiogroup', {
			name: 'Como revelar Revelação na cerimônia'
		});
		await expect(revelar.getByRole('radio', { name: 'Com indicados' })).toBeChecked();
		await revelar.getByRole('radio', { name: 'Direto' }).click();
		await expect(revelar.getByRole('radio', { name: 'Direto' })).toBeChecked();

		await page.getByRole('button', { name: 'Salvar alterações' }).click();
		await expect(page.getByText('Para publicar, falta')).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Abrir cerimônia' })).toBeVisible();
		await verificarSemOverflow(page, 'premiacao-390');
		erros.verificar();
	});

	test('premiação: foto para nome digitado, reaproveitada em outra categoria', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 390, height: 844 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 2;
		await page.goto('/hall-da-fama/premiacoes', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Criar premiação' }).click();
		const criar = page.getByRole('dialog', { name: 'Criar premiação' });
		await criar.getByLabel('Ano').fill(String(ano));
		await criar.getByRole('button', { name: 'Criar' }).click();
		await expect(
			page.getByRole('heading', { level: 1, name: `Eagles Awards ${ano}` })
		).toBeVisible();

		await page.getByRole('button', { name: 'Adicionar categoria' }).click();
		await page.getByLabel('Nome da categoria').nth(0).fill('Revelação');
		await page.getByRole('button', { name: 'Adicionar registro' }).nth(0).click();
		let folha = page.getByRole('dialog', { name: 'Novo registro' });
		await folha.getByRole('radio', { name: 'Nome digitado' }).click();
		await folha.getByLabel('Nome', { exact: true }).fill('Fulano Antigo');
		const png = await sharp({
			create: { width: 300, height: 300, channels: 3, background: '#335577' }
		})
			.png()
			.toBuffer();
		const [escolha] = await Promise.all([
			page.waitForEvent('filechooser'),
			folha.getByRole('button', { name: 'Adicionar foto' }).click()
		]);
		await escolha.setFiles({ name: 'fulano.png', mimeType: 'image/png', buffer: png });
		await expect(folha.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
		await expect(folha.getByRole('button', { name: 'Remover foto' })).toBeVisible();
		await folha.getByRole('button', { name: 'Salvar registro' }).click();

		await page.getByRole('button', { name: 'Adicionar categoria' }).click();
		await page.getByLabel('Nome da categoria').nth(1).fill('Melhor dupla');
		await page.getByRole('button', { name: 'Adicionar registro' }).nth(1).click();
		folha = page.getByRole('dialog', { name: 'Novo registro' });
		await folha.getByRole('radio', { name: 'Grupo' }).click();
		await folha.getByLabel('Buscar pessoa').fill('letícia');
		await folha.getByRole('button', { name: 'Letícia Ferreira dos Santos' }).click();
		await folha.getByLabel('Nome de quem não tem cadastro').fill('fulano antigo');
		await folha.getByRole('button', { name: 'Adicionar nome digitado' }).click();
		// O mesmo nome, com outras maiúsculas, já traz a foto da outra categoria.
		await expect(folha.getByRole('button', { name: 'Trocar foto de fulano antigo' })).toBeVisible();
		await folha.getByRole('button', { name: 'Salvar registro' }).click();

		await page.getByRole('button', { name: 'Salvar alterações' }).click();
		// Gravado, o botão sai: não há mais o que salvar.
		await expect(page.getByRole('button', { name: 'Salvar alterações' })).toHaveCount(0);
		await page.reload({ waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /^Editar .*fulano antigo/ }).click();
		folha = page.getByRole('dialog', { name: 'Editar registro' });
		await expect(folha.getByRole('button', { name: 'Trocar foto de fulano antigo' })).toBeVisible();
		await verificarSemOverflow(page, 'premiacao-foto-390');
		erros.verificar();
	});

	test('premiação: a foto que chega depois de fechar a folha não cai em outro registro', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		let folha = await abrirFolhaDeNovoRegistro(page, new Date().getFullYear() - 3);
		await folha.getByRole('radio', { name: 'Nome digitado' }).click();
		await folha.getByLabel('Nome', { exact: true }).fill('Fulano Lento');
		// O envio fica parado até o teste soltar, como numa conexão lenta.
		let soltar = () => {};
		const parado = new Promise<void>((ok) => (soltar = ok));
		await page.route('**/api/hall/fotos', async (rota) => {
			await parado;
			await rota.continue();
		});
		const [escolha] = await Promise.all([
			page.waitForEvent('filechooser'),
			folha.getByRole('button', { name: 'Adicionar foto' }).click()
		]);
		await escolha.setFiles({
			name: 'fulano.png',
			mimeType: 'image/png',
			buffer: await pngDeTeste()
		});
		await expect(folha.getByRole('button', { name: 'Enviando foto…' })).toBeVisible();
		// Durante o envio, o registro não muda de modo: a foto não fica sem dono.
		await expect(folha.getByRole('radio', { name: 'Grupo' })).toBeDisabled();
		await folha.getByRole('button', { name: 'Fechar' }).click();
		await expect(page.getByRole('dialog', { name: 'Novo registro' })).toHaveCount(0);

		await page.getByRole('button', { name: 'Adicionar registro' }).click();
		folha = page.getByRole('dialog', { name: 'Novo registro' });
		await folha.getByRole('radio', { name: 'Nome digitado' }).click();
		await folha.getByLabel('Nome', { exact: true }).fill('Ciclano Outro');
		const resposta = page.waitForResponse('**/api/hall/fotos');
		soltar();
		await (await resposta).finished();
		// Dá tempo de a tela tratar a resposta antes de conferir que nada mudou.
		await page.waitForTimeout(700);
		await expect(folha.getByRole('button', { name: 'Adicionar foto' })).toBeVisible();
		await expect(folha.getByRole('button', { name: 'Trocar foto' })).toHaveCount(0);
		erros.verificar();
	});

	test('premiação: o nome digitado com foto vira o primeiro membro ao trocar para Grupo', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const folha = await abrirFolhaDeNovoRegistro(page, new Date().getFullYear() - 4);
		await folha.getByRole('radio', { name: 'Nome digitado' }).click();
		await folha.getByLabel('Nome', { exact: true }).fill('Beltrana Avulsa');
		const [escolha] = await Promise.all([
			page.waitForEvent('filechooser'),
			folha.getByRole('button', { name: 'Adicionar foto' }).click()
		]);
		await escolha.setFiles({
			name: 'beltrana.png',
			mimeType: 'image/png',
			buffer: await pngDeTeste()
		});
		await expect(folha.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
		await folha.getByRole('radio', { name: 'Grupo' }).click();
		await expect(folha.getByRole('button', { name: 'Tirar Beltrana Avulsa' })).toBeVisible();
		await expect(
			folha.getByRole('button', { name: 'Trocar foto de Beltrana Avulsa' })
		).toBeVisible();
		erros.verificar();
	});

	test('membro: o cadastro da premiação não abre', async ({ page }) => {
		// Sem monitorarErros: o 403 esperado aparece no console do navegador.
		await entrarComo(page, 'joao@eagles.local');
		await page.goto(`/hall-da-fama/premiacoes/${new Date().getFullYear()}`, {
			waitUntil: 'networkidle'
		});
		await expect(
			page.getByText('Só líderes e conselheiros cuidam do Eagles Awards.')
		).toBeVisible();
		await expect(page.getByText('Mais animado')).toHaveCount(0);
	});

	test.describe('com a rede observada', () => {
		// Sem o service worker no meio, o `page.route` e o `waitForRequest` veem o pedido.
		test.use({ serviceWorkers: 'block' });

		test('cerimônia: se a premiação mudou depois de aberta, publicar avisa e não publica', async ({
			page
		}) => {
			const erros = monitorarErros(page);
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await page.setViewportSize({ width: 1280, height: 720 });
			await entrarComo(page, 'ana@eagles.local');
			const ano = new Date().getFullYear();
			// Alguém gravou a premiação depois que a cerimônia abriu: o servidor recusa com 409.
			await page.route(`**/api/hall/premiacoes/${ano}/publicar`, (rota) =>
				rota.fulfill({
					status: 409,
					json: {
						erro: 'Esta premiação mudou desde que você abriu. Recarregue para ver a versão atual.'
					}
				})
			);
			await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
			await page.getByRole('button', { name: 'Começar' }).click();
			await avancarAteOFim(page);
			await page.getByRole('button', { name: 'Publicar resultados' }).click();
			const dialogo = page.getByRole('dialog');
			await dialogo.getByRole('button', { name: 'Publicar' }).click();
			await expect(
				dialogo.getByText(
					'A premiação mudou depois que a cerimônia foi aberta. Confira o cadastro antes de publicar.'
				)
			).toBeVisible();
			await expect(dialogo.getByText(/Confira a internet/)).toHaveCount(0);
			await expect(page.getByText('Resultados publicados')).toHaveCount(0);
			// O 409 aparece no console do navegador como recurso recusado; erro de página não pode haver.
			expect(erros.pageErrors).toEqual([]);
		});
	});

	test('cerimônia: do começo ao fim pelo teclado e publicar', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear();
		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		await expect(page.getByRole('link', { name: 'Início' })).toHaveCount(0);
		await page.getByRole('button', { name: 'Começar' }).click();
		const anuncios = await gravarAnuncios(page);
		// O toque duplo do passador avança uma etapa só, mesmo com movimento reduzido. Os dois saem
		// juntos: com dois `press`, o segundo só sairia depois de a página responder ao primeiro.
		await esperarToqueLivre(page);
		await page.evaluate(() => {
			for (let i = 0; i < 2; i++) {
				document.body.dispatchEvent(
					new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
				);
			}
		});
		await page.waitForTimeout(700);
		expect(await anuncios.jsonValue()).toEqual([
			`Eagles Awards ${ano}`,
			`Troféus de ${ano}: Vitória na gincana (E2E)`
		]);
		// No suspense o toque não faz nada, e o vencedor vem sozinho em 0,8 s.
		await avancarAteOFim(page);
		const vistos = await anuncios.jsonValue();
		expect(vistos).toContain('Indicados: João Vitor Cavalcanti e Pedro Antigo');
		expect(vistos).toContain('Vencedor: João Vitor Cavalcanti');
		expect(vistos).toContain('Vencedor: Dupla dinâmica');
		expect(vistos.some((t) => t.startsWith('Indicados: Dupla'))).toBe(false);
		// "Revelação" vai direto: do título ao suspense e à vencedora, sem os indicados.
		const revelacao = vistos.indexOf('Categoria: Revelação');
		expect(vistos.slice(revelacao, revelacao + 3)).toEqual([
			'Categoria: Revelação',
			'E o vencedor é…',
			'Vencedor: Carla Nova'
		]);
		expect(vistos.some((t) => t.includes('Bruno Novo'))).toBe(false);
		await page.getByRole('button', { name: 'Publicar resultados' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
		await expect(page.getByText('Resultados publicados')).toBeVisible();
		erros.verificar();
	});

	test('cerimônia: o brilho do texto em ouro quebra as linhas igual ao texto', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto(`/hall-da-fama/cerimonia/${new Date().getFullYear()}`, {
			waitUntil: 'networkidle'
		});
		await page.getByRole('button', { name: 'Começar' }).click();
		const textos = page.locator('.texto-ouro');
		await expect(textos.first().locator('.reflexo')).toBeAttached();
		// A cópia clara que o brilho mostra precisa ocupar as mesmas linhas do texto: se ela
		// quebra diferente, aparece um fantasma das letras fora do lugar.
		const alturas = await textos.evaluateAll((els) =>
			els.map((el) => ({
				texto: el.querySelector('.ouro')!.textContent,
				ouro: el.querySelector('.ouro')!.getBoundingClientRect().height,
				reflexo: el.querySelector('.reflexo')!.getBoundingClientRect().height
			}))
		);
		expect(alturas.length).toBeGreaterThan(0);
		for (const a of alturas) expect(a.reflexo, a.texto ?? '').toBeCloseTo(a.ouro, 0);
		erros.verificar();
	});

	test('cerimônia: a águia mergulha na abertura e pousa no card do vencedor', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto(`/hall-da-fama/cerimonia/${new Date().getFullYear()}`, {
			waitUntil: 'networkidle'
		});
		const carregada = (seletor: string) =>
			page
				.locator(seletor)
				.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);

		await page.getByRole('button', { name: 'Começar' }).click();
		await expect(page.locator('.brasao-bando')).toBeVisible();
		expect(await carregada('img.voo-abertura')).toBe(true);

		// Da categoria ao vencedor: cada etapa segura o próximo toque até a animação dela acabar.
		await page.keyboard.press('Escape');
		await page.getByLabel('Começar por').selectOption({ label: 'Mais animado' });
		await page.getByRole('button', { name: 'Começar' }).click();
		await expect(page.locator('.brasao-categoria')).toBeVisible();
		await avancarAte(page, 'Vencedor: João Vitor Cavalcanti');
		expect(await carregada('img.aguia-vencedor')).toBe(true);
		await expect(page.locator('.pena-vencedor').first()).toBeAttached();
		erros.verificar();
	});

	test('resultados: o membro vê os cards, vira um e vê o selo no Perfil', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'joao@eagles.local');
		const ano = new Date().getFullYear();
		await page.goto('/hall-da-fama?aba=premios', { waitUntil: 'networkidle' });
		await expect(page.getByText(`Eagles Awards ${ano}`)).toBeVisible();
		const card = page.getByRole('button', { name: /^Mais animado: João Vitor Cavalcanti/ });
		await card.click();
		await expect(card).toHaveAttribute('aria-pressed', 'true');
		await expect(card).toContainText('Pedro Antigo');
		await expect(card.locator('.brasao-verso')).toBeAttached();
		// Em grupo vencedor, cada integrante ganha seu próprio card individual no Hall.
		await expect(
			page.getByRole('button', {
				name: /^Melhor dupla: Letícia Ferreira dos Santos \(Dupla dinâmica\)/
			})
		).toBeVisible();
		await expect(
			page.getByRole('button', {
				name: /^Melhor dupla: Marina Souza Albuquerque \(Dupla dinâmica\)/
			})
		).toBeVisible();
		// Revelada direto na cerimônia, mas os indicados continuam no verso do card.
		const revelacao = page.getByRole('button', { name: /^Revelação: Carla Nova/ });
		await revelacao.click();
		await expect(revelacao).toContainText('Bruno Novo');
		// A águia pousa na faixa do ano.
		await expect
			.poll(() =>
				page
					.locator('img.aguia-faixa')
					.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
			)
			.toBe(true);
		await verificarSemOverflow(page, 'cards-360');
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await expect(page.locator('.selo-premio')).toContainText(`Mais animado ${ano}`);
		erros.verificar();
	});

	test('resultados: a luz e o brilho dos cards não fazem a página rolar de lado', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/hall-da-fama?aba=premios', { waitUntil: 'networkidle' });
		await expect(page.getByRole('button', { name: /^Mais animado/ })).toBeVisible();
		// As animações paradas em vários pontos do ciclo, o brilho do título no fim da passada.
		for (const ms of [0, 1500, 3000, 4500]) {
			await page.evaluate((ms) => {
				for (const a of document.getAnimations()) {
					a.pause();
					a.currentTime = ms;
				}
			}, ms);
			await verificarSemOverflow(page, `cards-360-${ms}ms`);
		}
		erros.verificar();
	});

	test('cerimônia: sair no meio volta ao preparo, sem abrir o cadastro com os vencedores', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const cerimonia = `/hall-da-fama/cerimonia/${new Date().getFullYear()}`;
		await page.goto(cerimonia, { waitUntil: 'networkidle' });
		const comecar = page.getByRole('button', { name: 'Começar' });

		// Esc (o botão de parar do passador manda Esc) no meio da apresentação.
		await comecar.click();
		await avancarAte(page, /^Indicados:/);
		await page.keyboard.press('Escape');
		await expect(comecar).toBeVisible();
		expect(new URL(page.url()).pathname).toBe(cerimonia);
		// Para retomar de onde parou.
		await expect(page.getByLabel('Começar por')).toHaveValue('0');

		// O botão "Sair" da tela faz o mesmo.
		await comecar.click();
		await avancarAte(page, /^Indicados:/);
		await page.mouse.move(640, 650);
		await page.getByRole('button', { name: 'Sair' }).click();
		await expect(comecar).toBeVisible();
		expect(new URL(page.url()).pathname).toBe(cerimonia);
		erros.verificar();
	});

	test('o rascunho com os vencedores não fica guardado no aparelho', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		// Os pedidos seguintes passam pelo service worker só depois que ele assume a página.
		await page.evaluate(async () => {
			await navigator.serviceWorker.ready;
			if (navigator.serviceWorker.controller) return;
			await new Promise((pronto) =>
				navigator.serviceWorker.addEventListener('controllerchange', pronto, { once: true })
			);
		});
		await page.goto(`/hall-da-fama/premiacoes/${new Date().getFullYear()}`, {
			waitUntil: 'networkidle'
		});
		const guardados = () =>
			page.evaluate(async () => {
				const caminhos: string[] = [];
				for (const chave of await caches.keys()) {
					const cache = await caches.open(chave);
					for (const pedido of await cache.keys()) caminhos.push(new URL(pedido.url).pathname);
				}
				return caminhos;
			});
		// A lista de pessoas, pedida junto, fica guardada: prova que o service worker estava ativo.
		await expect.poll(async () => (await guardados()).includes('/api/hall/pessoas')).toBe(true);
		await page.waitForTimeout(500);
		expect((await guardados()).filter((c) => c.startsWith('/api/hall/premiacoes'))).toEqual([]);
	});

	test('estúdio 3D: personaliza tema, cores, luzes e tempos ao vivo no Hall e na Cerimônia', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama?visao=detalhe', { waitUntil: 'networkidle' });

		// Abre o Estúdio 3D no Hall da Fama, troca para Aurora Celestial e salva para a equipe.
		await page.getByRole('button', { name: 'Estúdio 3D' }).click();
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
		await expect(estudio).toBeVisible();
		await expect(estudio.getByRole('button', { name: 'Roteiro', exact: true })).toHaveCount(0);
		await estudio.getByRole('button', { name: /Aurora Celestial/ }).click();
		await estudio.getByRole('button', { name: 'Salvar p/ equipe' }).click();
		await expect(page.getByText('Visual salvo como padrão da equipe')).toBeVisible();

		// Confirma que a variável CSS da cor de acento mudou para o tema Aurora Celestial (#63d2ff).
		const acento = await page
			.locator('main.conteudo')
			.evaluate((el) => getComputedStyle(el).getPropertyValue('--hall-acento').trim());
		expect(acento).toBe('#63d2ff');

		// Fecha com Escape e valida que o troféu 3D renderizou sem erros.
		await page.keyboard.press('Escape');
		await expect(estudio).toHaveCount(0);

		// Abre a cerimônia e aciona o Estúdio 3D ao vivo pela tecla C.
		const ano = new Date().getFullYear();
		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Começar' }).click();
		await page.keyboard.press('c');
		await expect(estudio).toBeVisible();
		await estudio.getByRole('button', { name: 'Tempos' }).click();
		await expect(estudio.getByText(/Suspense/)).toBeVisible();
		await estudio.getByRole('button', { name: 'Temas' }).click();
		await estudio.getByRole('button', { name: /Star Wars/ }).click();
		await expect(page.locator('.palco.star-wars')).toBeVisible();
		await expect(page.locator('.comporta-img').first()).toBeVisible();
		await estudio.getByRole('button', { name: /Gala Eagles/ }).click();
		await estudio.getByRole('button', { name: 'Salvar p/ equipe' }).click();
		await page.keyboard.press('Escape');
		await expect(estudio).toHaveCount(0);
		// Fechar o Estúdio 3D com Escape não deve encerrar a cerimônia.
		await expect(page.getByRole('button', { name: 'Começar' })).toHaveCount(0);

		// Ocultar barra de controles pelo botão e restaurar pelo atalho H e pelo botão discreto.
		await page.getByRole('button', { name: 'Ocultar barra' }).click();
		await expect(page.locator('.controles')).toHaveClass(/oculta/);
		await expect(page.getByRole('button', { name: 'Mostrar barra' })).toBeAttached();
		// Mover o mouse não devolve a barra cheia enquanto oculta; só mostra o botão discreto.
		await page.mouse.move(640, 360);
		await expect(page.locator('.controles')).toHaveClass(/oculta/);
		await page.getByRole('button', { name: 'Mostrar barra' }).click();
		await expect(page.locator('.controles')).not.toHaveClass(/oculta/);
		// Atalho H alterna ocultar e mostrar novamente.
		await page.keyboard.press('h');
		await expect(page.locator('.controles')).toHaveClass(/oculta/);
		await page.keyboard.press('h');
		await expect(page.locator('.controles')).not.toHaveClass(/oculta/);

		// Aba Roteiro no painel (atalho G ou clique no indicador de progresso): transita entre abertura, categorias e encerramento sem vazar vencedores.
		const anuncio = page.locator('p.anuncio');
		await page.keyboard.press('g');
		await expect(estudio).toBeVisible();
		await expect(estudio.getByRole('button', { name: 'Roteiro', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect(estudio).not.toContainText('João Vitor Cavalcanti');
		await expect(estudio).not.toContainText('Carla Nova');
		await estudio.getByRole('button', { name: /Revelação/ }).click();
		await expect(estudio).toHaveCount(0);
		await expect(anuncio).toHaveText('Categoria: Revelação');

		await page.keyboard.press('g');
		await expect(estudio).toBeVisible();
		await estudio
			.locator('.roteiro-lista')
			.getByRole('button', { name: /^Encerramento/ })
			.click();
		await expect(anuncio).toHaveText('Fim da premiação');

		await page.keyboard.press('g');
		await expect(estudio).toBeVisible();
		await estudio
			.locator('.roteiro-lista')
			.getByRole('button', { name: /^Abertura/ })
			.click();
		await expect(anuncio).toHaveText(`Eagles Awards ${ano}`);

		erros.verificar();
	});

	test('múltiplos vencedores (empate): cada vencedor recebe seu próprio card na Cerimônia e no Hall', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 5;

		await page.goto('/hall-da-fama/premiacoes', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Criar premiação' }).click();
		const criar = page.getByRole('dialog', { name: 'Criar premiação' });
		await criar.getByLabel('Ano').fill(String(ano));
		await criar.getByRole('button', { name: 'Criar' }).click();
		await expect(
			page.getByRole('heading', { level: 1, name: `Eagles Awards ${ano}` })
		).toBeVisible();

		await page.getByRole('button', { name: 'Adicionar categoria' }).click();
		await page.getByLabel('Nome da categoria').nth(0).fill('Destaque Jedi');
		for (const nome of ['Luke Skywalker', 'Leia Organa', 'Han Solo']) {
			await page.getByRole('button', { name: 'Adicionar registro' }).nth(0).click();
			const folha = page.getByRole('dialog', { name: 'Novo registro' });
			await folha.getByRole('radio', { name: 'Nome digitado' }).click();
			await folha.getByLabel('Nome', { exact: true }).fill(nome);
			await folha.getByRole('button', { name: 'Salvar registro' }).click();
		}
		const grupoVencedores = page.getByRole('group', { name: 'Vencedores de Destaque Jedi' });
		await grupoVencedores.getByRole('checkbox', { name: 'Luke Skywalker' }).check();
		await grupoVencedores.getByRole('checkbox', { name: 'Leia Organa' }).check();
		await expect(page.getByText(/Empate: 2 vencedores marcados/)).toBeVisible();

		await page.getByRole('button', { name: 'Salvar alterações' }).click();
		await expect(page.getByRole('link', { name: 'Abrir cerimônia' })).toBeVisible();

		// Na cerimônia: revela os dois vencedores empatados em cards individuais lado a lado.
		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		await page.getByLabel('Começar por').selectOption({ label: 'Destaque Jedi' });
		await page.getByRole('button', { name: 'Começar' }).click();
		await avancarAte(page, 'Vencedores: Luke Skywalker e Leia Organa');
		await expect(page.locator('.card.vence')).toHaveCount(2);
		await expect(page.locator('.card.vence').nth(0)).toContainText('Luke Skywalker');
		await expect(page.locator('.card.vence').nth(1)).toContainText('Leia Organa');
		await expect(page.getByText('Empate · 2 vencedores')).toBeVisible();

		// Avança para o encerramento e publica os resultados.
		await avancarAteOFim(page);
		await page.getByRole('button', { name: 'Publicar resultados' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
		await expect(page.getByText('Resultados publicados')).toBeVisible();

		// No Hall da Fama (Resultados): cada vencedor empatado tem seu próprio card. A cerimônia
		// pediu tela cheia ao começar, e a janela em tela cheia não muda de tamanho.
		await page.evaluate(async () => {
			if (document.fullscreenElement) await document.exitFullscreen();
		});
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(`/hall-da-fama?aba=premios&ano=${ano}`, { waitUntil: 'networkidle' });
		const cardLuke = page.getByRole('button', { name: /^Destaque Jedi: Luke Skywalker/ });
		const cardLeia = page.getByRole('button', { name: /^Destaque Jedi: Leia Organa/ });
		await expect(cardLuke).toBeVisible();
		await expect(cardLeia).toBeVisible();
		// Virar um card não vira o outro, e o verso mostra ambos vencedores e o outro indicado.
		await cardLuke.click();
		await expect(cardLuke).toHaveAttribute('aria-pressed', 'true');
		await expect(cardLeia).toHaveAttribute('aria-pressed', 'false');
		await expect(cardLuke).toContainText('Han Solo');
		await verificarSemOverflow(page, 'empate-cards-390');
		erros.verificar();
	});

	test('cerimônia: exibe os troféus um por um em 3D com foto e descrição abaixo', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear();

		// Cadastra um segundo troféu no ano com descrição e foto para validar a navegação 1 por 1.
		await page.goto('/hall-da-fama/trofeus/novo', { waitUntil: 'networkidle' });
		await page.getByLabel('Nome do troféu').fill('Conquista da Resistência (E2E)');
		await page.getByRole('radio', { name: 'Digitar' }).click();
		await page.getByLabel('Nome do evento').fill('Outside Missão Final');
		await page.getByRole('radio', { name: 'Taça' }).click();
		await page.getByRole('radio', { name: 'Estrela' }).click();
		await page
			.getByLabel('Sobre a conquista')
			.fill('Equipe unida do começo ao fim, garantindo a estrela dourada na prova final.');
		const fotoConquista = await sharp({
			create: { width: 900, height: 600, channels: 3, background: '#1e3a5f' }
		})
			.jpeg()
			.toBuffer();
		await page.getByLabel('Fotos').setInputFiles({
			name: 'conquista.jpg',
			mimeType: 'image/jpeg',
			buffer: fotoConquista
		});
		await expect(page.getByRole('button', { name: 'Tirar foto 1' })).toBeVisible();
		await page.getByRole('button', { name: 'Salvar troféu' }).click();
		await expect(
			page.getByRole('heading', { level: 2, name: 'Conquista da Resistência (E2E)' })
		).toBeVisible();

		// Na tela de preparo da cerimônia, ativa "Um por um em 3D" e começa.
		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		const grupoModoTrofeus = page.getByRole('group', {
			name: 'Como exibir os troféus na cerimônia'
		});
		await grupoModoTrofeus.getByRole('button', { name: 'Um por um em 3D' }).click();
		await page.getByRole('button', { name: 'Começar' }).click();

		const anuncio = page.locator('p.anuncio');
		await expect(anuncio).toHaveText(`Eagles Awards ${ano}`);

		// Avança da abertura para o primeiro troféu individual em 3D.
		await avancarAte(page, /^Troféu 1 de /);
		await expect(page.locator('.trofeu-individual')).toBeVisible();
		await expect(page.locator('.palco-trofeu-3d-cena')).toBeVisible();
		await expect(page.locator('img.foto-trofeu-img')).toBeVisible();
		await expect
			.poll(() =>
				page
					.locator('img.foto-trofeu-img')
					.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
			)
			.toBe(true);
		await expect(page.locator('.descricao-trofeu-ind')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Próximo troféu' })).toBeVisible();

		// Confirma geometricamente que a descrição aparece abaixo da vitrine 3D + foto.
		const [vitrineBox, descBox] = await Promise.all([
			page.locator('.vitrine-trofeu-ind').boundingBox(),
			page.locator('.descricao-trofeu-ind').boundingBox()
		]);
		expect(vitrineBox).not.toBeNull();
		expect(descBox).not.toBeNull();
		expect(descBox!.y).toBeGreaterThanOrEqual(vitrineBox!.y + vitrineBox!.height - 2);

		// Avança para o segundo troféu (Conquista da Resistência) e valida foto + descrição.
		await avancarAte(page, /^Troféu 2 de /);
		await expect(page.locator('.trofeu-individual')).toContainText(
			'Conquista da Resistência (E2E)'
		);
		await expect(page.locator('.descricao-trofeu-ind')).toContainText(
			'Equipe unida do começo ao fim, garantindo a estrela dourada na prova final.'
		);
		await expect
			.poll(() =>
				page
					.locator('img.foto-trofeu-img')
					.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)
			)
			.toBe(true);
		await expect(page.getByRole('button', { name: 'Primeira categoria' })).toBeVisible();

		// Confirma que a aba Roteiro lista cada troféu individualmente e permite pular para o 1º.
		await page.keyboard.press('g');
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
		await expect(estudio).toBeVisible();
		await expect(estudio.getByText('Troféus e conquistas')).toBeVisible();
		await estudio.getByRole('button', { name: /Vitória na gincana \(E2E\)/ }).click();
		await expect(estudio).toHaveCount(0);
		await expect(page.locator('.trofeu-individual')).toContainText('Vitória na gincana (E2E)');
		// Troféu com foto e arte permite alternar entre Foto 1 e Arte.
		await page.getByRole('tab', { name: 'Arte' }).click();
		await expect(page.locator('.selo-midia-trofeu')).toHaveText('Arte do evento');

		// Restaura a opção padrão para não afetar outros testes locais.
		await page.keyboard.press('c');
		await estudio.getByRole('button', { name: '3D', exact: true }).click();
		await estudio.getByRole('button', { name: 'Todos juntos' }).click();
		await expect(page.locator('.fila-trofeus')).toBeVisible();

		erros.verificar();
	});

	test('cerimônia: com os textos no limite, um troféu por vez cabe entre a cortina e a barra de controles', async ({
		page
	}) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 14;
		const frase = 'Equipe unida do começo ao fim, com garra e alegria em cada prova. ';
		await criarTrofeuPelaApi(page, {
			ano,
			nome: frase.repeat(2).slice(0, 80),
			eventoNome: frase.repeat(2).slice(0, 120),
			texto: frase.repeat(16).slice(0, 1000),
			fotos: [await enviarImagemPelaApi(page, 'trofeu_foto')]
		});
		await criarPremiacaoPelaApi(page, ano);

		await page.goto(`/hall-da-fama/cerimonia/${ano}`);
		await abrirPrimeiroTrofeuUmPorUm(page);
		await expect(page.locator('.moldura-foto-trofeu')).toBeVisible();
		const caixa = async (seletor: string) => (await page.locator(seletor).first().boundingBox())!;

		// A franja passa na frente da cena: as etiquetas começam depois do ponto mais baixo dela.
		const fimDaFranja = await page
			.locator('svg.bando path[stroke-dasharray]')
			.first()
			.evaluate((el: SVGPathElement) => {
				const { y, height } = el.getBBox();
				const fim = y + height + Number(el.getAttribute('stroke-width')) / 2;
				return new DOMPoint(0, fim).matrixTransform(el.getScreenCTM()!).y;
			});
		expect.soft((await caixa('.chip-trofeu-ind')).y).toBeGreaterThan(fimDaFranja);

		// O troféu e a foto encolhem para caber, sem entrar por baixo da descrição.
		const descricao = await caixa('.descricao-trofeu-ind');
		for (const seletor of ['.palco-trofeu-3d-cena', '.moldura-foto-trofeu']) {
			const { y, height } = await caixa(seletor);
			expect.soft(y + height, seletor).toBeLessThanOrEqual(descricao.y);
		}

		// A barra de controles aparece a cada movimento do mouse, sempre no mesmo lugar.
		const fimDaDescricao = descricao.y + descricao.height;
		expect.soft(fimDaDescricao).toBeLessThanOrEqual((await caixa('.controles')).y);
	});

	test('cerimônia: categorias da noite entram 1 por 1 lentamente após introdução e troféus do ano', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear();

		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		// Ativa Star Wars (que liga introdução narrativa + anúncio geral das categorias).
		await page.getByRole('button', { name: /Star Wars/ }).click();
		await page.getByRole('button', { name: 'Começar' }).click();

		const anuncio = page.locator('p.anuncio');
		await expect(anuncio).toHaveText(`Eagles Awards ${ano}`);

		// 1) Abertura -> Introdução narrativa
		await avancarAte(page, /^Introdução:/);
		await expect(page.getByRole('button', { name: 'Troféus do ano' })).toBeVisible();

		// 2) Introdução -> Troféus do ano (prêmios do ano)
		await avancarAte(page, new RegExp(`^Troféus de ${ano}:`));
		await expect(page.getByRole('button', { name: 'Ver categorias' })).toBeVisible();

		// 3) Troféus do ano -> Categorias da noite (transição natural + entrada 1 por 1 pausada)
		await avancarAte(page, /^Categorias desta noite:/);
		await expect(page.locator('.anuncio-categorias')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Primeira categoria' })).toBeVisible();

		// Confirma que os atrasos de entrada das categorias são estritamente crescentes e pausados (>= 0,5s cada).
		const atrasos = await page
			.locator('.item-cat-anuncio')
			.evaluateAll((els) =>
				els.map((el) => parseFloat((el as HTMLElement).style.animationDelay || '0'))
			);
		expect(atrasos.length).toBeGreaterThanOrEqual(3);
		for (let i = 1; i < atrasos.length; i++) {
			expect(atrasos[i]! - atrasos[i - 1]!).toBeGreaterThanOrEqual(0.5);
		}

		// No começo da entrada (~1,5s), o 1º item já começou a aparecer enquanto o último ainda aguarda.
		await page.waitForTimeout(1600);
		const [opPrimeiro, opUltimo] = await page
			.locator('.item-cat-anuncio')
			.evaluateAll((els) => [
				parseFloat(getComputedStyle(els[0]!).opacity),
				parseFloat(getComputedStyle(els[els.length - 1]!).opacity)
			]);
		expect(opPrimeiro).toBeGreaterThan(0.15);
		expect(opUltimo).toBeLessThan(0.15);

		// Após o tempo total da cascata lenta, todas as categorias ficam totalmente visíveis.
		await expect
			.poll(() =>
				page
					.locator('.item-cat-anuncio')
					.last()
					.evaluate((el) => parseFloat(getComputedStyle(el).opacity))
			)
			.toBeGreaterThan(0.95);

		// Restaura o tema padrão para manter o ambiente limpo.
		await page.keyboard.press('c');
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
		await estudio.getByRole('button', { name: 'Temas', exact: true }).click();
		await estudio.getByRole('button', { name: /Gala Eagles/ }).click();
		erros.verificar();
	});

	test('modelo exclusivo: cadastra troféu Enigma em 2D e 3D (Sculta) e exibe na estante, detalhe e cerimônia', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear();

		// Garante que os modelos 3D GLB esculpidos no Sculta (Enigma e Bible Games) são servidos corretamente.
		for (const glb of ['/arte/trofeus/enigma.glb', '/arte/trofeus/bible-games.glb']) {
			const glbRes = await page.request.get(glb);
			expect(glbRes.status(), glb).toBe(200);
			const glbBuf = await glbRes.body();
			expect(glbBuf.subarray(0, 4).toString('ascii'), glb).toBe('glTF');
		}

		// Cadastra também o troféu exclusivo Bible Games e confere na estante e no detalhe.
		await page.goto('/hall-da-fama/trofeus/novo', { waitUntil: 'networkidle' });
		await page.getByLabel('Nome do troféu').fill('Bible Games 2026 (E2E)');
		await page.getByRole('radio', { name: 'Digitar' }).click();
		await page.getByLabel('Nome do evento').fill('Bible Games');
		await page.getByRole('radio', { name: 'Modelo exclusivo' }).click();
		await page.getByRole('radio', { name: /Bible Games/ }).click();
		await expect(page.getByRole('radio', { name: /Bible Games/ })).toBeChecked();
		await page.getByRole('button', { name: 'Ver em 3D' }).click();
		await expect(page.getByRole('img', { name: 'Prévia 3D do troféu' })).toBeVisible();
		await page.getByRole('button', { name: 'Ver em 2D' }).click();
		await page.getByLabel('Sobre a conquista').fill('Campeões do Bible Games 2026.');
		await page.getByRole('button', { name: 'Salvar troféu' }).click();
		await expect(
			page.getByRole('heading', { level: 2, name: 'Bible Games 2026 (E2E)' })
		).toBeVisible();
		await expect(page.getByText('Exclusivo · Bible Games')).toBeVisible();

		// Cadastra um troféu usando o modelo exclusivo Enigma.
		await page.goto('/hall-da-fama/trofeus/novo', { waitUntil: 'networkidle' });
		await page.getByLabel('Nome do troféu').fill('Enigma Outside 2026 (E2E)');
		await page.getByRole('radio', { name: 'Digitar' }).click();
		await page.getByLabel('Nome do evento').fill('Enigma Outside');
		await page.getByRole('radio', { name: 'Modelo exclusivo' }).click();
		await expect(page.getByRole('radio', { name: /Enigma/ })).toBeChecked();
		// Alterna a prévia 2D <-> 3D dentro do formulário.
		await page.getByRole('button', { name: 'Ver em 3D' }).click();
		await expect(page.getByRole('img', { name: 'Prévia 3D do troféu' })).toBeVisible();
		await page.getByRole('button', { name: 'Ver em 2D' }).click();
		await page
			.getByLabel('Sobre a conquista')
			.fill('Todos os enigmas decifrados com precisão pela equipe.');
		await page.getByRole('button', { name: 'Salvar troféu' }).click();

		// Detalhe do troféu mostra selo exclusivo + texto.
		await expect(
			page.getByRole('heading', { level: 2, name: 'Enigma Outside 2026 (E2E)' })
		).toBeVisible();
		await expect(page.getByText('Exclusivo · Enigma')).toBeVisible();
		await expect(
			page.getByText('Todos os enigmas decifrados com precisão pela equipe.')
		).toBeVisible();

		// Estante 2D exibe o medalhão exclusivo Enigma sem overflow.
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await expect(
			page.getByRole('button', { name: `Enigma Outside 2026 (E2E), ${ano}` })
		).toBeVisible();
		await verificarSemOverflow(page, 'enigma-estante-1280');

		// Na cerimônia em modo "Um por um em 3D", pula pelo Roteiro até o troféu Enigma.
		await page.goto(`/hall-da-fama/cerimonia/${ano}`, { waitUntil: 'networkidle' });
		await page
			.getByRole('group', { name: 'Como exibir os troféus na cerimônia' })
			.getByRole('button', { name: 'Um por um em 3D' })
			.click();
		await page.getByRole('button', { name: 'Começar' }).click();
		await page.keyboard.press('g');
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');
		await expect(estudio).toBeVisible();
		await estudio.getByRole('button', { name: /Enigma Outside 2026 \(E2E\)/ }).click();
		await expect(page.locator('.trofeu-individual')).toContainText('Enigma Outside 2026 (E2E)');
		await expect(page.locator('.trofeu-individual')).toContainText('Exclusivo · Enigma');
		await expect(page.locator('.descricao-trofeu-ind')).toContainText(
			'Todos os enigmas decifrados com precisão pela equipe.'
		);

		// Restaura o modo padrão de vitrine.
		await page.keyboard.press('c');
		await estudio.getByRole('button', { name: '3D', exact: true }).click();
		await estudio.getByRole('button', { name: 'Todos juntos' }).click();
		erros.verificar();
	});

	test('cerimônia: com a página travada, o segundo toque não pula a etapa', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		const ano = new Date().getFullYear() - 16;
		for (const nome of ['Primeiro', 'Segundo', 'Terceiro']) {
			await criarTrofeuPelaApi(page, { ano, nome, eventoNome: 'Gincana' });
		}
		await criarPremiacaoPelaApi(page, ano);
		await page.goto(`/hall-da-fama/cerimonia/${ano}`);
		await abrirPrimeiroTrofeuUmPorUm(page);
		const anuncio = page.locator('p.anuncio');

		// O toque duplo: os dois saem juntos, e o segundo só é tratado depois da travada.
		await esperarToqueLivre(page);
		await tocarDuasVezesComTravada(page, 'toque duplo');
		await esperarToqueLivre(page);
		await expect(anuncio).toHaveText('Troféu 2 de 3: Segundo — Gincana');

		// A tela parada: quem não viu a etapa mudar toca de novo, já depois do tempo dela.
		await tocarDuasVezesComTravada(page, 'tela parada');
		await esperarToqueLivre(page);
		await expect(anuncio).toHaveText('Troféu 3 de 3: Terceiro — Gincana');

		// Passada a travada, o toque volta a avançar.
		await page.keyboard.press('ArrowRight');
		await expect(anuncio).toHaveText('Fim da premiação');
	});

	test.describe('com a rede ruim', () => {
		// Sem o service worker no meio, o `page.route` vê os pedidos.
		test.use({ serviceWorkers: 'block' });

		test('fica o desenho do troféu, o 3D volta sem recarregar e a cerimônia não espera', async ({
			page
		}) => {
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await page.setViewportSize({ width: 1280, height: 720 });
			await entrarComo(page, 'ana@eagles.local');
			const ano = new Date().getFullYear() - 12;
			await criarTrofeuPelaApi(page, {
				ano,
				nome: 'Enigma de teste (E2E)',
				eventoNome: 'Enigma',
				forma: 'enigma'
			});
			await criarPremiacaoPelaApi(page, ano);

			let rede: 'caiu' | 'normal' | 'parada' = 'caiu';
			let pedidos = 0;
			await page.route('**/arte/trofeus/enigma.glb', async (rota) => {
				pedidos += 1;
				if (rede === 'caiu') await rota.abort();
				else if (rede === 'normal') await rota.continue();
				// Parada: o pedido fica sem resposta.
			});

			// O modelo não chega: no lugar do 3D fica o desenho do próprio Enigma, não outro troféu.
			const item = page.getByRole('button', { name: `Enigma de teste (E2E), ${ano}` });
			const trofeu = page.locator('.trofeu-3d-wrap');
			await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
			await item.click();
			await expect.poll(() => pedidos).toBe(1);
			await expect(trofeu.locator('canvas')).toHaveCount(0);
			await expect(trofeu.locator('.fallback-svg')).toBeVisible();

			// A rede volta: ao abrir o troféu de novo, sem recarregar a página, vem o 3D.
			rede = 'normal';
			await page.getByRole('button', { name: 'Geral', exact: true }).click();
			await item.click();
			await expect(trofeu.locator('canvas.visivel')).toBeVisible();
			await expect(trofeu.locator('.fallback-svg')).toHaveCount(0);
			expect(pedidos).toBe(2);

			// Na cerimônia, um modelo sem resposta só segura o "Começar" pelo prazo das fotos (15 s).
			rede = 'parada';
			await page.clock.install();
			await page.goto(`/hall-da-fama/cerimonia/${ano}`);
			const comecar = page.getByRole('button', { name: 'Começar' });
			await expect.poll(() => pedidos).toBe(3);
			await expect(comecar).toBeDisabled();
			await page.clock.fastForward(15_000);
			await expect(comecar).toBeEnabled();
		});

		test('um áudio que não baixa não impede a cerimônia', async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 720 });
			await entrarComo(page, 'ana@eagles.local');
			const ano = new Date().getFullYear() - 13;
			await criarPremiacaoPelaApi(page, ano);
			const audio = await criarAudioPelaApi(page, 'Aplausos da cerimônia (E2E)');
			await page.route(`**${audio.url}`, (rota) => rota.abort());

			await page.goto(`/hall-da-fama/cerimonia/${ano}`);
			await expect(page.getByText('1 áudio personalizado não carregou.')).toBeVisible();
			await expect(page.getByRole('button', { name: 'Começar' })).toBeEnabled();

			await apagarAudioPelaApi(page, audio.id);
		});

		test('um troféu cujas imagens não baixam aparece sem elas, não com uma imagem quebrada', async ({
			page
		}) => {
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await page.setViewportSize({ width: 1280, height: 720 });
			await entrarComo(page, 'ana@eagles.local');
			const ano = new Date().getFullYear() - 15;
			const foto = await enviarImagemPelaApi(page, 'trofeu_foto');
			const arte = await enviarImagemPelaApi(page, 'trofeu_arte');
			await criarTrofeuPelaApi(page, {
				ano,
				nome: 'Troféu sem imagens (E2E)',
				eventoNome: 'Gincana',
				arte: { arquivoId: arte, formato: 'quadrado' },
				fotos: [foto]
			});
			await criarPremiacaoPelaApi(page, ano);
			for (const id of [foto, arte]) {
				await page.route(`**/api/arquivos/${id}`, (rota) => rota.abort());
			}

			await page.goto(`/hall-da-fama/cerimonia/${ano}`);
			await expect(page.getByText('2 imagens não carregaram.')).toContainText(
				'os troféus, sem a imagem'
			);
			await abrirPrimeiroTrofeuUmPorUm(page);
			await expect(page.locator('.vitrine-trofeu-ind.sem-midia')).toBeVisible();
			await expect(page.locator('.foto-trofeu-img')).toHaveCount(0);
		});

		test('a prévia de um áudio que não baixa avisa e deixa tentar de novo', async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 720 });
			await entrarComo(page, 'ana@eagles.local');
			const audio = await criarAudioPelaApi(page, 'Aplausos da prévia (E2E)');
			await page.route(`**${audio.url}`, (rota) => rota.abort());

			await page.goto('/hall-da-fama/premiacoes/audios', { waitUntil: 'networkidle' });
			// Ao lado do menu, os quatro momentos cabem até na janela mais estreita de computador.
			await page.setViewportSize({ width: 960, height: 720 });
			await verificarSemOverflow(page, 'audios-960');
			const ouvir = page.getByRole('button', { name: 'Ouvir Aplausos da prévia (E2E)' });
			await ouvir.click();
			await expect(page.getByText('Não foi possível baixar este áudio para ouvir.')).toBeVisible();
			await expect(ouvir).toBeEnabled();

			await apagarAudioPelaApi(page, audio.id);
		});
	});

	test('tema por edição: 2026 fixado em Star Wars permanece intacto ao alterar o Estúdio 3D global e convive com outro tema em outro ano', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');
		const anoStarWars = new Date().getFullYear();
		const anoOutro = anoStarWars - 5;
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');

		// 1) Fixa o tema Star Wars na edição atual pela tela de gestão da premiação.
		await page.goto(`/hall-da-fama/premiacoes/${anoStarWars}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Personalizar tema' }).click();
		await expect(estudio).toBeVisible();
		await expect(estudio.getByText(`Tema da edição ${anoStarWars}`)).toBeVisible();
		await estudio.getByRole('button', { name: /Star Wars/ }).click();
		await estudio.getByRole('button', { name: `Salvar p/ equipe (${anoStarWars})` }).click();
		await expect(page.getByText(`Tema de ${anoStarWars} salvo para a equipe`)).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(
			page.getByText(`Tema visual de ${anoStarWars}: Star Wars · Galáxia`)
		).toBeVisible();
		await expect(page.getByText('Tema próprio do ano')).toBeVisible();

		// A listagem de premiações mostra o selo do tema fixo na edição.
		await page.goto('/hall-da-fama/premiacoes', { waitUntil: 'networkidle' });
		const linkSw = page.locator(`a.edicao[href="/hall-da-fama/premiacoes/${anoStarWars}"]`);
		await expect(linkSw).toContainText('Star Wars · Galáxia');

		// 2) Fixa um tema diferente (Esmeralda Real) em outro ano já publicado.
		await page.goto(`/hall-da-fama/premiacoes/${anoOutro}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Personalizar tema' }).click();
		await expect(estudio).toBeVisible();
		await estudio.getByRole('button', { name: /Esmeralda Real/ }).click();
		await estudio.getByRole('button', { name: `Salvar p/ equipe (${anoOutro})` }).click();
		await expect(page.getByText(`Tema de ${anoOutro} salvo para a equipe`)).toBeVisible();
		await page.keyboard.press('Escape');

		// 3) Altera o Estúdio 3D global (aba Troféus) para Aurora Celestial e salva globalmente.
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Estúdio 3D' }).click();
		await expect(estudio).toBeVisible();
		await estudio.getByRole('button', { name: /Aurora Celestial/ }).click();
		await estudio.getByRole('button', { name: 'Salvar p/ equipe', exact: true }).click();
		await expect(page.getByText('Visual salvo como padrão da equipe')).toBeVisible();
		await page.keyboard.press('Escape');
		const acentoGlobal = await page
			.locator('main.conteudo')
			.evaluate((el) => getComputedStyle(el).getPropertyValue('--hall-acento').trim());
		expect(acentoGlobal).toBe('#63d2ff');

		// 4) Ao visitar Eagles Awards: anoStarWars continua em Star Wars e anoOutro continua em Esmeralda Real.
		await page.getByRole('tab', { name: 'Eagles Awards' }).click();
		await expect(page.locator('section.resultados.star-wars')).toBeVisible();
		await expect(page.getByText('Galáxia Eagles · Edição Especial')).toBeVisible();

		await page.getByLabel('Ano').selectOption(String(anoOutro));
		await expect(page.locator('section.resultados')).toBeVisible();
		await expect(page.locator('section.resultados.star-wars')).toHaveCount(0);
		const acentoOutro = await page
			.locator('section.resultados')
			.evaluate((el) => getComputedStyle(el).getPropertyValue('--hall-acento').trim());
		expect(acentoOutro).toBe('#38d39f');

		await page.getByLabel('Ano').selectOption(String(anoStarWars));
		await expect(page.locator('section.resultados.star-wars')).toBeVisible();

		// 5) Na cerimônia de anoStarWars, o tema fixo Star Wars abre mesmo com o Hall global em Aurora Celestial.
		await page.goto(`/hall-da-fama/cerimonia/${anoStarWars}`, { waitUntil: 'networkidle' });
		await expect(page.getByText('Tema fixo desta edição: Star Wars · Galáxia')).toBeVisible();
		await page.getByRole('button', { name: 'Começar' }).click();
		await expect(page.locator('.palco.star-wars')).toBeVisible();

		// 6) Membro comum visitando o ano fixado continua vendo Star Wars mesmo alterando o Estúdio 3D local.
		await entrarComo(page, 'joao@eagles.local');
		await page.goto(`/hall-da-fama?aba=premios&ano=${anoStarWars}`, { waitUntil: 'networkidle' });
		await expect(page.locator('section.resultados.star-wars')).toBeVisible();
		await page.getByRole('button', { name: 'Estúdio 3D' }).click();
		await expect(estudio).toBeVisible();
		await expect(
			estudio.getByText(`Eagles Awards ${anoStarWars} está fixado em Star Wars · Galáxia`)
		).toBeVisible();
		await estudio.getByRole('button', { name: /Aurora Celestial/ }).click();
		await expect(page.locator('section.resultados.star-wars')).toBeVisible();
		await expect(page.getByText('Galáxia Eagles · Edição Especial')).toBeVisible();
		await page.keyboard.press('Escape');

		erros.verificar();
	});

	test('troféus por ano: cada prateleira e detalhe segue seu tema próprio ou adere ao global pelo Estúdio 3D reorganizado', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1280, height: 800 });
		await entrarComo(page, 'ana@eagles.local');
		const anoAtualNum = new Date().getFullYear();
		const anoAnterior = anoAtualNum - 1;
		const estudio = page.getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards');

		// 1) Abre Estúdio 3D na estante de Troféus: navegação limpa em 1 linha + atalho de cerimônia.
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Estúdio 3D' }).click();
		await expect(estudio).toBeVisible();
		await expect(
			estudio.getByRole('button', { name: /Mostrar opções de cerimônia/ })
		).toBeVisible();

		// 2) Alterna para "Troféus por ano", escolhe o ano atual e fixa Star Wars só para ele.
		await estudio.getByRole('button', { name: 'Troféus por ano' }).click();
		await estudio
			.getByRole('group', { name: 'Ano dos troféus' })
			.getByRole('button', { name: String(anoAtualNum) })
			.click();
		await estudio.getByRole('button', { name: /Star Wars/ }).click();
		await estudio.getByRole('button', { name: `Salvar p/ equipe (${anoAtualNum})` }).click();
		await expect(
			page.getByText(`Tema dos troféus de ${anoAtualNum} salvo para a equipe`)
		).toBeVisible();
		await page.keyboard.press('Escape');

		// 3) Na estante: prateleira do ano atual está em Star Wars e ano anterior adere ao global (Aurora Celestial).
		const pratAtual = page.locator(`.prateleira[data-ano="${anoAtualNum}"]`);
		const pratAnterior = page.locator(`.prateleira[data-ano="${anoAnterior}"]`);
		await expect(pratAtual).toHaveClass(/star-wars/);
		await expect(pratAtual).toContainText('Star Wars · Galáxia');
		await expect(pratAnterior).not.toHaveClass(/star-wars/);
		const acentoAnterior = await pratAnterior.evaluate((el) =>
			getComputedStyle(el).getPropertyValue('--hall-acento').trim()
		);
		expect(acentoAnterior).toBe('#63d2ff');

		// 4) Abrindo um troféu do ano atual no Detalhe, a vitrine 3D entra em Star Wars.
		await pratAtual.locator('button.item').first().click();
		await expect(page.locator(`.detalhe[data-ano="${anoAtualNum}"].star-wars`)).toBeVisible();

		// 5) Membro comum alterando o Estúdio 3D global para Esmeralda Real muda só o ano que adere ao global;
		// o ano fixado continua em Star Wars.
		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Estúdio 3D' }).click();
		await expect(estudio).toBeVisible();
		await estudio.getByRole('button', { name: /Esmeralda Real/ }).click();
		await page.keyboard.press('Escape');

		await expect(page.locator(`.prateleira[data-ano="${anoAtualNum}"]`)).toHaveClass(/star-wars/);
		const acentoAnteriorMembro = await page
			.locator(`.prateleira[data-ano="${anoAnterior}"]`)
			.evaluate((el) => getComputedStyle(el).getPropertyValue('--hall-acento').trim());
		expect(acentoAnteriorMembro).toBe('#38d39f');

		// 6) Liderança faz o ano atual voltar a aderir ao padrão global.
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/hall-da-fama', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Estúdio 3D' }).click();
		await estudio.getByRole('button', { name: 'Troféus por ano' }).click();
		await estudio
			.getByRole('group', { name: 'Ano dos troféus' })
			.getByRole('button', { name: String(anoAtualNum) })
			.click();
		await estudio.getByRole('button', { name: 'Aderir ao global' }).click();
		await expect(
			page.getByText(`Troféus de ${anoAtualNum} voltaram a aderir ao padrão global`)
		).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.locator(`.prateleira[data-ano="${anoAtualNum}"]`)).not.toHaveClass(
			/star-wars/
		);

		erros.verificar();
	});
});

/** Cria a premiação do ano e abre a folha de um registro novo na primeira categoria. */
async function abrirFolhaDeNovoRegistro(page: Page, ano: number) {
	await page.goto('/hall-da-fama/premiacoes', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Criar premiação' }).click();
	const criar = page.getByRole('dialog', { name: 'Criar premiação' });
	await criar.getByLabel('Ano').fill(String(ano));
	await criar.getByRole('button', { name: 'Criar' }).click();
	await expect(page.getByRole('heading', { level: 1, name: `Eagles Awards ${ano}` })).toBeVisible();
	await page.getByRole('button', { name: 'Adicionar categoria' }).click();
	await page.getByLabel('Nome da categoria').nth(0).fill('Revelação');
	await page.getByRole('button', { name: 'Adicionar registro' }).click();
	return page.getByRole('dialog', { name: 'Novo registro' });
}

/**
 * Guarda, na ordem, cada texto que a cerimônia anuncia. Olhar a tela de tempos em tempos perde as
 * etapas curtas: com movimento reduzido, o suspense dura 0,8 s.
 */
async function gravarAnuncios(page: Page) {
	return page.locator('p.anuncio').evaluateHandle((el) => {
		const textos = [el.textContent!.trim()];
		new MutationObserver(() => textos.push(el.textContent!.trim())).observe(el, {
			childList: true,
			characterData: true,
			subtree: true
		});
		return textos;
	});
}

/**
 * Espera a etapa aparecer e passar o tempo em que ela segura o toque (0,6 s com movimento reduzido).
 * O tempo conta do segundo quadro: montar o 3D trava o primeiro.
 */
async function esperarToqueLivre(page: Page) {
	await page.evaluate(
		() =>
			new Promise<void>((pronto) => {
				requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(pronto, 700)));
			})
	);
}

/**
 * Dois toques com a página travada por 0,8 s entre eles. No `toque duplo` o segundo é dado junto com
 * o primeiro; com a `tela parada`, no fim da travada, antes de o navegador desenhar a etapa nova.
 */
async function tocarDuasVezesComTravada(page: Page, caso: 'toque duplo' | 'tela parada') {
	await page.evaluate(async (caso) => {
		const toque = () => new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true });
		const primeiro = toque();
		const junto = toque();
		document.body.dispatchEvent(primeiro);
		await Promise.resolve();
		const fim = performance.now() + 800;
		while (performance.now() < fim);
		document.body.dispatchEvent(caso === 'toque duplo' ? junto : toque());
	}, caso);
}

/** No preparo da cerimônia, escolhe "Um por um em 3D", começa e vai ao primeiro troféu. */
async function abrirPrimeiroTrofeuUmPorUm(page: Page) {
	await page
		.getByRole('group', { name: 'Como exibir os troféus na cerimônia' })
		.getByRole('button', { name: 'Um por um em 3D' })
		.click();
	await page.getByRole('button', { name: 'Começar' }).click();
	await avancarAte(page, /^Troféu (1 de |do ano:)/);
}

/** Cria pela API uma premiação vazia, em rascunho. */
async function criarPremiacaoPelaApi(page: Page, ano: number) {
	const premiacao = await page.request.post('/api/hall/premiacoes', {
		headers: await autorizacao(page),
		data: { ano, copiarAnterior: false }
	});
	expect(premiacao.status()).toBe(201);
}

/** Cria pela API um troféu. O que o teste não diz fica no mais simples: taça, sem texto nem foto. */
async function criarTrofeuPelaApi(
	page: Page,
	dados: {
		ano: number;
		nome: string;
		eventoNome: string;
		forma?: string;
		texto?: string;
		arte?: { arquivoId: string; formato: string };
		fotos?: string[];
	}
) {
	const trofeu = await page.request.post('/api/hall/trofeus', {
		headers: await autorizacao(page),
		data: {
			eventoId: null,
			forma: 'taca',
			emblema: 'estrela',
			metal: 'ouro',
			arte: null,
			texto: null,
			fotos: [],
			...dados
		}
	});
	expect(trofeu.status()).toBe(201);
}

/** Envia pela API um áudio para a biblioteca da equipe (só o começo de um WAV: ninguém o toca). */
async function criarAudioPelaApi(page: Page, nome: string): Promise<{ id: string; url: string }> {
	const headers = await autorizacao(page);
	const wav = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt \x10\x00\x00\x00', 'binary');
	const enviado = await page.request.post('/api/arquivos', {
		headers,
		data: { scope: 'award_audio', filename: 'teste.wav', dataBase64: wav.toString('base64') }
	});
	expect(enviado.ok()).toBe(true);
	const { arquivo } = await enviado.json();
	const criado = await page.request.post('/api/hall/audios', {
		headers,
		data: { arquivoId: arquivo.id, nome, tipo: 'aplausos', padraoDe: null }
	});
	expect(criado.status()).toBe(201);
	return (await criado.json()).audio;
}

async function apagarAudioPelaApi(page: Page, id: string) {
	const headers = await autorizacao(page);
	expect((await page.request.delete(`/api/hall/audios/${id}`, { headers })).ok()).toBe(true);
}
