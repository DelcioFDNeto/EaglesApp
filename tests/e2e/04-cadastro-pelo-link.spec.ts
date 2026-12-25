import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

test.describe('E2E 04 — Cadastro pelo link (fluxo completo no banco real)', () => {
	test('líder gera link, adulto e menor preenchem fichas públicas, e liderança aprova com geração de convite', async ({
		browser,
		page
	}) => {
		// Vários contextos (adulto, menor, 360 px, convite): mais que os 45 s padrão.
		test.setTimeout(120_000);
		const errosLider = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		// Saindo da Arena (entrada → início), o app volta ao fundo e à cor de barra dele.
		await expect(page.locator('html')).not.toHaveClass(/arena-ativa/);
		await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute(
			'content',
			'#FBF7F6'
		);

		// 1. Líder gera o link da equipe em /pessoas/cadastros
		await page.goto('/pessoas/cadastros', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /Cadastros pelo link/i })).toBeVisible();

		const criarBtn = page.getByRole('button', { name: /Criar link de cadastro/i });
		if (await criarBtn.count()) {
			await criarBtn.click();
		}
		const urlEl = page.locator('p.url');
		await expect(urlEl).toBeVisible();
		const linkTexto = (await urlEl.innerText()).trim();
		const matchToken = linkTexto.match(/\/cadastro\/([A-Za-z0-9_-]+)/);
		expect(matchToken, `URL de cadastro inválida: ${linkTexto}`).not.toBeNull();
		const caminhoPublico = `/cadastro/${matchToken![1]}`;

		// 1b. Líder cadastra uma edição do Outside em /pessoas/cadastros para aparecer no cadastro
		await page.locator('#outside-ano').selectOption('2025');
		await page.locator('#outside-nome').fill('Legado E2E');
		await page.getByRole('button', { name: /Adicionar edição/i }).click();
		await expect(page.getByText('Outside 2025 · Legado E2E')).toBeVisible();
		await verificarSemOverflow(page, 'cadastros-link-desktop');

		// 2. Contexto deslogado: adulto preenche as etapas reais (só o proxy ViaCEP é mockado para não depender de rede)
		// Tema claro no aparelho: o cenário do cadastro continua escuro (Arena).
		// O service worker do app repassaria a consulta de CEP direto ao servidor, por fora
		// do mock abaixo (e o ViaCEP de verdade pode estar fora de alcance): bloqueado aqui.
		const ctxAdulto = await browser.newContext({
			viewport: { width: 390, height: 844 },
			colorScheme: 'light',
			serviceWorkers: 'block'
		});
		const pageAdulto = await ctxAdulto.newPage();
		const errosAdulto = monitorarErros(pageAdulto);
		await pageAdulto.route('**/api/cadastro/publico/*/cep/*', (route) =>
			route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ encontrado: true, bairro: 'Nazaré', cidade: 'Belém', uf: 'PA' })
			})
		);

		await pageAdulto.goto(caminhoPublico, { waitUntil: 'networkidle' });
		await expect(pageAdulto.getByRole('heading', { name: /Sua ficha nos Eagles/i })).toBeVisible();
		await verificarSemOverflow(pageAdulto, 'cadastro-publico-inicio-mobile');
		await pageAdulto.getByRole('button', { name: /^Começar$/i }).click();

		// A etapa que sai fica inerte: o título alcançável é o da que chegou, e já com o foco.
		const continuar = async (proxima: string) => {
			await pageAdulto.getByRole('button', { name: 'Continuar', exact: true }).click();
			await expect(
				pageAdulto.getByRole('heading', { level: 1, name: proxima, exact: true })
			).toBeFocused();
		};

		const fundo = await pageAdulto
			.locator('.arena')
			.evaluate((e) => getComputedStyle(e).backgroundColor);
		expect(fundo).toBe('rgb(20, 8, 11)');
		const campo = await pageAdulto
			.locator('#nome')
			.evaluate((e) => getComputedStyle(e).backgroundColor);
		expect(campo).not.toBe('rgb(255, 255, 255)');

		// Você: nome e nascimento
		await pageAdulto.locator('#nome').fill('Mariana Costa E2E');
		await pageAdulto.locator('#nascimento').fill('2002-05-10');
		await expect(pageAdulto.locator('#nascimento')).toHaveValue('10/05/2002');
		await expect(pageAdulto.locator('#nascimento-nota')).toContainText(/\d+ anos/);
		await continuar('Mariana, qual é o seu celular?');

		// Você: contato
		await pageAdulto.locator('#telefone').fill('91988887766');
		await pageAdulto.locator('#email').fill('mariana.e2e@eagles.local');
		await continuar('Onde você mora?');

		// Você: região (CEP)
		await pageAdulto.locator('#cep').fill('66035140');
		await expect(pageAdulto.locator('#cep-nota')).toHaveText('Nazaré, Belém/PA');
		await continuar('Como você chegou?');

		// Na equipe: chegada (opcional; escolhe edição do Outside cadastrada pela liderança)
		await pageAdulto.getByRole('radio', { name: /Um amigo/ }).click();
		await pageAdulto.locator('#convidadoPor').fill('Ana Beatriz');
		await pageAdulto.getByRole('radio', { name: /Por uma edição do Outside/i }).click();
		await pageAdulto.getByRole('radio', { name: /Outside 2025 · Legado E2E/i }).click();
		await continuar('Quando você pode participar?');

		// Na equipe: agenda (várias: botões com aria-pressed; uma: rádio com setas)
		const qua = pageAdulto.getByRole('button', { name: 'Qua', exact: true });
		await qua.click();
		await expect(qua).toHaveAttribute('aria-pressed', 'true');
		const sim = pageAdulto.getByRole('radio', { name: /Sim/ }).first();
		await sim.click();
		await expect(sim).toHaveAttribute('aria-checked', 'true');
		await sim.press('ArrowRight');
		await expect(pageAdulto.getByRole('radio', { name: /Não/ }).first()).toHaveAttribute(
			'aria-checked',
			'true'
		);
		await continuar('Como você gosta de servir?');

		// Na equipe: talentos
		const musica = pageAdulto.getByRole('button', { name: /Música e louvor/ });
		await musica.click();
		await expect(musica).toHaveAttribute('aria-pressed', 'true');
		await continuar('Sua foto');

		// Sua carta: a foto (obrigatória para maior, antes do Draft)
		// Um toque logo na chegada da etapa seria o segundo de quem tocou duas vezes: a ficha ignora.
		await pageAdulto.waitForTimeout(320);
		await pageAdulto.getByRole('button', { name: /^Continuar$/i }).click();
		await expect(pageAdulto.getByText('Envie uma foto sua para continuar.')).toBeVisible();
		const jpeg = await sharp({
			create: { width: 600, height: 800, channels: 3, background: { r: 190, g: 120, b: 90 } }
		})
			.jpeg()
			.toBuffer();
		await pageAdulto
			.getByLabel('Escolher da galeria')
			.setInputFiles({ name: 'eu.jpg', mimeType: 'image/jpeg', buffer: jpeg });
		await expect(pageAdulto.getByRole('img', { name: 'Prévia da sua foto' })).toBeVisible();
		await expect(pageAdulto.getByText('Envie uma foto sua para continuar.')).toHaveCount(0);
		// Arquivo que o navegador não abre como imagem: avisa e mantém a foto que já estava.
		await pageAdulto
			.getByLabel('Trocar foto')
			.setInputFiles({ name: 'nao.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('texto') });
		await expect(
			pageAdulto.getByText('Não conseguimos abrir essa foto. Tente outra, em JPG ou PNG.')
		).toBeVisible();
		await expect(pageAdulto.getByRole('img', { name: 'Prévia da sua foto' })).toBeVisible();
		await continuar('Suas medidas');
		// Ao continuar, a foto chega à carta que acompanha a ficha no topo.
		await expect(pageAdulto.locator('.topo img.foto-perfil')).toBeVisible();

		// Sua carta: Draft
		await pageAdulto.locator('#altura').fill('168');
		await expect(pageAdulto.locator('#altura')).toHaveValue('1,68');
		await pageAdulto.locator('#peso').fill('60');
		await continuar('Como você se avalia?');
		await pageAdulto.locator('#fortes').fill('Comunicação e estratégia');
		await continuar('Confira e envie');

		// Conferir e autorizar (dados cadastrais e foto, cada um com o que cobre)
		await expect(pageAdulto.getByText('Mariana Costa E2E').first()).toBeVisible();
		await expect(pageAdulto.getByText(/Outside 2025 · Legado E2E/i).first()).toBeVisible();
		await expect(pageAdulto.getByRole('img', { name: 'Sua foto' })).toBeVisible();
		const autorizacao = pageAdulto.getByRole('list', { name: 'O que você autoriza' });
		await expect(autorizacao.getByRole('listitem')).toHaveCount(2);
		await expect(autorizacao).toContainText('Dados cadastrais');
		await expect(autorizacao).toContainText('nas listas e no Hall, só dentro do app');
		await expect(
			pageAdulto.getByText('Você pode retirar a autorização quando quiser, em Perfil.')
		).toBeVisible();
		await pageAdulto
			.getByRole('checkbox', {
				name: 'Estou ciente e autorizo o uso dos meus dados cadastrais e da minha foto pela equipe, como explicado acima.'
			})
			.check();
		await pageAdulto.getByRole('button', { name: /Enviar minha ficha/i }).click();
		await expect(pageAdulto.getByRole('heading', { name: /Ficha enviada!/i })).toBeVisible();
		// O cartão é revelado (vira e mostra a frente com o nome).
		await expect(pageAdulto.locator('.carta-frente').getByText('Mariana Costa E2E')).toBeVisible();
		await verificarSemOverflow(pageAdulto, 'cadastro-publico-sucesso-mobile');
		errosAdulto.verificar();
		await ctxAdulto.close();

		// 360 px com nome longo: cartão, trilha e opções quebram linha sem rolagem lateral.
		const ctx360 = await browser.newContext({ viewport: { width: 360, height: 740 } });
		const p360 = await ctx360.newPage();
		await p360.goto(caminhoPublico, { waitUntil: 'networkidle' });
		await p360.getByRole('button', { name: /^Começar$/i }).click();
		await p360.locator('#nome').fill('Maria Aparecida dos Santos Albuquerque Figueiredo');
		await p360.locator('#nascimento').fill('1999-01-20');
		await verificarSemOverflow(p360, 'cadastro-360-nome-longo');
		await ctx360.close();

		// 3. Contexto deslogado: menor de 17 anos (ADR 0003 — só nome, nascimento e responsável)
		// Movimento reduzido: o cartão final aparece de frente na hora, sem nada preso invisível.
		const ctxMenor = await browser.newContext({
			viewport: { width: 1280, height: 800 },
			reducedMotion: 'reduce'
		});
		const pageMenor = await ctxMenor.newPage();
		const errosMenor = monitorarErros(pageMenor);
		await pageMenor.goto(caminhoPublico, { waitUntil: 'networkidle' });
		await pageMenor.getByRole('button', { name: /^Começar$/i }).click();

		const anoMenor = new Date().getFullYear() - 17;
		// Sem "E2E": o Asa esconde cada palavra do nome de um menor, e os encontros dos testes têm essa.
		await pageMenor.locator('#nome').fill('Gabriel Silva Menor');
		await pageMenor.locator('#nascimento').fill(`${anoMenor}-02-14`);
		await expect(pageMenor.getByText(/Menor de 18 anos/i)).toBeVisible();
		await pageMenor.getByRole('button', { name: /^Continuar$/i }).click();

		// Etapa de contato do responsável (pula CEP, agenda, talentos e Draft)
		await pageMenor.locator('#responsavelNome').fill('Roberto Silva');
		await pageMenor.locator('#responsavelTelefone').fill('91999990011');
		await pageMenor.getByRole('button', { name: /^Continuar$/i }).click();

		await expect(pageMenor.getByText(/Roberto Silva/i).first()).toBeVisible();
		// Dois toques seguidos em "Continuar" não enviam a ficha sem a pessoa conferir: o teste respira.
		await pageMenor.waitForTimeout(320);
		await pageMenor.getByRole('button', { name: /Enviar minha ficha/i }).click();
		await expect(pageMenor.getByRole('heading', { name: /Ficha enviada!/i })).toBeVisible();
		await expect(pageMenor.locator('.carta-frente').getByText('Gabriel Silva Menor')).toBeVisible();
		// A carta (o que gira) já está de frente e opaca, e nada acima dela ficou preso
		// invisível no meio de uma animação (opacidade efetiva = produto até a raiz).
		const carta = await pageMenor.locator('.carta').evaluate((e) => {
			let opacidade = 1;
			for (let n: Element | null = e; n; n = n.parentElement) {
				opacidade *= Number(getComputedStyle(n).opacity);
			}
			return { opacidade, giro: getComputedStyle(e).transform };
		});
		expect(carta).toEqual({ opacidade: 1, giro: 'none' });
		await expect(pageMenor.getByText('Ela fala com seu responsável')).toBeVisible();
		errosMenor.verificar();
		await ctxMenor.close();

		// 4. Líder revisa a fila, aprova a adulta e gera o convite de acesso
		await page.goto('/pessoas/cadastros', { waitUntil: 'networkidle' });
		await expect(page.getByText('Mariana Costa E2E')).toBeVisible();
		await expect(page.getByText('Gabriel Silva Menor')).toBeVisible();

		await page.getByText('Mariana Costa E2E').click();
		await page.waitForURL(/\/pessoas\/cadastros\/[0-9a-f-]+/i, { timeout: 15_000 });
		await expect(page.getByRole('heading', { name: 'Mariana Costa E2E' })).toBeVisible();
		await expect(page.getByText(/Outside 2025 · Legado E2E/i)).toBeVisible();
		await expect(
			page.getByRole('img', { name: 'Foto enviada por Mariana Costa E2E' })
		).toBeVisible();
		await verificarSemOverflow(page, 'cadastro-detalhe-revisao');

		await page.getByRole('radio', { name: /Membro Eagles/i }).click();
		await page.getByRole('button', { name: /Aprovar e cadastrar/i }).click();
		const gerarConviteBtn = page.getByRole('button', { name: /Gerar convite de acesso/i });
		await expect(gerarConviteBtn).toBeVisible();
		const hrefFicha = await page.getByRole('link', { name: /Abrir a ficha/i }).getAttribute('href');
		expect(hrefFicha).toMatch(/^\/pessoas\/[0-9a-f-]+$/i);
		await gerarConviteBtn.click();
		await expect(page.getByRole('link', { name: /Mandar convite no WhatsApp/i })).toBeVisible();

		// 5. A pessoa abre o convite (no cenário da Arena), cria a senha e entra no app
		const href = await page
			.getByRole('link', { name: /Mandar convite no WhatsApp/i })
			.getAttribute('href');
		const caminhoConvite = decodeURIComponent(href!).match(/\/convite\/[A-Za-z0-9_-]+/)![0];
		const ctxConvite = await browser.newContext({ viewport: { width: 390, height: 844 } });
		const pc = await ctxConvite.newPage();
		const errosConvite = monitorarErros(pc);
		await pc.goto(caminhoConvite, { waitUntil: 'networkidle' });
		await expect(pc.getByRole('heading', { name: /Oi, Mariana!/ })).toBeVisible();
		await expect(pc.locator('.arena')).toHaveCount(1);
		await expect(pc.locator('meta[name="theme-color"]').first()).toHaveAttribute(
			'content',
			'#14080b'
		);
		await verificarSemOverflow(pc, 'convite-mobile');
		await pc.locator('#senha').fill('Uma frase longa de teste 2026');
		await pc.locator('#confirmacao').fill('Uma frase longa de teste 2026');
		await pc.getByRole('button', { name: /Criar meu acesso/i }).click();
		await pc.waitForURL(/\/inicio/);
		// A troca de tela termina depois de a URL mudar: a asserção espera a Arena sair.
		await expect(pc.locator('html')).not.toHaveClass(/arena-ativa/);
		await expect(pc.locator('meta[name="theme-color"]').first()).toHaveAttribute(
			'content',
			'#FBF7F6'
		);

		// 6. A liderança arquiva a edição do Outside, que já tem gente ligada a ela
		await page.goto('/pessoas/cadastros', { waitUntil: 'networkidle' });
		await page
			.getByRole('listitem')
			.filter({ hasText: 'Outside 2025 · Legado E2E' })
			.getByRole('button', { name: 'Arquivar' })
			.click();
		await expect(page.getByText(/Edição arquivada/)).toBeVisible();

		// 7. Em Meu Perfil, a pessoa vê a entrada do Outside e consegue atualizar para outro ano
		await pc.goto('/perfil', { waitUntil: 'networkidle' });
		await expect(pc.getByText(/Outside 2025 · Legado E2E/i)).toBeVisible();
		// A foto retrato (600×800) no Cartão Eagles precisa ficar redonda (1:1), sem esticar nem vazar do anel.
		const fotoCartao = pc.locator('article.cartao img.foto-perfil');
		await expect(fotoCartao).toBeVisible();
		const caixaFoto = await fotoCartao.boundingBox();
		const caixaAnel = await pc.locator('article.cartao .anel').boundingBox();
		expect(caixaFoto).not.toBeNull();
		expect(caixaAnel).not.toBeNull();
		expect(Math.abs(caixaFoto!.width - caixaFoto!.height)).toBeLessThanOrEqual(1);
		expect(caixaFoto!.height).toBeLessThanOrEqual(caixaAnel!.height);
		await pc.getByRole('button', { name: /Editar perfil/i }).click();
		// Mesmo arquivada, a edição dela aparece escolhida no campo (ele não abre em branco).
		await expect(pc.locator('#perfil-entrada-outside option:checked')).toHaveText(
			'Outside 2025 · Legado E2E'
		);
		await pc.locator('#perfil-entrada-modo').selectOption('ano');
		await pc.locator('#perfil-entrada-ano').selectOption('2022');
		await pc.getByRole('button', { name: /Salvar alterações/i }).click();
		await expect(pc.getByText(/Desde 2022/i)).toBeVisible();

		errosConvite.verificar();
		await ctxConvite.close();

		// 8. Líder confere a entrada atualizada na ficha da pessoa e na lista de Pessoas
		await page.goto(hrefFicha!, { waitUntil: 'networkidle' });
		await expect(page.getByText(/Desde 2022/i).first()).toBeVisible();
		await page.goto('/pessoas', { waitUntil: 'networkidle' });
		await expect(page.getByText(/Desde 2022/i).first()).toBeVisible();

		errosLider.verificar();
	});
});
