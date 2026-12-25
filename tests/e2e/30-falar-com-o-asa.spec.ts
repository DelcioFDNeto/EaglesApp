/** A pessoa fala, o Asa passa para texto e ela confere antes de enviar. O microfone é um arquivo. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { TAXA, lerWav, montarWav } from '../../src/lib/shared/audio-ia';
import {
	abrirCelular,
	entrarComo,
	garantirFlagLigada,
	monitorarErros,
	verificarSemOverflow
} from './helpers';
import { ollamaFalso, usarModelo } from './ollama-falso';

const TOM = 440;
const voz = path.join(os.tmpdir(), `eagles-voz-${process.pid}.wav`);
fs.writeFileSync(
	voz,
	montarWav(
		Int16Array.from({ length: 2 * TAXA }, (_, i) =>
			Math.round(12_000 * Math.sin((2 * Math.PI * TOM * i) / TAXA))
		)
	)
);
test.use({
	viewport: { width: 390, height: 844 },
	launchOptions: {
		args: [
			'--use-fake-device-for-media-stream',
			'--use-fake-ui-for-media-stream',
			`--use-file-for-fake-audio-capture=${voz}`
		]
	}
});
test.afterAll(() => fs.rmSync(voz, { force: true }));

const painel = (page: Page) => page.getByRole('dialog', { name: 'Asa', exact: true });
const campo = (page: Page) => painel(page).getByRole('textbox', { name: 'Mensagem' });
const falar = (page: Page) => painel(page).getByRole('button', { name: 'Falar' });
const gravacao = (page: Page) => painel(page).getByRole('group', { name: 'Gravação de voz' });

/** Os microfones que a página abriu e ainda não fechou. */
const abertos = (page: Page) =>
	page.evaluate(() =>
		(window as unknown as { microfones: MediaStream[] }).microfones.reduce(
			(n, m) => n + m.getTracks().filter((t) => t.readyState === 'live').length,
			0
		)
	);

async function abrirAsa(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const janela = window as unknown as { microfones: MediaStream[] };
		janela.microfones = [];
		const abrir = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
		navigator.mediaDevices.getUserMedia = async (pedido) => {
			const microfone = await abrir(pedido);
			janela.microfones.push(microfone);
			return microfone;
		};
	});
	await entrarComo(page, 'joao@eagles.local');
	await page.goto('/eventos', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Asa, assistente', exact: true }).click();
	await expect(campo(page)).toBeVisible();
}

