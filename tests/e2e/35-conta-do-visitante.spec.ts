/**
 * O visitante abre tudo o que o menu dele oferece: as preferências de aviso, os aparelhos e o
 * perfil, que diz quando abre em vez de mostrar um erro.
 */
import { test, expect } from '@playwright/test';
import { aceitarConvite, convidarPelaApi, entrarComo, monitorarErros } from './helpers';

test('o que o menu oferece ao visitante abre', async ({ page, browser }) => {
	await entrarComo(page, 'ana@eagles.local');
	const { convite } = await convidarPelaApi(
		page,
		'Fulana Visitante',
		'(91) 98877-1035',
		'visitante'
	);
	const contexto = await browser.newContext({ viewport: { width: 390, height: 844 } });
	const tela = await contexto.newPage();
	const erros = monitorarErros(tela, { permitir403Console: true });
	await tela.goto(convite);
	await aceitarConvite(tela);

	await test.step('o perfil diz quando abre e cuida da conta', async () => {
		await tela.getByRole('banner').getByRole('link', { name: 'Meu perfil' }).click();
		await expect(tela).toHaveURL(/\/perfil$/);
		await expect(tela.getByRole('heading', { name: 'Meu perfil', level: 1 })).toBeVisible();
		await expect(
			tela.getByRole('heading', { name: 'Seu perfil abre quando você virar membro' })
		).toBeVisible();
		await expect(tela.getByRole('alert')).toHaveCount(0);
		await expect(tela.getByRole('link', { name: 'Alterar senha' })).toBeVisible();
	});

	await test.step('os aparelhos conectados aparecem', async () => {
		await tela.getByRole('link', { name: 'Aparelhos conectados' }).click();
		await expect(tela).toHaveURL(/\/conta\/sessoes$/);
		await expect(tela.getByText('este aparelho')).toBeVisible();
	});

	await test.step('as preferências de aviso ficam guardadas', async () => {
		await tela.goto('/comunicacao?aba=preferencias');
		const lembretes = tela.getByRole('switch', {
			name: 'Lembretes, mudanças e cancelamentos dos encontros'
		});
		await expect(lembretes).toBeChecked();
		await lembretes.click();
		await tela.getByRole('button', { name: 'Salvar preferências' }).click();
		await expect(tela.getByText('Preferências de notificação salvas.').first()).toBeVisible();
		await tela.reload();
		await expect(lembretes).not.toBeChecked();
	});

	erros.verificar();
	await contexto.close();
});
