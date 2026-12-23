import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import {
	criarEvento,
	daquiADias,
	entrarComo,
	maisOpcoes,
	monitorarErros,
	valorLocal,
	verificarSemOverflow
} from './helpers';

/** Uma arte simples, gerada aqui, para não depender de arquivo no repositório. */
async function artePng(): Promise<Buffer> {
	return sharp({
		create: { width: 600, height: 800, channels: 3, background: { r: 169, g: 24, b: 37 } }
	})
		.png()
		.toBuffer();
}

test.describe('E2E 14 — Convite do evento', () => {
	test('arte, texto do convite e envio sem compartilhamento do aparelho', async ({
		page,
		context
	}) => {
		const erros = monitorarErros(page);
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await entrarComo(page, 'ana@eagles.local');

		// O formulário já vem com o tipo PG.
		await criarEvento(page, 'PG Convite E2E', daquiADias(3, 19, 0));

		// O topo envia o convite; o antigo botão de compartilhar sumiu.
		await expect(page.getByRole('button', { name: 'Enviar convite' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Compartilhar no WhatsApp' })).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Compartilhar no WhatsApp' })).toHaveCount(0);

		const secao = page.getByRole('region', { name: 'Convite', exact: true });
		await expect(secao).toBeVisible();
		await expect(secao.getByText('Sem arte: o convite vai só com o texto.')).toBeVisible();

		// Arte: sobe, passa pelo serviço de mídias e aparece a prévia.
		await secao.locator('input[type="file"]').setInputFiles({
			name: 'arte.png',
			mimeType: 'image/png',
			buffer: await artePng()
		});
		await expect(page.getByText('Arte do convite salva.')).toBeVisible();
		await expect(secao.getByRole('img', { name: 'Arte do convite' })).toBeVisible();
		await expect(secao.getByText('Trocar arte')).toBeVisible();
		await verificarSemOverflow(page, 'convite-do-evento');

		// Texto editado e salvo continua lá depois de recarregar.
		const campo = secao.getByLabel('Texto do convite');
		await expect(campo).toHaveValue(/minhas águias!/);
		await campo.fill('Convite de teste do E2E: venham todos!');
		await secao.getByRole('button', { name: 'Salvar texto' }).click();
		await expect(page.getByText('Texto do convite salvo.')).toBeVisible();

		await page.reload({ waitUntil: 'networkidle' });
		await expect(secao.getByLabel('Texto do convite')).toHaveValue(
			'Convite de teste do E2E: venham todos!'
		);
		await expect(secao.getByRole('img', { name: 'Arte do convite' })).toBeVisible();

		// Copiar texto.
		await secao.getByRole('button', { name: 'Copiar texto' }).click();
		await expect(page.getByText('Texto copiado.')).toBeVisible();
		const copiado = await page.evaluate(() => navigator.clipboard.readText());
		expect(copiado).toBe('Convite de teste do E2E: venham todos!');

		// Voltar ao texto padrão.
		await secao.getByRole('button', { name: 'Voltar ao texto padrão' }).click();
		await expect(page.getByText('O convite voltou ao texto padrão.')).toBeVisible();
		await expect(secao.getByLabel('Texto do convite')).toHaveValue(/minhas águias!/);
		await expect(secao.getByRole('button', { name: 'Voltar ao texto padrão' })).toHaveCount(0);

		// Aparelho que não compartilha arquivos: o convite oferece baixar a arte e abrir o WhatsApp.
		await page.addInitScript(() => {
			Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true });
		});
		await page.reload({ waitUntil: 'networkidle' });
		await expect(secao.getByRole('img', { name: 'Arte do convite' })).toBeVisible();
		await page.getByRole('button', { name: 'Enviar convite' }).click();
		const baixar = secao.getByRole('link', { name: 'Baixar arte' });
		await expect(baixar).toBeVisible();
		await expect(baixar).toHaveAttribute('download', /^arte-do-convite\.(png|jpg)$/);
		await expect(baixar).toHaveAttribute('href', /^blob:/);
		const whatsapp = secao.getByRole('link', { name: 'Abrir WhatsApp' });
		await expect(whatsapp).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
		const textoDoLink = decodeURIComponent(
			((await whatsapp.getAttribute('href')) ?? '').replace('https://wa.me/?text=', '')
		);
		expect(textoDoLink).toContain('minhas águias!');

		erros.verificar();
	});

	test('evento sem categorias envia a escala pelo WhatsApp', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');

		// Um tipo sem categorias (o catálogo inicial só tem o PG).
		const nomeTipo = `Culto E2E ${Date.now() % 100000}`;
		await page.goto('/eventos/tipos', { waitUntil: 'networkidle' });
		await page.getByLabel('Nome', { exact: true }).fill(nomeTipo);
		await page.getByRole('button', { name: 'Criar tipo' }).click();
		await expect(page.getByText(`Tipo "${nomeTipo}" criado.`).first()).toBeVisible();

		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		await page.locator('input[placeholder*="PG de quinta-feira"]').fill('Culto Convite E2E');
		await maisOpcoes(page).click();
		await page.locator('#tipo').selectOption({ label: nomeTipo });
		await page
			.locator('input[type="datetime-local"]')
			.first()
			.fill(valorLocal(daquiADias(4, 19, 30)));
		await page.getByRole('button', { name: /Criar evento/i }).click();
		await page.waitForURL(/\/eventos\/[0-9a-f-]+$/i, { timeout: 15_000 });
		await page.waitForLoadState('networkidle');

		// Mesmo aberta pelo QR de check-in, a página não põe o código dele na mensagem da escala.
		const endereco = page.url();
		await page.goto(`${endereco}?checkin=eagles-checkin-teste`, { waitUntil: 'networkidle' });

		await page.getByRole('tab', { name: 'Escala', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Escala do encontro' })).toBeVisible();
		const escala = page.getByRole('link', { name: 'Enviar escala no WhatsApp' });
		await expect(escala).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
		const texto = decodeURIComponent(
			((await escala.getAttribute('href')) ?? '').replace('https://wa.me/?text=', '')
		);
		expect(texto).toContain('Culto Convite E2E');
		expect(texto.split('\n').at(-1)).toBe(`Confirme presença no Eagles App: ${endereco}`);

		// O convite também existe fora do PG, com o texto dos outros tipos.
		await page.getByRole('tab', { name: 'Encontro', exact: true }).click();
		const secao = page.getByRole('region', { name: 'Convite', exact: true });
		await expect(secao.getByLabel('Texto do convite')).toHaveValue(
			/! Fica o convite para Culto Convite E2E\./
		);

		erros.verificar();
	});
});
