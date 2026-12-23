import { expect, test } from '@playwright/test';
import {
	MINOR_ID,
	abreOuAvisa,
	autorizacao,
	entrarComo,
	enviarImagemPelaApi,
	garantirFlagLigada,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

test.describe('E2E 03 — Admin (catálogo, jornada, cadastro), LGPD, anúncios por papel e Assistente', () => {
	test('valida catálogo de flags sem duplicidade, estágio customizado, campos extras, consentimento LGPD, anúncio por papel e pergunta ao assistente', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');

		// 1. /admin abre em Contas (suporte): a equipe com o estado do acesso e o
		// painel de ações de cada pessoa.
		await page.goto('/admin', { waitUntil: 'networkidle' });
		await expect(page.getByRole('tab', { name: /^Contas/i })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		const joao = page.getByRole('button', { name: /João Vitor Cavalcanti/i });
		await expect(joao).toBeVisible();
		await joao.click();
		await expect(page.getByRole('button', { name: /Gerar link de nova senha/i })).toBeVisible();
		await expect(page.getByText('Último acesso', { exact: true })).toBeVisible();
		await verificarSemOverflow(page, 'admin-contas');

		// Catálogo unificado (5 flags, sem notificacoes_push) + Jornada + Cadastro
		await page.getByRole('tab', { name: /Funcionalidades \(5\)/i }).click();
		await expect(page.getByText(/notificacoes_push/i)).toHaveCount(0);
		await expect(page.getByText(/Campos personalizados/i).first()).toBeVisible();

		// Criar estágio personalizado na aba Jornada
		await page.getByRole('tab', { name: /Jornada/i }).click();
		await expect(page.getByText('Visitante', { exact: true }).first()).toBeVisible();
		await page.getByRole('textbox', { name: /^Nome$/i }).fill('Participou do Outside');
		await page.getByRole('button', { name: /Criar estágio/i }).click();
		// O nome exato é só o do item da lista: o exemplo da ajuda e o aviso trazem mais texto.
		await expect(page.getByText('Participou do Outside', { exact: true })).toBeVisible();
		await verificarSemOverflow(page, 'admin-jornada');

		// Ligar campos_personalizados e criar campo extra na aba Cadastro
		await garantirFlagLigada(page, /Campos personalizados/i);
		await page.getByRole('tab', { name: /Cadastro/i }).click();
		await expect(page.getByText(/Campos padrão obrigatórios/i)).toBeVisible();
		await page.getByRole('textbox', { name: /Nome do campo/i }).fill('Restrição alimentar');
		await page.getByRole('button', { name: /Criar campo/i }).click();
		await expect(page.getByText('Restrição alimentar', { exact: true })).toBeVisible();
		await verificarSemOverflow(page, 'admin-cadastro');

		// 2. /perfil — Minha frequência + Mais sobre você
		await page.goto('/perfil', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /Minha frequência/i })).toBeVisible();
		await expect(page.getByRole('heading', { name: /Mais sobre você/i })).toBeVisible();
		await verificarSemOverflow(page, 'perfil-com-onda3');

		// 3. /pessoas/[menor] — restrição LGPD + conceder consentimento parental
		await page.goto(`/pessoas/${MINOR_ID}`, { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /Consentimentos \(LGPD\)/i })).toBeVisible();
		await page
			.getByRole('button', { name: /^Registrar$/i })
			.first()
			.click();
		await page.getByLabel(/Nome do responsável/i).fill('Carlos Andrade');
		await page.getByRole('button', { name: /Registrar autorização/i }).click();
		await expect(page.getByText(/Autorizado/i).first()).toBeVisible();
		await verificarSemOverflow(page, 'pessoa-menor-consentimento');

		// 4. /comunicacao — publicar anúncio por papel RBAC
		await page.goto('/comunicacao', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Novo aviso' }).click();
		await page.getByRole('textbox', { name: /Título/i }).fill('Alinhamento de conselheiros E2E');
		const selectEscopo = page
			.locator('select')
			.filter({ has: page.locator('option[value="role"]') })
			.first();
		await selectEscopo.selectOption('role');
		await page.getByRole('textbox', { name: /Mensagem/i }).fill('Reunião rápida antes do PG.');
		await page.getByRole('button', { name: /Publicar aviso/i }).click();
		await expect(page.getByText('Alinhamento de conselheiros E2E')).toBeVisible();
		await verificarSemOverflow(page, 'comunicacao-anuncio-papel');

		// 5. /assistente — ligar flag e conversar com o assistente
		await garantirFlagLigada(page, /Assistente de IA/i);
		await page.goto('/assistente', { waitUntil: 'networkidle' });
		await page
			.getByRole('textbox', { name: 'Mensagem' })
			.fill('Quando é o próximo PG e qual o saldo atual?');
		await page.getByRole('button', { name: 'Enviar' }).click();
		await expect(page.getByText(/R\$/).first()).toBeVisible();
		await verificarSemOverflow(page, 'assistente-conversa');

		erros.verificar();
	});

	test.describe('com a rede ruim', () => {
		test.use({ serviceWorkers: 'block' });

		test('termo assinado: abre em outra aba ou, se ela é bloqueada, baixa; sem conexão, avisa', async ({
			page
		}) => {
			await entrarComo(page, 'ana@eagles.local');
			const registro = await page.request.post(`/api/pessoas/${MINOR_ID}/consentimentos`, {
				headers: await autorizacao(page),
				data: {
					tipo: 'foto',
					acao: 'conceder',
					responsavelNome: 'Fulano de Tal',
					evidenciaArquivoId: await enviarImagemPelaApi(page, 'consentimento')
				}
			});
			expect(registro.ok()).toBe(true);
			await page.goto(`/pessoas/${MINOR_ID}`, { waitUntil: 'networkidle' });
			await abreOuAvisa(page, page.getByText('Ver termo assinado'), 'termo assinado');
		});
	});
});
