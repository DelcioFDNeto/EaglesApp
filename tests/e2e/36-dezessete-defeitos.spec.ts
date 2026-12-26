import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	antesDosOutros,
	autorizacao,
	avisoDoEmblema,
	cancelarPelaApi,
	criarPelaApi,
	daquiADias,
	entrarComo,
	entregarEmblemaPelaApi,
	escalarPelaApi,
	idsDe,
	monitorarErros,
	pngDeTeste,
	responder,
	SENHA_DEV,
	verificarSemOverflow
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

async function abrirMenu(page: Page): Promise<Locator> {
	await page.getByRole('link', { name: 'Menu', exact: true }).click();
	return page.getByRole('dialog', { name: 'Menu' });
}

/** Entra no aparelho de quem acabou de sair, com pedidos de quem saiu ainda no caminho. */
async function entrarDepoisDe(page: Page, identificador: string): Promise<void> {
	await page.locator('#identificador').fill(identificador);
	await page.locator('#senha').fill(SENHA_DEV);
	await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

/** O que ficou guardado neste aparelho para o Início abrir sem internet. */
const copiaDoInicio = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<string>((pronto, falhou) => {
				const abrir = indexedDB.open('eagles-cache');
				abrir.onerror = () => falhou(abrir.error);
				abrir.onsuccess = () => {
					const lida = abrir.result.transaction('inicio').objectStore('inicio').getAll();
					lida.onsuccess = () => pronto(JSON.stringify(lida.result));
					lida.onerror = () => falhou(lida.error);
				};
			})
	);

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

	test('remover um anexo pede confirmação, e a falha aparece nela', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro com mapa (E2E)',
			startsAt: daquiADias(12, 19, 0).toISOString()
		});
		const dataBase64 = (await pngDeTeste()).toString('base64');
		const enviado = await page.request.post(`/api/eventos/${id}/anexos`, {
			headers: await autorizacao(page),
			data: { titulo: 'Mapa', filename: 'Mapa.png', dataBase64 }
		});
		expect(enviado.status()).toBe(201);
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });

		const remover = page.getByRole('button', { name: 'Remover anexo Mapa' });
		const pergunta = page.getByRole('dialog', { name: 'Remover este anexo?' });
		await remover.click();
		await expect(pergunta).toContainText('Mapa');
		await pergunta.getByRole('button', { name: 'Cancelar' }).click();
		await expect(pergunta).toBeHidden();

		await page.route('**/anexos/*', (rota) =>
			rota.request().method() === 'DELETE' ? rota.abort() : rota.continue()
		);
		await remover.click();
		await pergunta.getByRole('button', { name: 'Remover anexo' }).click();
		await expect(pergunta.getByRole('alert')).toHaveText('Sem conexão. O anexo não foi removido.');
		await page.unroute('**/anexos/*');
		await pergunta.getByRole('button', { name: 'Remover anexo' }).click();
		await expect(page.getByText('Anexo removido.')).toBeVisible();
		await expect(pergunta).toBeHidden();
		await expect(remover).toHaveCount(0);
	});

	test('reativar um encontro de uma série encerrada pergunta até onde vai', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		const titulo = 'PG de toda semana (E2E)';
		const ate = daquiADias(34, 12, 0).toISOString().slice(0, 10);
		const id = await criarPelaApi(page, {
			title: titulo,
			startsAt: daquiADias(12, 19, 0).toISOString(),
			recorrencia: { frequencia: 'semanal', ate }
		});
		/** Quantos encontros da série estão de pé. */
		const dePe = async () => {
			const res = await page.request.get('/api/eventos', { headers: await autorizacao(page) });
			const { eventos } = (await res.json()) as { eventos: { title: string; status: string }[] };
			return eventos.filter((e) => e.title === titulo && e.status === 'scheduled').length;
		};
		expect(await dePe()).toBe(4);

		const cancelar = page.getByRole('group', { name: 'Cancelar este evento?' });
		const reativar = page.getByRole('group', { name: 'Reativar este evento?' });
		const cancelarTudo = async () => {
			await page.getByRole('button', { name: 'Cancelar evento' }).click();
			await cancelar.getByLabel('Cancelar este e os próximos (3)').check();
			await cancelar.getByRole('button', { name: 'Cancelar evento' }).click();
			await expect(cancelar).toHaveCount(0);
			expect(await dePe()).toBe(0);
		};
		const abrir = () => page.getByRole('button', { name: 'Reativar evento' }).first().click();

		// Na mesma visita em que cancelou, e só este: o alcance do cancelamento não vale aqui.
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		await cancelarTudo();
		await abrir();
		await expect(reativar.getByLabel('Reativar só este')).toBeChecked();
		await reativar.getByRole('button', { name: 'Deixar cancelado' }).click();
		await expect(reativar).toHaveCount(0);
		await abrir();
		await reativar.getByRole('button', { name: 'Reativar evento' }).click();
		await expect(reativar).toHaveCount(0);
		expect(await dePe()).toBe(1);

		// Ao reabrir a página, a mesma pergunta; agora com a série inteira de volta.
		await cancelarTudo();
		await page.reload({ waitUntil: 'networkidle' });
		await abrir();
		await reativar.getByLabel('Reativar este e os próximos (3)').check();
		await reativar.getByRole('button', { name: 'Reativar evento' }).click();
		await expect(reativar).toHaveCount(0);
		expect(await dePe()).toBe(4);

		// Cancelado sozinho, com a série de pé, não há o que perguntar.
		await cancelarPelaApi(page, id);
		await page.reload({ waitUntil: 'networkidle' });
		await abrir();
		await expect(page.getByRole('button', { name: 'Cancelar evento' })).toBeVisible();
		expect(await dePe()).toBe(4);
		erros.verificar();
	});

	test('o QR Code do check-in vence com a página aberta', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const checkin = async (enabled: boolean) => {
			const headers = await autorizacao(page);
			const data = { key: 'checkin_qrcode', enabled };
			expect((await page.request.put('/api/admin/flags', { headers, data })).ok()).toBe(true);
		};
		await checkin(true);
		try {
			const id = await criarPelaApi(page, {
				title: 'Encontro com QR (E2E)',
				startsAt: daquiADias(12, 19, 0).toISOString()
			});
			await page.clock.install();
			await page.goto(`/eventos/${id}?aba=chamada`, { waitUntil: 'networkidle' });
			await page.getByLabel('Validade do QR Code').selectOption('30 minutos');
			const venceu = page.getByText('Este QR Code expirou.');
			const codigo = page.getByRole('button', { name: 'Copiar código' });

			await page.getByRole('button', { name: 'Gerar QR Code' }).click();
			await expect(codigo).toBeVisible();
			await page.clock.fastForward('29:00');
			await expect(venceu).toHaveCount(0);
			await page.clock.fastForward('02:00');
			await expect(venceu).toBeVisible();
			await expect(codigo).toHaveCount(0);

			// Com o celular bloqueado o relógio da página para: ao voltar, ela confere de novo.
			await page.clock.setSystemTime(new Date());
			await page.getByRole('button', { name: 'Gerar novo QR Code' }).click();
			await expect(venceu).toHaveCount(0);
			await expect(codigo).toBeVisible();
			await page.clock.setSystemTime(new Date(Date.now() + 31 * 60_000));
			await expect(venceu).toHaveCount(0);
			await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
			await expect(venceu).toBeVisible();
		} finally {
			await checkin(false);
		}
	});

	test('sem internet, o Início abre com a última cópia, diz de quando ela é e se atualiza sozinho', async ({
		page,
		context
	}) => {
		await entrarComo(page, 'leticia@eagles.local');
		const saudacao = page.getByRole('heading', { level: 1, name: /Letícia/ });
		await expect(saudacao).toBeVisible();
		await page.getByRole('link', { name: 'Eventos', exact: true }).click();
		await page.waitForURL(/\/eventos$/);

		// No dia seguinte, sem sinal.
		await page.clock.setSystemTime(Date.now() + 26 * 3_600_000);
		await context.setOffline(true);
		await page.getByRole('link', { name: 'Início', exact: true }).click();
		await expect(saudacao).toBeVisible();
		const deQuando = page.getByText(/Estes dados são de (ontem|\d\d\/\d\d), \d+h/);
		await expect(deQuando).toBeVisible();
		await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);

		await context.setOffline(false);
		await expect(deQuando).toHaveCount(0);
		await expect(saudacao).toBeVisible();
	});

	test('com a cópia de outro dia, o menu não chama de próximo o encontro que já passou', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const titulo = 'Encontro que já passou (E2E)';
		const id = await criarPelaApi(page, {
			title: titulo,
			startsAt: await antesDosOutros(page)
		});
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		const doMenu = (await abrirMenu(page)).getByRole('link', { name: titulo });
		await expect(doMenu).toContainText('Próximo encontro');

		// O app abre dias depois do encontro, e o servidor não responde.
		await page.route('**/api/inicio', (r) => r.abort());
		await page.clock.setSystemTime(Date.now() + 400 * 86_400_000);
		await page.reload();
		await expect(page.getByText(/Estes dados são de \d\d\/\d\d/)).toBeVisible();
		const menu = await abrirMenu(page);
		await expect(menu.getByText(/, Ana/)).toBeVisible();
		await expect(doMenu).toHaveCount(0);

		await cancelarPelaApi(page, id);
	});

	test('perfil e aparelhos: a cópia diz de quando é, e nada se muda em cima dela', async ({
		page
	}) => {
		await entrarComo(page, 'leticia@eagles.local');
		const noutroAparelho = await page.request.post('/api/auth/login', {
			data: { identificador: 'leticia@eagles.local', senha: SENHA_DEV }
		});
		expect(noutroAparelho.ok()).toBe(true);
		const telas = [
			{ rota: '/perfil', api: '**/api/pessoas/me', mudar: /^(Editar perfil|Avaliar)$/ },
			{ rota: '/conta/sessoes', api: '**/api/sessoes', mudar: 'Desconectar outros aparelhos' }
		];
		for (const { rota, api, mudar } of telas) {
			await page.goto(rota, { waitUntil: 'networkidle' });
			const acao = page.getByRole('button', { name: mudar }).first();
			await expect(acao).toBeVisible();

			await page.route(api, (r) => r.abort());
			await page.reload();
			const aviso = page.getByText(/Não foi possível atualizar\. Estes dados são de hoje, \d+h/);
			await expect(aviso).toBeVisible();
			await expect(acao).toHaveCount(0);

			await page.unroute(api);
			await page.getByRole('button', { name: 'Tentar de novo' }).click();
			await expect(aviso).toHaveCount(0);
			await expect(acao).toBeVisible();
		}
	});

	test('quem sai com o app ainda carregando não aparece para quem entra depois', async ({
		page
	}) => {
		const erros = monitorarErros(page, { permitir401Console: true });
		await entrarComo(page, 'bruno@eagles.local');

		// Os dados do líder já saíram do servidor, e só chegam depois de a outra pessoa entrar.
		let entregar = () => {};
		const outraEntrou = new Promise<void>((r) => (entregar = r));
		let guardada = () => {};
		const pronta = new Promise<void>((r) => (guardada = r));
		await page.route(
			'**/api/inicio',
			async (rota) => {
				const resposta = await rota.fetch();
				guardada();
				await outraEntrou;
				await rota.fulfill({ response: resposta });
			},
			{ times: 1 }
		);
		await page.goto('/menu');
		await pronta;
		await page.getByRole('main').getByRole('button', { name: 'Sair da conta' }).click();
		await page.waitForURL(/\/entrar/);
		await entrarDepoisDe(page, 'leticia@eagles.local');
		await expect(page.getByRole('heading', { level: 1, name: /Letícia/ })).toBeVisible();

		const atrasada = page.waitForEvent('requestfinished', (r) => r.url().endsWith('/api/inicio'));
		entregar();
		await atrasada;
		// O tempo de o app ler a resposta que chegou.
		await page.waitForTimeout(400);
		const menu = await abrirMenu(page);
		await expect(menu.getByText(/Letícia/)).toBeVisible();
		await expect(menu.getByText(/Bruno/)).toHaveCount(0);
		await expect(menu.getByRole('link', { name: /Administração/ })).toHaveCount(0);
		expect(await copiaDoInicio(page)).toContain('Letícia');
		erros.verificar();
	});

	test('emblema novo de quem saiu não aparece para quem entra depois', async ({
		page,
		browser
	}) => {
		const emblema = 'De quem saiu (E2E)';
		const lider = await (await browser.newContext()).newPage();
		await entrarComo(lider, 'ana@eagles.local');
		await entregarEmblemaPelaApi(lider, emblema, ['João Vitor Cavalcanti']);
		await lider.context().close();

		let entregar = () => {};
		const outraEntrou = new Promise<void>((r) => (entregar = r));
		let guardada = () => {};
		const pronta = new Promise<void>((r) => (guardada = r));
		await page.route(
			'**/api/emblemas/conferir',
			async (rota) => {
				const resposta = await rota.fetch();
				guardada();
				await outraEntrou;
				await rota.fulfill({ response: resposta });
			},
			{ times: 1 }
		);
		await entrarComo(page, 'joao@eagles.local');
		await pronta;
		await (await abrirMenu(page)).getByRole('button', { name: 'Sair da conta' }).click();
		await page.waitForURL(/\/entrar/);
		await entrarDepoisDe(page, 'leticia@eagles.local');
		await expect(page.getByRole('heading', { level: 1, name: /Letícia/ })).toBeVisible();

		const atrasada = page.waitForEvent('requestfinished', (r) => r.url().endsWith('/conferir'));
		entregar();
		await atrasada;
		await page.waitForTimeout(400);
		await expect(avisoDoEmblema(page, emblema)).toHaveCount(0);
	});

	test('sem internet, nenhuma tela diz que não há nada: diz que não carregou, e tenta de novo', async ({
		page
	}) => {
		test.setTimeout(90_000);
		await entrarComo(page, 'dev@eagles.local');
		let semRede = false;
		await page.route('**/api/**', (rota) => (semRede ? rota.abort() : rota.continue()));

		const telas: Array<[rota: string, oQue: string, falsa: RegExp]> = [
			['/tarefas', 'as tarefas', /Nenhuma tarefa/],
			['/eventos', 'os eventos', /Nenhum (evento|encontro)/],
			['/eventos/tipos', 'os tipos de evento', /Nenhum tipo/],
			['/responsabilidades', 'as escalas', /Nenhuma responsabilidade/],
			['/comunicacao', 'os avisos', /Nenhum aviso/],
			['/grupos', 'os subgrupos', /Ainda não há/],
			['/notificacoes', 'as notificações', /Nenhuma notificação|automáticas desligadas/],
			['/assistente', 'o Asa', /está desligado/],
			['/admin?aba=auditoria', 'a administração', /Nenhum registro/]
		];
		for (const [rota, oQue, falsa] of telas) {
			semRede = true;
			await page.goto(rota);
			const conteudo = page.getByRole('main');
			const falha = conteudo.getByRole('alert');
			await expect(falha).toContainText(`Não foi possível carregar ${oQue}`);
			await expect(falha).toContainText('Sem conexão. Tente de novo quando a internet voltar.');
			await expect(conteudo.getByText(falsa)).toHaveCount(0);

			semRede = false;
			await falha.getByRole('button', { name: 'Tentar de novo' }).click();
			await expect(falha).toHaveCount(0);
			await verificarSemOverflow(page, rota);
		}
	});

	test('se só uma parte da tela falha no servidor, ela também não diz que não há nada', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const partes: Array<[rota: string, api: string, falsa: RegExp]> = [
			['/comunicacao', '**/api/comunicacao/anuncios', /Nenhum aviso/],
			['/responsabilidades', '**/api/escalas/minhas', /Nenhuma responsabilidade/]
		];
		for (const [rota, api, falsa] of partes) {
			await page.route(api, (r) => r.fulfill({ status: 500, json: { message: 'x' } }));
			await page.goto(rota);
			const conteudo = page.getByRole('main');
			await expect(conteudo.getByRole('alert')).toContainText(
				'O servidor não conseguiu responder. Tente de novo em alguns instantes.'
			);
			await expect(conteudo.getByText(falsa)).toHaveCount(0);
			await page.unroute(api);
		}
	});

	test('tela que não baixou, subgrupo que não existe e aniversários sem internet: tudo em português', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/grupos/018f0000-0000-7000-8000-00000000dead', { waitUntil: 'networkidle' });
		const conteudo = page.getByRole('main');
		await expect(conteudo).toContainText('Subgrupo não encontrado');
		await expect(conteudo).not.toContainText('Carregando');
		// O nome que não veio não entra em "Visitados recentemente".
		await expect(page).toHaveTitle('Subgrupo · Eagles');

		await page.route('**/api/calendario/aniversariantes*', (r) => r.abort());
		await page.goto('/aniversariantes');
		await expect(conteudo.getByRole('alert')).toContainText(
			'Sem conexão. Tente de novo quando a internet voltar.'
		);

		await page.route('**/src/routes/draft/+page.svelte*', (r) => r.abort());
		const menu = await abrirMenu(page);
		await menu.getByRole('link', { name: 'Draft', exact: true }).click();
		await expect(page.getByRole('alert')).toHaveText(
			'Esta tela não baixou. Confira a internet e tente de novo.'
		);
	});

	test('trocar o filtro das tarefas com internet lenta não traz de volta a lista de antes', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const criada = await page.request.post('/api/tarefas', {
			headers: await autorizacao(page),
			data: { titulo: 'Tarefa aberta (E2E 36)' }
		});
		expect(criada.ok(), await criada.text()).toBe(true);
		await page.goto('/tarefas', { waitUntil: 'networkidle' });
		const aberta = page.getByText('Tarefa aberta (E2E 36)');
		await expect(aberta).toBeVisible();

		let entregar = () => {};
		const depois = new Promise<void>((r) => (entregar = r));
		await page.route('**/api/tarefas?status=todas*', async (rota) => {
			const resposta = await rota.fetch();
			await depois;
			await rota.fulfill({ response: resposta });
		});
		await page.getByRole('button', { name: 'Todas', exact: true }).click();
		await page.getByRole('button', { name: 'Concluídas', exact: true }).click();
		await expect(aberta).toHaveCount(0);
		const atrasada = page.waitForEvent('requestfinished', (r) => r.url().includes('status=todas'));
		entregar();
		await atrasada;
		await page.waitForTimeout(400);
		await expect(aberta).toHaveCount(0);
	});

	test('escala por encontro, sem internet: a de um não aparece com o nome do outro', async ({
		page
	}) => {
		await entrarComo(page, 'bruno@eagles.local');
		const [comEscala, semEscala] = await Promise.all(
			['com', 'sem'].map((qual, i) =>
				criarPelaApi(page, {
					title: `Encontro ${qual} escala (E2E 36)`,
					startsAt: daquiADias(13 + i, 19, 0).toISOString()
				})
			)
		);
		await escalarPelaApi(page, comEscala!, 'Marina Souza Albuquerque');
		await page.goto(`/responsabilidades?eventoId=${comEscala}`, { waitUntil: 'networkidle' });
		const escala = page.getByRole('region', { name: 'Escala por encontro' });
		const marina = escala.getByRole('listitem').filter({ hasText: 'Marina Souza Albuquerque' });
		await expect(marina).toBeVisible();

		await page.route('**/api/escalas?eventoId=*', (r) => r.abort());
		await escala.getByLabel('Encontro').selectOption(semEscala!);
		const falha = escala.getByRole('alert');
		await expect(falha).toContainText('Não foi possível carregar a escala deste encontro');
		await expect(marina).toHaveCount(0);

		await page.unroute('**/api/escalas?eventoId=*');
		await falha.getByRole('button', { name: 'Tentar de novo' }).click();
		await expect(escala.getByText('Nenhuma responsabilidade definida ainda')).toBeVisible();
		for (const id of [comEscala!, semEscala!]) await cancelarPelaApi(page, id);
	});

	test('busca rápida: a lista acompanha as setas, e o mouse parado não escolhe nada', async ({
		page
	}) => {
		await page.setViewportSize({ width: 1280, height: 720 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		const opcoes = page.getByRole('dialog', { name: 'Navegação rápida' }).getByRole('option');
		const escolhida = async (i: number) => {
			await expect(opcoes.nth(i)).toHaveAttribute('aria-selected', 'true');
			await expect(opcoes.nth(i)).toBeInViewport({ ratio: 1 });
		};

		// O mouse ficou parado bem onde a lista abre.
		await page.mouse.move(640, 320);
		await page.keyboard.press('Control+k');
		await escolhida(0);
		const total = await opcoes.count();
		for (let i = 1; i < total; i++) {
			await page.keyboard.press('ArrowDown');
			await escolhida(i);
		}
		// O tempo de o navegador perceber o que passou por baixo do mouse.
		await page.waitForTimeout(300);
		await escolhida(total - 1);

		// Depois da última vem a primeira, com o nome do grupo.
		const telas = page.getByText('Telas', { exact: true });
		await expect(telas).not.toBeInViewport();
		await page.keyboard.press('ArrowDown');
		await escolhida(0);
		await expect(telas).toBeInViewport({ ratio: 1 });

		// Digitar, ou fechar e abrir, também volta ao começo da lista.
		await page.keyboard.press('ArrowUp');
		await escolhida(total - 1);
		await page.keyboard.type('a');
		await escolhida(0);
		await page.keyboard.press('ArrowUp');
		await escolhida((await opcoes.count()) - 1);
		await page.keyboard.press('Escape');
		await page.keyboard.press('Control+k');
		await escolhida(0);

		// O mouse que se mexe escolhe.
		await opcoes.nth(2).hover();
		await escolhida(2);
	});
});

