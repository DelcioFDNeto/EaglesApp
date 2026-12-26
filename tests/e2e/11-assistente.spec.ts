import { expect, test } from '@playwright/test';
import {
	SENHA_DEV,
	abrirCelular,
	entrarComo,
	garantirFlagLigada,
	monitorarErros,
	verificarSemOverflow
} from './helpers';
import { ollamaFalso, usarModelo } from './ollama-falso';

const VAZIA = 'Pergunte sobre o app, a Bíblia ou a equipe, ou peça: “confirma que eu vou”.';

test.describe('E2E 11 — Assistente (chat com a IA)', () => {
	test('membro conversa, começa de novo e a conversa some ao sair da conta', async ({ page }) => {
		// Dois segundos depois de abrir, o app confere os emblemas: se a saída cai bem nessa hora, o
		// servidor recusa esse pedido, e nada muda para quem saiu.
		const erros = monitorarErros(page, { permitir401Console: true });
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/assistente', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1, name: 'Asa', exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Configurar IA' })).toHaveCount(0);
		await expect(page.getByText(VAZIA)).toBeVisible();

		const campo = page.getByRole('textbox', { name: 'Mensagem' });
		const enviar = page.getByRole('button', { name: 'Enviar' });
		await campo.fill('Qual o saldo do caixa?');
		await enviar.click();
		await expect(page.getByText(/não tem permissão/i)).toBeVisible();

		await page.getByRole('button', { name: 'Nova conversa' }).click();
		await expect(page.getByText(/não tem permissão/i)).toHaveCount(0);
		await expect(page.getByText(VAZIA)).toBeVisible();

		await campo.fill('Qual o saldo do caixa?');
		await enviar.click();
		await expect(page.getByText(/não tem permissão/i)).toBeVisible();

		await page.setViewportSize({ width: 360, height: 780 });
		await verificarSemOverflow(page, 'assistente-chat');
		await page.setViewportSize({ width: 1280, height: 800 });

		// Aparelho compartilhado: sair e entrar como outra pessoa sem recarregar a
		// página — um carregamento completo zeraria a memória e não provaria nada.
		await page.getByRole('button', { name: 'Sair', exact: true }).click();
		await page.waitForURL(/\/entrar/);
		await page
			.locator('input[type="email"], input[name="identificador"], input')
			.first()
			.fill('ana@eagles.local');
		await page.locator('input[type="password"]').fill(SENHA_DEV);
		await page.locator('button[type="submit"]').click();
		await page.waitForURL(/\/inicio/);
		await page.getByRole('link', { name: /^Asa/ }).first().click();
		await page.waitForURL(/\/assistente/);
		await expect(page.getByText(VAZIA)).toBeVisible();
		await expect(page.getByText(/não tem permissão/i)).toHaveCount(0);

		erros.verificar();
	});

	test('pergunta da equipe: responde na hora, leva à tela e a conversa continua', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/assistente', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Tenho alguma tarefa pendente?' }).click();
		const conversa = page.getByRole('list', { name: 'Conversa com o Asa' });
		await expect(conversa.getByText(/^(Você tem \d+|Você não tem) tarefas? aberta/)).toBeVisible();

		await conversa.getByRole('link', { name: 'Ver tarefas' }).click();
		// Volta no mesmo instante, com a troca de tela ainda por começar.
		await page.waitForURL(/\/tarefas/);
		await page.goBack();
		await expect(conversa.getByText(/^(Você tem \d+|Você não tem) tarefas? aberta/)).toBeVisible();

		erros.verificar();
	});

	test('com um modelo, a resposta aparece enquanto é escrita, e dá para parar', async ({
		page,
		browser
	}) => {
		const erros = monitorarErros(page);
		const ollama = await ollamaFalso();
		const master = await abrirCelular(browser);
		await entrarComo(master.tela, 'dev@eagles.local');
		await garantirFlagLigada(master.tela, /Assistente de IA/i);
		await usarModelo(master.tela, ollama.url);
		try {
			await entrarComo(page, 'joao@eagles.local');
			await page.goto('/assistente', { waitUntil: 'networkidle' });
			const conversa = page.getByRole('list', { name: 'Conversa com o Asa' });
			const campo = page.getByRole('textbox', { name: 'Mensagem' });

			await campo.fill('Como animar um amigo triste?');
			await campo.press('Enter');
			await expect(conversa.getByText('Pensando…')).toBeVisible();
			await ollama.escrever('Escute ');
			await ollama.escrever('primeiro. Leia Provérbios 17:17.');
			await expect(conversa.getByText('Escute primeiro. Leia Provérbios 17:17.')).toBeVisible();
			await expect(conversa.getByText('Pensando…')).toHaveCount(0);
			await expect(conversa.getByRole('link')).toHaveCount(0);
			// O bico abre e fecha enquanto ele escreve, e só enquanto escreve.
			const falando = () =>
				page.evaluate(() =>
					document.getAnimations().some((a) => /falar$/.test((a as CSSAnimation).animationName))
				);
			expect(await falando()).toBe(true);
			await ollama.terminar();
			await expect.poll(falando).toBe(false);
			const passagem = conversa.getByRole('link', { name: 'Ler Provérbios 17:17' });
			await expect(passagem).toHaveAttribute('target', '_blank');
			await expect(passagem).toHaveAttribute('href', /^https:\/\/www\.bible\.com\//);
			await expect(conversa.getByText('Escute primeiro. Leia Provérbios 17:17.')).toHaveCount(1);

			// Parar no meio: fica o que já foi escrito, e o modelo para de trabalhar.
			await campo.fill('Conta uma história comprida');
			await campo.press('Enter');
			await ollama.escrever('Era uma vez');
			await expect(conversa.getByText('Era uma vez')).toBeVisible();
			await campo.fill('Melhor não');
			await page.getByRole('button', { name: 'Parar' }).click();
			await expect(conversa.getByText('Você parou a resposta.')).toBeVisible();
			await expect(campo).toHaveValue('Melhor não');
			await expect.poll(ollama.abertas).toBe(0);
			ollama.esquecer();

			// Antes da primeira palavra, a pergunta volta para o campo.
			await campo.fill('Conta outra história');
			await campo.press('Enter');
			await page.getByRole('button', { name: 'Parar' }).click();
			await expect(campo).toHaveValue('Conta outra história');
			await expect(campo).toBeFocused();
			await expect.poll(ollama.abertas).toBe(0);
			ollama.esquecer();

			// O modelo falhou: dá para tentar de novo sem escrever outra vez.
			await campo.press('Enter');
			await ollama.falhar();
			await expect(conversa.getByText(/não conseguiu responder agora/)).toBeVisible();
			await conversa.getByRole('button', { name: 'Tentar de novo' }).click();
			await ollama.escrever('Era outra vez');
			await ollama.terminar();
			await expect(conversa.getByText('Era outra vez')).toBeVisible();
			await expect(conversa.getByText('Conta outra história')).toHaveCount(1);
			await expect(conversa.getByText(/não conseguiu responder agora/)).toHaveCount(0);

			erros.verificar();
		} finally {
			await usarModelo(master.tela, null);
			await master.fechar();
			await ollama.fechar();
		}
	});

	test('atalhos: o membro redige um aviso pela conversa e não vê as análises', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await entrarComo(page, 'joao@eagles.local');
		await page.goto('/assistente', { waitUntil: 'networkidle' });
		const atalhos = page.getByRole('group', { name: 'Atalhos' });
		await expect(atalhos.getByRole('button', { name: 'Redigir aviso' })).toBeVisible();
		await expect(atalhos.getByRole('button', { name: 'Resumir ata' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Análises', exact: true })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Sugestões pendentes' })).toHaveCount(0);

		await atalhos.getByRole('button', { name: 'Redigir aviso' }).click();
		const folha = page.getByRole('dialog', { name: 'Redigir aviso' });
		await folha.getByLabel('Tema do aviso').fill('Encontro de jovens no sábado');
		// O formulário de hoje também pede as informações principais.
		await folha
			.getByLabel('Informações principais')
			.fill('Sábado às 19h no salão. Tragam um lanche.');
		await folha.getByRole('button', { name: 'Gerar rascunho de aviso' }).click();

		await expect(folha).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Copiar para WhatsApp' })).toBeVisible();

		erros.verificar();
	});

	test('master: configura a IA no assistente e chega lá pela administração', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'dev@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await page.goto('/assistente', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Configurar IA' }).click();
		const folha = page.getByRole('dialog', { name: 'Configurar IA' });
		await expect(folha.getByRole('switch', { name: 'Assistente ligado' })).toHaveAttribute(
			'aria-checked',
			'true'
		);
		await expect(folha.getByRole('radio', { name: /O próprio app/ })).toBeChecked();
		// Os serviços de fora ficam à parte, com o aviso do que sai do servidor.
		await expect(folha.getByRole('radio', { name: /Google Gemini/ })).toBeHidden();
		await folha.getByText('Usar um serviço de fora').click();
		await expect(folha.getByText('As mensagens saem do nosso servidor')).toBeVisible();
		await folha.getByRole('radio', { name: /Google Gemini/ }).click();
		await expect(folha.getByLabel('Chave de API')).toBeVisible();
		await folha.getByRole('button', { name: 'Fechar' }).click();
		await expect(folha).toHaveCount(0);

		await page.goto('/admin', { waitUntil: 'networkidle' });
		await page.getByRole('tab', { name: 'Integrações' }).click();
		await page.getByRole('link', { name: 'Configurar o Asa' }).click();
		await page.waitForURL(/configurar=ia/);
		await expect(page.getByRole('dialog', { name: 'Configurar IA' })).toBeVisible();

		erros.verificar();
	});

	test('master: baixa o modelo no nosso servidor, testa e passa a usar', async ({ page }) => {
		const ollama = await ollamaFalso();
		try {
			await entrarComo(page, 'dev@eagles.local');
			await garantirFlagLigada(page, /Assistente de IA/i);
			await page.goto('/assistente?configurar=ia', { waitUntil: 'networkidle' });
			const folha = page.getByRole('dialog', { name: 'Configurar IA' });
			const escolherLocal = () =>
				folha.getByRole('radio', { name: /Modelo no nosso servidor/ }).click();
			await escolherLocal();

			// Sem o Ollama instalado, a tela diz o que falta, e a máquina aparece do mesmo jeito.
			await expect(folha.getByText('O Ollama não respondeu')).toBeVisible();
			await expect(folha.getByText(/processador.*GB de memória/)).toBeVisible();

			await folha.getByText('Avançado').click();
			await folha.getByLabel('Endereço do Ollama').fill(ollama.url);
			await folha.getByRole('button', { name: 'Procurar de novo' }).click();
			await expect(folha.getByRole('radio', { name: /gemma4:e4b-it-qat/ })).toBeChecked();
			await expect(folha.getByText('Ainda não baixado')).toHaveCount(2);

			await folha.getByRole('button', { name: 'Salvar' }).click();
			await expect(folha.getByText('Baixe o modelo antes de salvar.')).toBeVisible();

			await folha.getByRole('button', { name: 'Baixar gemma4:e4b-it-qat' }).click();
			await ollama.baixou(1_500_000_000, 6_100_000_000);
			await expect(folha.getByText('1,5 GB de 6,1 GB (24%)')).toBeVisible();

			// Fechar não para o download.
			await folha.getByRole('button', { name: 'Fechar' }).click();
			await expect(folha).toHaveCount(0);
			await ollama.baixou(3_050_000_000, 6_100_000_000);
			await page.getByRole('button', { name: 'Configurar IA' }).click();
			await escolherLocal();
			await folha.getByText('Avançado').click();
			await folha.getByLabel('Endereço do Ollama').fill(ollama.url);
			await folha.getByRole('button', { name: 'Procurar de novo' }).click();
			await expect(folha.getByText(/3,1 GB de 6,1 GB \(50%\)/)).toBeVisible();
			await ollama.terminarDeBaixar(6_100_000_000);
			await expect(
				folha.getByText('gemma4:e4b-it-qat está pronto. Teste e depois salve.')
			).toBeVisible();
			await expect(folha.getByText('Baixado, 6,1 GB')).toBeVisible();

			await folha.getByRole('button', { name: 'Testar' }).click();
			await ollama.escrever('Receba com um sorriso.');
			await ollama.terminar();
			await expect(
				folha.getByText(/Respondeu em \d+ segundos?, .*3,6 GB de memória/)
			).toBeVisible();

			await folha.getByRole('button', { name: 'Salvar' }).click();
			await expect(folha.getByText('Configuração de IA salva com segurança.')).toBeVisible();
			await folha.getByRole('button', { name: 'Fechar' }).click();
			await expect(page.getByText('Nada do que você escreve sai do nosso servidor.')).toBeVisible();
			await verificarSemOverflow(page, 'assistente com modelo local');
		} finally {
			await usarModelo(page, null);
			await ollama.fechar();
		}
	});
});
