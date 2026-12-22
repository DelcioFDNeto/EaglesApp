import { expect, test } from '@playwright/test';
import {
	abreOuAvisa,
	autorizacao,
	criarEvento,
	daquiADias,
	entrarComo,
	enviarImagemPelaApi,
	garantirFlagLigada,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

test.describe('E2E 09 — Financeiro com painel', () => {
	test('lançamentos: lançar pelo botão e ver no mês', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1, name: 'Lançamentos' })).toBeVisible();
		await page.getByRole('button', { name: 'Novo lançamento' }).click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await folha.getByRole('radio', { name: 'Entrada' }).click();
		await folha.getByLabel('Valor').fill('25,00');
		await folha.getByRole('radio', { name: 'Ofertas e doações' }).click();
		await folha.getByRole('radio', { name: 'Dinheiro' }).click();
		await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
		const linha = page.locator('.item-lancamento', { hasText: 'Ofertas e doações' }).first();
		await expect(linha).toContainText('Espécie');
		await expect(linha).toContainText('R$ 25,00');
		await verificarSemOverflow(page, 'lancamentos-360');
		erros.verificar();
	});

	test('aprovações em tela própria', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Aprovação de despesas/i);
		await page.goto('/financeiro/aprovacoes', { waitUntil: 'networkidle' });
		await expect(page.getByText(/Aguardando sua decisão/i)).toBeVisible();
		erros.verificar();
	});

	test('ajustes: saldo inicial e contribuição mensal', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro/ajustes', { waitUntil: 'networkidle' });
		const conta = page.locator('.linha-saldo-inicial', { hasText: 'Conta' }).first();
		const lancar = conta.getByRole('button', { name: 'Lançar saldo inicial' });
		if (await lancar.count()) {
			await conta.getByLabel('Valor').fill('100,00');
			await lancar.click();
		}
		await expect(conta).toContainText('R$ 100,00');
		await page.locator('#ajuste-categoria').selectOption({ label: 'Contribuições' });
		await page.getByRole('button', { name: /^(Ligar|Salvar) contribuição mensal$/ }).click();
		await expect(page.getByText(/Contribuição mensal (ligada|salva)/)).toBeVisible();
		// Mudar o mínimo não reescreve os meses que já passaram (revisão final, I1).
		await expect(page.getByText('Um mínimo novo vale a partir deste mês')).toBeVisible();
		await page.locator('#regra-papel').selectOption({ label: 'Conselheiro' });
		await page.getByLabel('Mínimo').fill('30,00');
		await page.getByRole('button', { name: 'Salvar mínimo' }).click();
		await expect(page.locator('.regra', { hasText: 'Conselheiro' }).first()).toContainText(
			'R$ 30,00'
		);
		await verificarSemOverflow(page, 'ajustes');
		erros.verificar();
	});

	test('contribuições: tocar na pessoa e registrar o mês', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		// Mês de Brasília, como o app; o relógio da máquina de teste pode estar em UTC.
		const mes = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7);
		// A API lê o Bearer (como no E2E 06), não só o cookie.
		const token = await page.evaluate(() => localStorage.getItem('eagles_token'));
		const headers = { Authorization: `Bearer ${token}` };
		const cats = await (await page.request.get('/api/financeiro/categorias', { headers })).json();
		const mensal = cats.categorias.find((c: { slug: string }) => c.slug === 'contribuicoes');
		const config = await page.request.put('/api/financeiro/contribuicoes/config', {
			headers,
			data: { categoriaId: mensal.id, inicio: mes }
		});
		expect(config.ok()).toBe(true);
		await page.goto('/financeiro/contribuicoes', { waitUntil: 'networkidle' });
		const marina = page.locator('.linha-contribuinte', { hasText: 'Marina' });
		await marina.click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await expect(folha.locator('#folha-pessoa')).toHaveValue(/.+/);
		await folha.getByLabel('Valor').fill('30,00');
		await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
		await expect(marina).toContainText('Pago');
		await verificarSemOverflow(page, 'contribuicoes-360');
		erros.verificar();
	});

	test('eventos: venda em Pix e dinheiro e o resultado', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		// Título único: uma nova tentativa (retries: 1) não acha o evento da anterior.
		const titulo = `Bazar E2E ${Date.now() % 100_000}`;
		await criarEvento(page, titulo, daquiADias(1, 15, 0));
		await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Novo lançamento' }).click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await folha.getByRole('radio', { name: 'Vendas' }).click();
		// selectOption não aceita regex: pega o value da opção pelo texto.
		const opcao = folha.locator('#folha-evento option', { hasText: titulo });
		await folha.locator('#folha-evento').selectOption((await opcao.getAttribute('value'))!);
		await folha.getByLabel('Pix').fill('120,00');
		await folha.getByLabel('Dinheiro').fill('80,00');
		await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
		await page.goto('/financeiro/eventos', { waitUntil: 'networkidle' });
		// Na tela larga, a saudação da barra lateral também leva ao próximo evento (este).
		await page
			.getByRole('main')
			.getByRole('link', { name: new RegExp(titulo) })
			.click();
		await expect(page.locator('.card-kpi', { hasText: 'Entrou' })).toContainText('R$ 200,00');
		await page.getByRole('button', { name: 'Lançar gasto' }).click();
		const gasto = page.getByRole('dialog', { name: 'Novo lançamento' });
		await gasto.getByLabel('Valor').fill('50,00');
		await gasto.getByRole('radio', { name: 'Materiais' }).click();
		await gasto.getByRole('button', { name: 'Salvar', exact: true }).click();
		await expect(page.locator('.card-kpi', { hasText: 'Resultado' })).toContainText('R$ 150,00');
		erros.verificar();
	});

	test('painel: saldo, cartões e caminho para os detalhes', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1, name: 'Financeiro' })).toBeVisible();
		const saldo = page.locator('.card-kpi', { hasText: 'Saldo' });
		await expect(saldo).toContainText('Espécie');
		// Saldo positivo na cor do texto, como o "Resultado" das outras telas: vermelho é
		// só para o negativo.
		await expect(saldo.locator('.valor')).not.toContainText('-');
		const corDoTexto = await page
			.getByRole('link', { name: /Lançamentos de/ })
			.locator('.valor')
			.evaluate((el) => getComputedStyle(el).color);
		await expect(saldo.locator('.valor')).toHaveCSS('color', corDoTexto);
		await expect(page.getByRole('link', { name: 'Ajustes' })).toBeVisible();
		await page.getByRole('link', { name: /Lançamentos de/ }).click();
		await expect(page).toHaveURL(/\/financeiro\/lancamentos/);
		await verificarSemOverflow(page, 'painel-360');
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto('/financeiro', { waitUntil: 'networkidle' });
		await verificarSemOverflow(page, 'painel-1440');
		erros.verificar();
	});

	test('entre contas: o dinheiro da venda vai para a conta', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Novo lançamento' }).click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await folha.getByRole('radio', { name: 'Entre contas' }).click();
		await folha.locator('#folha-de').selectOption({ label: 'Espécie' });
		await folha.locator('#folha-para').selectOption({ label: 'Conta' });
		await folha.getByLabel('Valor').fill('80,00');
		await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
		await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
		const linha = page.locator('.item-lancamento', { hasText: 'Espécie → Conta' }).first();
		await expect(linha).toContainText('R$ 80,00');
		await expect(linha.locator('.meta')).toHaveText('Entre contas');
		erros.verificar();
	});

	test('membro: sem saldo da equipe e sem ajustes', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/financeiro', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1, name: 'Financeiro' })).toBeVisible();
		await expect(page.locator('.card-kpi', { hasText: 'Saldo' })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Ajustes' })).toHaveCount(0);
		// A prestação de contas é da equipe: quem vê só o que é seu não a compartilha.
		await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
		await expect(page.getByRole('button', { name: /^Filtros/ })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Resumo para o WhatsApp' })).toHaveCount(0);
		erros.verificar();
	});
	test('folha: o valor digitado não é trocado pelo mínimo de quem pagou', async ({ page }) => {
		// Depende do E2E "ajustes": contribuição mensal ligada e mínimo de R$ 30,00 para
		// Conselheiro (Marina é conselheira).
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Novo lançamento' }).click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await folha.getByRole('radio', { name: 'Entrada' }).click();
		await folha.getByLabel('Valor').fill('50,00');
		await folha.getByRole('radio', { name: 'Contribuições' }).click();
		const marina = folha.locator('#folha-pessoa option', { hasText: 'Marina' }).first();
		await folha.locator('#folha-pessoa').selectOption((await marina.getAttribute('value'))!);
		await expect(folha.getByLabel('Valor')).toHaveValue('50,00');
		erros.verificar();
	});
	test('aprovações: com duas contas de banco, o reembolso aprovado pede a conta', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		const marca = Date.now() % 100_000;
		const bearer = async () => ({
			Authorization: `Bearer ${await page.evaluate(() => localStorage.getItem('eagles_token'))}`
		});
		await entrarComo(page, 'ana@eagles.local');
		const daAna = await bearer();
		const cats = (
			await (await page.request.get('/api/financeiro/categorias', { headers: daAna })).json()
		).categorias;
		const materiais = cats.find((k: { slug: string }) => k.slug === 'materiais').id;
		const nova = await page.request.post('/api/financeiro/contas', {
			headers: daAna,
			data: { name: `Nubank ${marca}`, kind: 'banco' }
		});
		expect(nova.ok()).toBe(true);
		const nubank: string = (await nova.json()).conta.id;
		try {
			// O pedido do membro chega sem conta; com duas contas de banco, o Pix é ambíguo.
			await entrarComo(page, 'joao@eagles.local');
			const pedido = await page.request.post('/api/financeiro/movimentacoes', {
				headers: await bearer(),
				data: {
					kind: 'saida',
					categoryId: materiais,
					amountCents: 4200,
					paymentMethod: 'pix',
					description: `Reembolso E2E ${marca}`
				}
			});
			expect(pedido.ok()).toBe(true);

			await entrarComo(page, 'ana@eagles.local');
			await page.goto('/financeiro/aprovacoes', { waitUntil: 'networkidle' });
			const item = page.locator('.item', { hasText: `Reembolso E2E ${marca}` });
			await expect(item.getByLabel('Conta')).toBeVisible({ timeout: 5000 });
			await item.getByLabel('Conta').selectOption(nubank);
			await item.getByRole('button', { name: 'Aprovar', exact: true }).click();
			await expect(page.getByText('Despesa aprovada e confirmada no saldo.').first()).toBeVisible();
		} finally {
			// As outras telas contam com uma conta de banco só.
			await page.request.put(`/api/financeiro/contas/${nubank}`, {
				headers: daAna,
				data: { active: false }
			});
		}
		erros.verificar();
	});

	test.describe('com a rede ruim', () => {
		test.use({ serviceWorkers: 'block' });

		test('comprovante: abre na fila e nos lançamentos ou, com a aba bloqueada, baixa; sem conexão, avisa', async ({
			page
		}) => {
			const descricao = `Reembolso com recibo ${Date.now() % 100_000}`;
			await entrarComo(page, 'ana@eagles.local');
			await garantirFlagLigada(page, /Aprovação de despesas/i);
			await entrarComo(page, 'joao@eagles.local');
			const doJoao = await autorizacao(page);
			const { categorias } = await (
				await page.request.get('/api/financeiro/categorias', { headers: doJoao })
			).json();
			const pedido = await page.request.post('/api/financeiro/movimentacoes', {
				headers: doJoao,
				data: {
					kind: 'saida',
					categoryId: categorias.find((c: { slug: string }) => c.slug === 'materiais').id,
					amountCents: 1500,
					paymentMethod: 'especie',
					description: descricao,
					receiptUrl: `/api/arquivos/${await enviarImagemPelaApi(page, 'comprovante')}`
				}
			});
			expect(pedido.status()).toBe(201);

			await entrarComo(page, 'ana@eagles.local');
			await page.goto('/financeiro/aprovacoes', { waitUntil: 'networkidle' });
			const naFila = page.locator('.item', { hasText: descricao });
			await abreOuAvisa(page, naFila.getByText('Ver comprovante'), 'comprovante');

			await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
			const naLista = page.locator('.item-lancamento', { hasText: descricao });
			await abreOuAvisa(page, naLista.getByText('Ver comprovante'), 'comprovante');

			// A fila volta a ficar como estava.
			const { movimentacao } = await pedido.json();
			const recusa = await page.request.post(
				`/api/financeiro/movimentacoes/${movimentacao.id}/aprovar`,
				{ headers: await autorizacao(page), data: { decisao: 'rejeitar', motivo: 'Teste' } }
			);
			expect(recusa.ok()).toBe(true);
		});
	});
});
