import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, test, type Locator } from '@playwright/test';
import sharp from 'sharp';
import {
	criarEvento,
	daquiADias,
	entrarComo,
	monitorarErros,
	verificarSemOverflow
} from './helpers';

let pasta = '';
let foto: Buffer;
let video: Buffer;

/** Foto e vídeo gerados aqui, para não depender de arquivo no repositório. */
test.beforeAll(async () => {
	pasta = await mkdtemp(join(tmpdir(), 'e2e-momentos-'));
	const saida = join(pasta, 'curto.mp4');
	await promisify(execFile)('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-f',
		'lavfi',
		'-i',
		'testsrc=duration=1:size=320x240:rate=25',
		'-f',
		'lavfi',
		'-i',
		'sine=frequency=440:duration=1',
		'-c:v',
		'libx264',
		'-pix_fmt',
		'yuv420p',
		'-c:a',
		'aac',
		'-shortest',
		saida
	]);
	video = await readFile(saida);
	foto = await sharp({
		create: { width: 640, height: 480, channels: 3, background: { r: 30, g: 90, b: 160 } }
	})
		.png()
		.toBuffer();
});

test.afterAll(async () => {
	if (pasta) await rm(pasta, { recursive: true, force: true });
});

/** A imagem chegou de verdade (link assinado, CSP e serviço de mídias funcionando). */
async function esperarImagemCarregada(imagem: Locator): Promise<void> {
	// As miniaturas têm loading="lazy": o Chromium só as busca a até 1250 px da tela,
	// e a grade dos Momentos fica perto desse limite (a altura da página varia com o
	// texto do convite). Quem usa rola até lá; o teste também.
	await imagem.scrollIntoViewIfNeeded();
	await expect
		.poll(() => imagem.evaluate((i: HTMLImageElement) => (i.complete ? i.naturalWidth : 0)), {
			timeout: 15_000
		})
		.toBeGreaterThan(0);
}

test.describe('E2E 15 — Momentos do evento', () => {
	test('foto e vídeo sobem, ficam prontos, abrem em tela cheia e a foto é removida', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'PG Momentos E2E', daquiADias(2, 19, 0));

		const secao = page.getByRole('region', { name: 'Momentos', exact: true });
		await expect(secao).toBeVisible();
		await expect(secao.getByText('Nenhuma foto ou vídeo ainda.')).toBeVisible();

		await secao.getByLabel('Adicionar fotos e vídeos').setInputFiles([
			{ name: 'momento.png', mimeType: 'image/png', buffer: foto },
			{ name: 'curto.mp4', mimeType: 'video/mp4', buffer: video }
		]);

		// Enquanto o serviço prepara, a miniatura avisa; depois some.
		await expect(secao.getByText('Preparando…').first()).toBeVisible({ timeout: 20_000 });
		await expect(secao.getByText('Preparando…')).toHaveCount(0, { timeout: 30_000 });

		const abrirFoto = secao.getByRole('button', { name: /^Abrir foto/ });
		const abrirVideo = secao.getByRole('button', { name: /^Abrir vídeo/ });
		await expect(abrirFoto).toHaveCount(1);
		await expect(abrirVideo).toHaveCount(1);
		await expect(abrirVideo.locator('.simbolo-play')).toBeVisible();
		await esperarImagemCarregada(abrirFoto.locator('img'));
		await esperarImagemCarregada(abrirVideo.locator('img'));
		await verificarSemOverflow(page, 'momentos do evento');

		// Tela cheia: a foto grande, Baixar e Remover.
		await abrirFoto.click();
		const visualizador = page.getByRole('dialog', { name: 'Foto em tela cheia' });
		await expect(visualizador).toBeVisible();
		await esperarImagemCarregada(visualizador.getByRole('img'));
		const baixar = visualizador.getByRole('link', { name: 'Baixar' });
		await expect(baixar).toBeVisible();
		const download = page.waitForEvent('download');
		await baixar.click();
		expect((await download).suggestedFilename()).toMatch(/^momento-[0-9a-f]{8}\.jpg$/);

		await visualizador.getByRole('button', { name: 'Remover' }).click();
		const confirmacao = page.getByRole('dialog', { name: 'Remover esta foto?' });
		await expect(confirmacao).toBeVisible();
		await confirmacao.getByRole('button', { name: 'Remover foto' }).click();
		await expect(page.getByText('Foto removida.')).toBeVisible();
		await expect(visualizador).toBeHidden();
		await expect(abrirFoto).toHaveCount(0);
		await expect(abrirVideo).toHaveCount(1);

		erros.verificar();
	});

	test('arquivo que não é foto é recusado com o motivo, só para quem enviou, e sai ao descartar', async ({
		page
	}) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await criarEvento(page, 'PG Momentos Recusa E2E', daquiADias(2, 19, 30));

		const secao = page.getByRole('region', { name: 'Momentos', exact: true });
		await secao.getByLabel('Adicionar fotos e vídeos').setInputFiles({
			name: 'falsa.jpg',
			mimeType: 'image/jpeg',
			buffer: Buffer.from('isto não é uma imagem, só texto com cara de foto')
		});

		const recusa = secao.getByRole('listitem').filter({ hasText: 'Foto recusada' });
		await expect(recusa).toBeVisible({ timeout: 30_000 });
		await expect(recusa).toContainText('Este arquivo não é uma foto ou vídeo válido.');
		await expect(secao.getByRole('button', { name: /^Abrir/ })).toHaveCount(0);

		await recusa.getByRole('button', { name: 'Descartar' }).click();
		await expect(recusa).toHaveCount(0);
		await expect(secao.getByText('Nenhuma foto ou vídeo ainda.')).toBeVisible();

		erros.verificar();
	});
});
