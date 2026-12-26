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
});

test.describe('E2E 36 — Gestos no celular', () => {
	test.use({ hasTouch: true, isMobile: true });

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