test.describe('falar com o Asa', () => {
	let ollama: Awaited<ReturnType<typeof ollamaFalso>>;
	let master: Awaited<ReturnType<typeof abrirCelular>>;

	test.beforeEach(async ({ browser }) => {
		ollama = await ollamaFalso();
		ollama.modelos.push({
			name: 'modelo-de-teste:latest',
			size: 4_000_000_000,
			capabilities: ['completion', 'audio']
		});
		master = await abrirCelular(browser);
		await entrarComo(master.tela, 'dev@eagles.local');
		await garantirFlagLigada(master.tela, /Assistente de IA/i);
		await usarModelo(master.tela, ollama.url);
	});
	test.afterEach(async () => {
		await usarModelo(master.tela, null);
		await master.fechar();
		await ollama.fechar();
	});

	test('fala, confere o que ele entendeu no campo, corrige e envia', async ({ page }) => {
		const erros = monitorarErros(page);
		await abrirAsa(page);
		await expect(painel(page).getByText('Se preferir falar, toque no microfone.')).toBeVisible();
		await campo(page).fill('Oi, Asa!');
		await falar(page).click();
		await expect(gravacao(page).getByRole('button', { name: 'Pronto' })).toBeVisible();
		await expect(painel(page).getByText('Sua voz vai só ao nosso servidor')).toBeVisible();
		await expect(gravacao(page).getByText('0:02')).toBeVisible();
		expect(await abertos(page)).toBe(1);
		await page.setViewportSize({ width: 320, height: 640 });
		await verificarSemOverflow(page, 'gravação de voz');
		await page.setViewportSize({ width: 390, height: 844 });

		await gravacao(page).getByRole('button', { name: 'Pronto' }).click();
		await expect(gravacao(page).getByText('Passando para texto…')).toBeVisible();
		await expect.poll(() => abertos(page)).toBe(0);
		await expect.poll(() => ollama.audios.length).toBe(1);

		// O que chegou ao modelo é a voz, no formato combinado, do começo ao fim.
		const som = lerWav(ollama.audios[0]!)!;
		expect(som.length / TAXA).toBeGreaterThan(1.8);
		expect(som.length / TAXA).toBeLessThan(8);
		const passagens = som.reduce(
			(n, x, i) => n + (i > 0 && x >= 0 !== som[i - 1]! >= 0 ? 1 : 0),
			0
		);
		const tom = passagens / 2 / (som.length / TAXA);
		expect(tom).toBeGreaterThan(TOM * 0.85);
		expect(tom).toBeLessThan(TOM * 1.15);

		await ollama.escrever('quem prega no ');
		await ollama.escrever('próximo pejê');
		await ollama.terminar();
		await expect(campo(page)).toHaveValue('Oi, Asa! quem prega no próximo pejê');
		await expect(painel(page).getByText('Confira antes de enviar.')).toBeVisible();
		expect(ollama.perguntas).toEqual([]);

		await campo(page).fill('Como animar o próximo PG?');
		await painel(page).getByRole('button', { name: 'Enviar' }).click();
		await expect(painel(page).getByText('Confira antes de enviar.')).toBeHidden();
		await ollama.escrever('Com uma dinâmica.');
		await ollama.terminar();
		await expect(painel(page).getByText('Com uma dinâmica.')).toBeVisible();
		expect(ollama.audios).toHaveLength(1);
		erros.verificar();
	});

	test('cancelar, Esc e fechar o painel fecham o microfone, e nada é enviado', async ({ page }) => {
		const erros = monitorarErros(page);
		await abrirAsa(page);
		await campo(page).fill('Rascunho');
		await falar(page).click();
		await expect(gravacao(page).getByText('0:01')).toBeVisible();
		await gravacao(page).getByRole('button', { name: 'Cancelar' }).click();
		await expect(campo(page)).toHaveValue('Rascunho');
		expect(await abertos(page)).toBe(0);

		await falar(page).click();
		await expect(gravacao(page).getByText('0:01')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(campo(page)).toBeVisible();
		expect(await abertos(page)).toBe(0);

		await falar(page).click();
		await expect(gravacao(page).getByText('0:01')).toBeVisible();
		await painel(page).getByRole('button', { name: 'Fechar' }).click();
		await expect(painel(page)).toBeHidden();
		await expect.poll(() => abertos(page)).toBe(0);
		await page.getByRole('button', { name: 'Asa, assistente', exact: true }).click();
		await expect(campo(page)).toHaveValue('Rascunho');
		expect(ollama.audios).toEqual([]);

		// Desistir enquanto ele ouve libera o modelo para a próxima pessoa.
		await falar(page).click();
		await expect(gravacao(page).getByText('0:01')).toBeVisible();
		await gravacao(page).getByRole('button', { name: 'Pronto' }).click();
		await expect.poll(() => ollama.abertas()).toBe(1);
		await gravacao(page).getByRole('button', { name: 'Cancelar' }).click();
		await expect.poll(() => ollama.abertas()).toBe(0);
		await expect(campo(page)).toHaveValue('Rascunho');
		ollama.esquecer();
		erros.verificar();
	});

	test('sair do app no meio da gravação fecha o microfone, e o que foi dito vale', async ({
		page
	}) => {
		await abrirAsa(page);
		await falar(page).click();
		await expect(gravacao(page).getByText('0:01')).toBeVisible();
		await page.evaluate(() => {
			Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await expect.poll(() => abertos(page)).toBe(0);
		await expect.poll(() => ollama.audios.length).toBe(1);
		await ollama.escrever('Confirma que eu vou');
		await ollama.terminar();
		await expect(campo(page)).toHaveValue('Confirma que eu vou');
	});

	test('sem licença para o microfone, diz onde liberar, e escrever continua valendo', async ({
		page
	}) => {
		await page.addInitScript(() => {
			navigator.mediaDevices.getUserMedia = () =>
				Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
		});
		await abrirAsa(page);
		await falar(page).click();
		await expect(painel(page).getByRole('alert')).toHaveText(
			/O microfone está bloqueado para o app\. Libere nas permissões do navegador/
		);
		await campo(page).fill('Então eu escrevo');
		await expect(painel(page).getByRole('button', { name: 'Enviar' })).toBeEnabled();
	});

	test('com um modelo que não ouve, não há microfone, e o Master vê o motivo', async ({ page }) => {
		ollama.modelos[0]!.capabilities = ['completion'];
		const resposta = page.waitForResponse((r) => r.url().endsWith('/api/ia/ouvir'));
		await abrirAsa(page);
		expect(await (await resposta).json()).toEqual({ ouve: false });
		await expect(falar(page)).toHaveCount(0);

		ollama.modelos.push({ name: 'outro:latest', size: 1e9, capabilities: ['completion', 'audio'] });
		await master.tela.goto('/assistente', { waitUntil: 'networkidle' });
		await master.tela.getByRole('button', { name: 'Configurar IA' }).click();
		const modelos = master.tela.getByRole('group', { name: 'Modelo', exact: true });
		await expect(modelos.getByRole('radio', { name: /modelo-de-teste.*Não ouve/ })).toBeVisible();
		await expect(modelos.getByRole('radio', { name: /outro.*pelo microfone/ })).toBeVisible();
	});
});
