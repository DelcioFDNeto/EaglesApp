import { expect, test } from '@playwright/test';
import {
	criarEvento,
	daquiADias,
	entrarComo,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

const CELULAR = { width: 390, height: 844 };

test.describe('E2E 20 — Do convite à resposta', () => {
	test('o convite leva ao encontro, sem o código do check-in', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize(CELULAR);
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'PG do link (E2E)', daquiADias(5, 19, 0));
		const endereco = page.url();
		const linha = `✅ Confirme sua presença: ${endereco}`;

		const secao = page.getByRole('region', { name: 'Convite', exact: true });
		const campo = secao.getByLabel('Texto do convite');
		const incluir = secao.getByRole('button', { name: 'Incluir o link' });
		const ultimaLinha = async () => (await campo.inputValue()).split('\n').at(-1);
		expect(await ultimaLinha()).toBe(linha);
		await expect(incluir).toHaveCount(0);

		// Um texto próprio que não diz onde responder: o app oferece a linha.
		await campo.fill('Venham todos!');
		await expect(secao.getByText('Este texto não diz onde confirmar presença.')).toBeVisible();
		await verificarSemOverflow(page, 'convite sem o link');
		await incluir.click();
		await expect(campo).toHaveValue(`Venham todos!\n${linha}`);
		await expect(incluir).toHaveCount(0);

		// Aberta pelo QR de check-in, a página não espalha o código dele no convite.
		await page.goto(`${endereco}?checkin=eagles-checkin-teste`, { waitUntil: 'networkidle' });
		expect(await ultimaLinha()).toBe(linha);

		erros.verificar();
	});
});