test.describe('E2E 36 — Gestos no celular', () => {
	test.use({ hasTouch: true, isMobile: true });

	test('o cartão do emblema novo, tocado com o dedo, também sai sozinho', async ({
		page,
		browser
	}) => {
		const emblema = 'Tocado com o dedo (E2E)';
		const lider = await (await browser.newContext()).newPage();
		await entrarComo(lider, 'ana@eagles.local');
		await entregarEmblemaPelaApi(lider, emblema, ['Pedro Henrique Vasconcelos']);
		await lider.context().close();

		await entrarComo(page, 'pedro@eagles.local');
		const cartao = avisoDoEmblema(page, emblema);
		await cartao.locator('strong').tap();
		await expect(cartao).toHaveCount(0, { timeout: 14_000 });
	});

	test('o aviso rápido tocado com o dedo sai sozinho', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		const id = await criarPelaApi(page, {
			title: 'Encontro na agenda (E2E)',
			startsAt: daquiADias(12, 19, 0).toISOString()
		});
		await page.goto(`/eventos/${id}`, { waitUntil: 'networkidle' });
		const avisar = async () => {
			await page.getByText('Salvar na agenda').tap();
			await page.getByRole('button', { name: 'Baixar arquivo (.ics)' }).tap();
		};
		const aviso = page.getByText('Arquivo de agenda (.ics) baixado.');
		await avisar();
		await aviso.tap();
		await expect(aviso).toHaveCount(0, { timeout: 8000 });

		// Fechar um deles não prende o outro.
		await avisar();
		await avisar();
		await expect(aviso).toHaveCount(2);
		await page.getByRole('button', { name: 'Fechar aviso' }).first().tap();
		await expect(aviso).toHaveCount(0, { timeout: 8000 });
	});

	test('o Menu abre no toque, mesmo que a grade ainda esteja chegando', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		let chegar = () => {};
		const chegada = new Promise<void>((pronto) => (chegar = pronto));
		await page.route('**/MapaModulos.svelte*', async (rota) => {
			await chegada;
			await rota.continue();
		});
		await page.goto('/inicio');
		// O nome só aparece com a tela ligada. Antes disso, "Menu" é um link comum.
		await expect(page.getByRole('heading', { level: 1, name: /Ana/ })).toBeVisible();
		await page
			.getByRole('navigation', { name: 'Atalhos' })
			.getByRole('link', { name: 'Menu' })
			.tap();
		const gaveta = page.getByRole('dialog', { name: 'Menu' });
		await expect(gaveta.getByText('Carregando o menu')).toBeAttached();
		await expect(gaveta).toBeVisible();

		chegar();
		await expect(gaveta.getByRole('link', { name: 'Aniversariantes' })).toBeVisible();
		await expect(gaveta.getByText('Carregando o menu')).toHaveCount(0);
	});

	test('o Menu baixa depois da abertura: sem internet, avisa; quando ela volta, abre', async ({
		page
	}) => {
		await entrarComo(page, 'ana@eagles.local');
		const mapa = '**/MapaModulos.svelte*';
		await page.route(mapa, (rota) => rota.abort());
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		const menu = page
			.getByRole('navigation', { name: 'Atalhos' })
			.getByRole('link', { name: 'Menu' });
		await menu.tap();
		await expect(page.getByText('Não foi possível abrir o menu.')).toBeVisible();
		await expect(page).toHaveURL(/\/inicio$/);

		await page.unroute(mapa);
		await menu.tap();
		const gaveta = page.getByRole('dialog', { name: 'Menu' });
		await expect(gaveta.getByRole('link', { name: 'Aniversariantes' })).toBeVisible();
	});

	test('a gaveta fecha com um peteleco, mesmo depois de descer devagar', async ({ page }) => {
		await page.clock.install();
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		const gaveta = page.getByRole('dialog', { name: 'Menu' });
		const abrir = async () => {
			await page
				.getByRole('navigation', { name: 'Atalhos' })
				.getByRole('link', { name: 'Menu' })
				.click();
			await expect(gaveta).toBeVisible();
			// Só depois de subir a alça está no lugar.
			await gaveta
				.locator('.painel')
				.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
			const alca = (await gaveta.locator('.alca-area').boundingBox())!;
			return { x: alca.x + alca.width / 2, y: alca.y + alca.height / 2 };
		};
		/** Desce `px`, em passos de `ms` no relógio da página. */
		const descer = async (de: { x: number; y: number }, px: number, passos: number, ms: number) => {
			for (let i = 1; i <= passos; i++) {
				await page.clock.runFor(ms);
				await page.mouse.move(de.x, de.y + (px * i) / passos);
			}
			return { x: de.x, y: de.y + px };
		};

		const parado = new Date(Date.now() + 60_000);
		let dedo = await abrir();
		await page.clock.pauseAt(parado);
		await page.mouse.move(dedo.x, dedo.y);
		await page.mouse.down();
		dedo = await descer(dedo, 40, 10, 120);
		await descer(dedo, 88, 2, 16);
		await page.mouse.up();
		await expect(gaveta).toBeHidden();

		// Descer e segurar parado é desistir: ela volta para o lugar.
		dedo = await abrir();
		await page.mouse.move(dedo.x, dedo.y);
		await page.mouse.down();
		await descer(dedo, 128, 2, 16);
		await page.clock.runFor(200);
		await page.mouse.up();
		await expect(gaveta).toBeVisible();
	});
});
