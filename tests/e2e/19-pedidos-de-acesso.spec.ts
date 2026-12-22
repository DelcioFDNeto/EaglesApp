import { expect, test } from '@playwright/test';
import { autorizacao, entrarComo, monitorarErros, verificarSemOverflow } from './helpers';

test.describe('E2E 19 — Pedidos de acesso', () => {
	test('quem pede acesso vê o que falta, corrige, envia e recebe a confirmação', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 740 });
		await page.goto('/entrar', { waitUntil: 'networkidle' });
		await page.getByRole('link', { name: 'Solicitar acesso' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Solicitar acesso' })).toBeVisible();
		await verificarSemOverflow(page, 'solicitar-acesso-360');

		// Tudo o que falta aparece de uma vez, e o foco vai para o primeiro campo.
		await page.getByLabel('E-mail').fill('fulano');
		await page.getByLabel('WhatsApp (opcional)').fill('98888-0077');
		await page.getByRole('button', { name: 'Enviar pedido' }).click();
		await expect(page.getByText('Informe seu nome.')).toBeVisible();
		await expect(page.getByText('Informe um e-mail válido.')).toBeVisible();
		await expect(page.getByText('Escreva o número com DDD, ou deixe em branco.')).toBeVisible();
		await expect(page.getByText('Confirme que você tem 18 anos ou mais.')).toBeVisible();
		await expect(page.getByLabel('Nome completo')).toBeFocused();
		await verificarSemOverflow(page, 'solicitar-acesso-360-com-erros');

		await page.getByLabel('Nome completo').fill('Fulano de Tal');
		await page.getByLabel('E-mail').fill('fulano.e2e@exemplo.com');
		await page.getByLabel('WhatsApp (opcional)').fill('(91) 98888-0077');
		await page.getByRole('checkbox', { name: 'Tenho 18 anos ou mais' }).check();
		await expect(page.getByText('Confirme que você tem 18 anos ou mais.')).toHaveCount(0);

		// Sem internet, o que foi digitado continua no formulário.
		await page.route('**/api/auth/solicitar-cadastro', (rota) => rota.abort());
		await page.getByRole('button', { name: 'Enviar pedido' }).click();
		await expect(page.getByRole('alert')).toContainText('Não foi possível conectar ao servidor');
		await page.unroute('**/api/auth/solicitar-cadastro');
		erros.consoleErrors.length = 0; // O navegador registra a queda de rede que o teste provocou.

		await page.getByRole('button', { name: 'Enviar pedido' }).click();
		const titulo = page.getByRole('heading', { level: 1, name: 'Pedido enviado' });
		await expect(titulo).toBeFocused();
		await expect(page.getByText('(91) 98888-0077')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Enviar pedido' })).toHaveCount(0);
		await verificarSemOverflow(page, 'pedido-enviado-360');
		erros.verificar();
	});

	test('a liderança vê os pedidos no Início e em Pessoas, responde e tira da lista', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		// Rafael está no cadastro da semente com este telefone e ainda não tem acesso.
		for (const pedido of [
			{ nome: 'Ciclano Souza', email: 'ciclano.e2e@exemplo.com' },
			{ nome: 'Rafa Monteiro', email: 'rafa.e2e@exemplo.com', telefone: '91988880001' }
		]) {
			const res = await page.request.post('/api/auth/solicitar-cadastro', {
				data: { ...pedido, maior: true }
			});
			expect(res.ok()).toBe(true);
		}

		await entrarComo(page, 'ana@eagles.local');
		await page.setViewportSize({ width: 390, height: 844 });
		const pendencia = page.getByRole('link', { name: /Cadastros para revisar/ });
		await expect(pendencia).toContainText(/\d+ pedidos? de acesso/);
		await verificarSemOverflow(page, 'inicio-pendencias-390');
		await pendencia.click();
		await page.waitForURL(/\/pessoas\/cadastros$/);

		const secao = page.getByRole('region', { name: 'Pedidos de acesso' });
		const ciclano = secao.getByRole('listitem').filter({ hasText: 'Ciclano Souza' });
		const rafa = secao.getByRole('listitem').filter({ hasText: 'Rafa Monteiro' });
		await expect(ciclano).toContainText('ciclano.e2e@exemplo.com');
		await expect(ciclano).toContainText('hoje');

		// No celular, o que espera resposta vem antes do link e das edições do Outside.
		const [topoPedidos, topoLink] = await Promise.all(
			['Pedidos de acesso', 'Link da equipe'].map(
				async (name) => (await page.getByRole('heading', { name }).boundingBox())!.y
			)
		);
		expect(topoPedidos!).toBeLessThan(topoLink!);

		// Sem link ativo não há ficha para mandar; com ele, a resposta sai pronta.
		const criar = page.getByRole('button', { name: 'Criar link de cadastro' });
		if (await criar.count()) {
			await expect(ciclano.getByRole('link', { name: /Mandar ficha/ })).toHaveCount(0);
			await criar.click();
		}
		await expect(page.locator('p.url')).toBeVisible();
		const urlDaFicha = (await page.locator('p.url').innerText()).trim();
		const porEmail = ciclano.getByRole('link', { name: 'Mandar ficha por e-mail' });
		const email = decodeURIComponent((await porEmail.getAttribute('href'))!);
		expect(email).toMatch(/^mailto:ciclano\.e2e@exemplo\.com\?/);
		expect(email).toContain(urlDaFicha);
		const noWhatsApp = rafa.getByRole('link', { name: 'Mandar ficha no WhatsApp' });
		expect(await noWhatsApp.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5591988880001\?/);
		await verificarSemOverflow(page, 'pedidos-390');

		// Quem já está no cadastro: abre a pessoa na lista, com o convite a um toque.
		await expect(rafa).toContainText('Rafael Monteiro');
		await expect(rafa).toContainText('mesmo telefone');
		await rafa.getByRole('link', { name: /Abrir cadastro/ }).click();
		await page.waitForURL(/\/pessoas\?pessoa=/);
		await expect(
			page.getByRole('button', { name: /^(Convidar|Reenviar convite para) Rafael Monteiro$/ })
		).toBeVisible();
		await expect(page.getByRole('link', { name: 'Ana Beatriz Nogueira' })).toHaveCount(0);
		await verificarSemOverflow(page, 'pessoas-pedida-390');

		// Tirar da lista apaga o pedido; o foco continua na lista e os contadores acompanham.
		await page.goBack();
		await ciclano.getByRole('button', { name: /Tirar da lista/ }).click();
		const dialogo = page.getByRole('dialog', { name: 'Tirar Ciclano Souza da lista?' });
		await dialogo.getByRole('button', { name: 'Tirar da lista' }).click();
		await expect(ciclano).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Pedidos de acesso' })).toBeFocused();
		await expect(rafa).toBeVisible();

		await page.reload({ waitUntil: 'networkidle' });
		await expect(rafa).toBeVisible();
		await expect(ciclano).toHaveCount(0);

		// Sem mais nenhum, a seção continua ali, com o foco, e o Início deixa de contar.
		const tirar = secao.getByRole('button', { name: /^Tirar da lista/ });
		for (let restam = await tirar.count(); restam > 0; restam--) {
			await tirar.first().click();
			await page.getByRole('dialog').getByRole('button', { name: 'Tirar da lista' }).click();
			await expect(tirar).toHaveCount(restam - 1);
		}
		await expect(secao).toContainText('Nenhum pedido esperando.');
		await expect(page.getByRole('heading', { name: 'Pedidos de acesso' })).toBeFocused();
		await page.goto('/inicio', { waitUntil: 'networkidle' });
		await expect(page.getByText(/pedidos? de acesso/)).toHaveCount(0);
		erros.verificar();
	});

	test('quem é conselheiro de um subgrupo só também vê os pedidos no Início', async ({ page }) => {
		const erros = monitorarErros(page);
		const pedido = await page.request.post('/api/auth/solicitar-cadastro', {
			data: { nome: 'Beltrana Lima', email: 'beltrana.e2e@exemplo.com', maior: true }
		});
		expect(pedido.ok()).toBe(true);

		// A liderança dá a João, que é membro, o papel de conselheiro do subgrupo dele.
		await entrarComo(page, 'joao@eagles.local');
		const joao = await (
			await page.request.get('/api/inicio', { headers: await autorizacao(page) })
		).json();
		await expect(page.getByText('Cadastros para revisar')).toHaveCount(0);
		await entrarComo(page, 'ana@eagles.local');
		const headers = await autorizacao(page);
		const { papeis } = await (await page.request.get('/api/admin/papeis', { headers })).json();
		const dada = await page.request.post('/api/admin/atribuicoes', {
			headers,
			data: {
				personId: joao.pessoaId,
				roleId: papeis.find((p: { key: string }) => p.key === 'conselheiro').id,
				scopeType: 'group',
				scopeId: joao.dashboard.meuSubgrupo.id
			}
		});
		expect(dada.status()).toBe(201);
		const { atribuicao } = await dada.json();

		try {
			await page.setViewportSize({ width: 390, height: 844 });
			await entrarComo(page, 'joao@eagles.local');
			const pendencia = page.getByRole('link', { name: /Cadastros para revisar/ });
			await expect(pendencia).toContainText(/\d+ pedidos? de acesso/);
			await verificarSemOverflow(page, 'inicio-conselheiro-de-subgrupo-390');
			await pendencia.click();
			await expect(page.getByRole('region', { name: 'Pedidos de acesso' })).toContainText(
				'Beltrana Lima'
			);
		} finally {
			// João volta a ser só membro para os outros testes.
			await page.request.delete(`/api/admin/atribuicoes/${atribuicao.id}`, { headers });
		}
		// "Onde as pessoas moram" é só de quem vê a equipe toda: o servidor recusa, e a seção some.
		expect(erros.consoleErrors.filter((e) => !/status of 403/.test(e))).toEqual([]);
		expect([...erros.pageErrors, ...erros.serverErrors]).toEqual([]);
	});
});
