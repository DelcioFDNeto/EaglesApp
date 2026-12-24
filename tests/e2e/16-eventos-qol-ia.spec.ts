import { expect, test } from '@playwright/test';
import {
	autorizacao,
	bloquearAbas,
	criarEvento,
	daquiADias,
	entrarComo,
	garantirFlagLigada,
	maisOpcoes,
	monitorarErros,
	pngDeTeste,
	valorLocal,
	verificarSemOverflow
} from './helpers';

test.describe('E2E 16 — Eventos: IA variada, Google Maps, duração, agenda e duplicar', () => {
	test('cria evento com atalho de duração, link do Maps e descrição por IA, varia convite e duplica', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Assistente de IA/i);

		await page.goto('/eventos/novo', { waitUntil: 'networkidle' });
		const titulo = 'PG QoL e IA E2E';
		await page.getByLabel(/^Nome do evento/).fill(titulo);
		await page
			.locator('input[type="datetime-local"]')
			.first()
			.fill(valorLocal(daquiADias(5, 19, 0)));

		// 1. Atalho de duração (+2h) preenche o campo Termina automaticamente.
		await maisOpcoes(page).click();
		await page.getByRole('button', { name: /\+2h/ }).click();
		await expect(page.locator('#fim')).not.toHaveValue('');

		// 2. Colar link do Google Maps preenche o Local automaticamente e mostra "Testar no Maps".
		const mapsUrl =
			'https://www.google.com/maps/place/Rua+das+Ac%C3%A1cias,+100+-+Centro/@-1.45,-48.50,17z';
		const campoUrl = page.getByLabel('Link do Google Maps');
		await campoUrl.fill(mapsUrl);
		await campoUrl.blur();
		await expect(page.getByLabel('Local', { exact: true })).toHaveValue(
			'Rua das Acácias, 100 - Centro'
		);
		await expect(page.getByRole('link', { name: /Testar no Maps/i })).toBeVisible();

		// 3. Sugerir descrição com IA e gerar uma segunda versão diferente.
		await page.getByRole('button', { name: 'Escrever com o Asa' }).click();
		const campoDesc = page.getByLabel('Descrição', { exact: true });
		await expect(campoDesc).not.toHaveValue('');
		const desc1 = await campoDesc.inputValue();

		await page.getByRole('button', { name: 'Gerar outra versão' }).click();
		await expect(campoDesc).not.toHaveValue(desc1);
		await verificarSemOverflow(page, 'novo-evento-qol-desktop');

		await page.getByRole('button', { name: /Criar evento/i }).click();
		await page.waitForURL(/\/eventos\/[0-9a-f-]+$/i, { timeout: 15_000 });
		await page.waitForLoadState('networkidle');

		// 4. Na página do evento: Abrir no Maps + Salvar na agenda + Convite com IA variada.
		const linkMaps = page.getByRole('link', { name: /Abrir no Maps/i });
		await expect(linkMaps).toHaveAttribute('href', mapsUrl);

		await page.locator('summary.botao-agenda').click();
		await expect(page.getByRole('link', { name: /Google Agenda/i })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Baixar arquivo (.ics)' })).toBeVisible();
		await page.keyboard.press('Escape');

		const secaoConvite = page.getByRole('region', { name: 'Convite' });
		const campoConvite = secaoConvite.getByLabel('Texto do convite');
		await expect(campoConvite).toHaveValue(new RegExp('🗺️ Mapa:'));
		const textoPadrao = await campoConvite.inputValue();

		const pedidoDaIa = page.waitForRequest('**/api/eventos/ia-texto');
		await secaoConvite.getByRole('button', { name: 'Escrever com o Asa' }).click();
		await expect(campoConvite).not.toHaveValue(textoPadrao);
		const convite1 = await campoConvite.inputValue();
		expect(convite1).toContain(`🗺️ Mapa: ${mapsUrl}`);
		// O link do encontro não vai para a IA: o app o põe de volta no fim do texto.
		const enderecoDoEvento = page.url();
		expect((await pedidoDaIa).postData()).not.toContain(enderecoDoEvento);
		expect(convite1.split('\n').at(-1)).toBe(`✅ Confirme sua presença: ${enderecoDoEvento}`);

		await secaoConvite.getByRole('button', { name: 'Gerar outra versão' }).click();
		await expect(campoConvite).not.toHaveValue(convite1);

		await verificarSemOverflow(page, 'detalhe-evento-qol-desktop');

		// 5. Duplicar evento: pré-preenche título, local, Maps, descrição, data +7d e mostra Locais recentes.
		await page.getByRole('link', { name: 'Duplicar' }).click();
		await page.waitForURL(/\/eventos\/novo\?duplicar=/, { timeout: 15_000 });
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: 'Duplicar evento' })).toBeVisible();
		await expect(page.getByLabel(/^Nome do evento/)).toHaveValue(titulo);
		await expect(page.getByLabel('Local', { exact: true })).toHaveValue(
			'Rua das Acácias, 100 - Centro'
		);
		await maisOpcoes(page).click();
		await expect(page.getByLabel('Link do Google Maps')).toHaveValue(mapsUrl);
		await expect(
			page.getByRole('group', { name: 'Locais recentes' }).getByRole('button', {
				name: /Rua das Acácias, 100 - Centro/i
			})
		).toBeVisible();

		// Sem overflow também no celular.
		await page.setViewportSize({ width: 390, height: 844 });
		await verificarSemOverflow(page, 'duplicar-evento-qol-mobile');

		erros.verificar();
	});

	test('anexo: Abrir só abre; se o navegador bloqueia a aba, baixa', async ({ page }) => {
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'Evento com anexos (E2E)', daquiADias(6, 19, 0));
		const headers = await autorizacao(page);
		const dataBase64 = (await pngDeTeste()).toString('base64');
		for (const titulo of ['Mapa', 'Roteiro']) {
			const anexo = await page.request.post(`/api${new URL(page.url()).pathname}/anexos`, {
				headers,
				data: { titulo, filename: `${titulo}.png`, dataBase64 }
			});
			expect(anexo.status()).toBe(201);
		}
		await page.reload({ waitUntil: 'networkidle' });
		const baixados: string[] = [];
		page.on('download', (d) => baixados.push(d.suggestedFilename()));

		const outraAba = page.context().waitForEvent('page');
		await page.getByRole('button', { name: 'Abrir anexo Mapa' }).click();
		await (await outraAba).waitForURL(/^blob:/);

		await bloquearAbas(page);
		await page.getByRole('button', { name: 'Abrir anexo Roteiro' }).click();
		await expect.poll(() => baixados).toContain('Roteiro.png');
		expect(baixados).toEqual(['Roteiro.png']);
	});
});
