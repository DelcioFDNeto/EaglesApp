import { mkdtemp, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { limparImagem, processarFoto } from '../../src/midias/imagem';
import { Recusa } from '../../src/midias/recusa';
import { criarServidorMidias, type ConfigServico } from '../../src/midias/servidor';

const CHAVE = 'chave-de-teste-do-servico-de-midias-0123456789';

/** Imagem lisa de largura × altura no formato pedido. */
function imagem(largura: number, altura: number) {
	return sharp({
		create: { width: largura, height: altura, channels: 3, background: { r: 200, g: 40, b: 60 } }
	});
}

async function recusaDe(promessa: Promise<unknown>): Promise<Recusa> {
	try {
		await promessa;
	} catch (e) {
		if (e instanceof Recusa) return e;
		throw e;
	}
	throw new Error('era para recusar');
}

describe('limparImagem e processarFoto (sharp de verdade)', () => {
	it('tira EXIF e aplica a rotação', async () => {
		const entrada = await imagem(40, 20)
			.jpeg()
			.withMetadata({ orientation: 6, exif: { IFD0: { Copyright: 'MARCADOR-SECRETO' } } })
			.toBuffer();
		expect(entrada.includes('MARCADOR-SECRETO')).toBe(true);

		const r = await limparImagem(entrada, 'anexo');
		const meta = await sharp(r.bytes).metadata();
		expect(r.mime).toBe('image/jpeg');
		expect(meta.format).toBe('jpeg');
		expect(meta.exif).toBeUndefined();
		expect(meta.xmp).toBeUndefined();
		expect(meta.iptc).toBeUndefined();
		expect(meta.orientation).toBeUndefined();
		expect([meta.width, meta.height]).toEqual([20, 40]);
		expect([r.largura, r.altura]).toEqual([20, 40]);
		expect(Buffer.from(r.bytes).includes('MARCADOR-SECRETO')).toBe(false);
	});

	it('descarta o que vem colado depois da imagem', async () => {
		const jpeg = await imagem(30, 30).jpeg().toBuffer();
		const entrada = Buffer.concat([jpeg, Buffer.from('CARGA-ESCONDIDA')]);
		const r = await limparImagem(entrada, 'arte');
		expect(Buffer.from(r.bytes).includes('CARGA-ESCONDIDA')).toBe(false);
	});

	it('PNG continua PNG e WebP vira JPEG', async () => {
		const png = await limparImagem(await imagem(50, 50).png().toBuffer(), 'arte');
		expect(png.mime).toBe('image/png');
		expect((await sharp(png.bytes).metadata()).format).toBe('png');

		const webpTransparente = await sharp({
			create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
		})
			.webp()
			.toBuffer();
		const jpeg = await limparImagem(webpTransparente, 'arte');
		expect(jpeg.mime).toBe('image/jpeg');
		const { data } = await sharp(jpeg.bytes).raw().toBuffer({ resolveWithObject: true });
		// A transparência vira branco ao virar JPEG.
		expect(data[0]).toBeGreaterThan(240);
	});

	it('arte vai até 2048 px e anexo até 4096 px', async () => {
		const entrada = await imagem(5000, 3000).png().toBuffer();
		const arte = await limparImagem(entrada, 'arte');
		const anexo = await limparImagem(entrada, 'anexo');
		expect(arte.largura).toBe(2048);
		expect(anexo.largura).toBe(4096);
		expect((await sharp(arte.bytes).metadata()).width).toBe(2048);
	});

	it('captura de tela comprida: o anexo mantém a largura, para a letra não borrar', async () => {
		const entrada = await imagem(1080, 9000).png().toBuffer();
		const anexo = await limparImagem(entrada, 'anexo');
		expect([anexo.largura, anexo.altura]).toEqual([1080, 9000]);
	});

	it('retrato vai até 800 px', async () => {
		const entrada = await imagem(2000, 1500).jpeg().toBuffer();
		const retrato = await limparImagem(entrada, 'retrato');
		expect([retrato.largura, retrato.altura]).toEqual([800, 600]);
		expect((await sharp(retrato.bytes).metadata()).width).toBe(800);
	});

	it('resultado acima de 3 MB é reduzido até caber', async () => {
		const ruido = await sharp(randomBytes(2500 * 2500 * 3), {
			raw: { width: 2500, height: 2500, channels: 3 }
		})
			.png()
			.toBuffer();
		expect(ruido.length).toBeGreaterThan(3 * 1024 * 1024);
		const r = await limparImagem(ruido, 'anexo');
		expect(r.mime).toBe('image/png');
		expect(r.bytes.length).toBeLessThanOrEqual(3 * 1024 * 1024);
		expect(r.largura).toBeLessThan(2500);
	});

	it('processarFoto gera grande JPEG e miniatura WebP de 480 px', async () => {
		const r = await processarFoto(await imagem(1000, 500).png().toBuffer());
		const grande = await sharp(r.grande).metadata();
		const miniatura = await sharp(r.miniatura).metadata();
		expect([grande.format, grande.width, grande.height]).toEqual(['jpeg', 1000, 500]);
		expect([miniatura.format, miniatura.width, miniatura.height]).toEqual(['webp', 480, 240]);
		expect([r.largura, r.altura]).toEqual([1000, 500]);
		expect(grande.exif).toBeUndefined();
	});

	it('texto e HEIC são recusados com o código certo', async () => {
		const texto = await recusaDe(limparImagem(Buffer.from('isto não é imagem'), 'anexo'));
		expect(texto.codigo).toBe('nao_e_midia');
		expect(texto.message).toBe('Este arquivo não é uma foto ou vídeo válido.');

		const heic = Buffer.concat([
			Buffer.from([0, 0, 0, 0x18]),
			Buffer.from('ftypheic'),
			Buffer.from([0, 0, 0, 0]),
			Buffer.from('mif1heic')
		]);
		const formato = await recusaDe(processarFoto(heic));
		expect(formato.codigo).toBe('formato');
		expect(formato.message).toBe('Este formato de foto não é aceito. Envie em JPEG, PNG ou WebP.');
	});

	it('JPEG corrompido é recusado como mídia inválida, sem estourar', async () => {
		const jpeg = await imagem(200, 200).jpeg().toBuffer();
		const quebrado = Buffer.concat([jpeg.subarray(0, 40), randomBytes(200)]);
		const r = await recusaDe(limparImagem(quebrado, 'anexo'));
		expect(r.codigo).toBe('nao_e_midia');
	});
});

describe('servidor do serviço de mídias (HTTP)', () => {
	let servidor: Server;
	let base: string;
	let raiz: string;

	beforeAll(async () => {
		raiz = await mkdtemp(join(tmpdir(), 'midias-'));
		const cfg: ConfigServico = {
			raiz,
			chave: CHAVE,
			ladoMenorVideo: 720,
			maxSegundosVideo: 180,
			tempoMaxMs: 60_000
		};
		servidor = criarServidorMidias(cfg);
		await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
		base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
	});

	afterAll(async () => {
		await new Promise((ok) => servidor.close(ok));
		await rm(raiz, { recursive: true, force: true });
	});

	it('sem a chave dá 401', async () => {
		const png = await imagem(10, 10).png().toBuffer();
		const semChave = await fetch(`${base}/limpar-imagem?destino=anexo`, {
			method: 'POST',
			body: png
		});
		expect(semChave.status).toBe(401);
		const errada = await fetch(`${base}/limpar-imagem?destino=anexo`, {
			method: 'POST',
			headers: { 'x-midias-chave': CHAVE.replace('0', '1') },
			body: png
		});
		expect(errada.status).toBe(401);
	});

	it('com a chave devolve a imagem limpa', async () => {
		const entrada = await imagem(40, 20)
			.jpeg()
			.withMetadata({ orientation: 6, exif: { IFD0: { Copyright: 'MARCADOR-SECRETO' } } })
			.toBuffer();
		const res = await fetch(`${base}/limpar-imagem?destino=arte`, {
			method: 'POST',
			headers: { 'x-midias-chave': CHAVE },
			body: entrada
		});
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('image/jpeg');
		const corpo = Buffer.from(await res.arrayBuffer());
		expect(corpo.includes('MARCADOR-SECRETO')).toBe(false);
		const meta = await sharp(corpo).metadata();
		expect([meta.width, meta.height, meta.exif]).toEqual([20, 40, undefined]);
	});

	it('recusa vira 422 com código e mensagem', async () => {
		const res = await fetch(`${base}/limpar-imagem?destino=anexo`, {
			method: 'POST',
			headers: { 'x-midias-chave': CHAVE },
			body: Buffer.from('#EXTM3U\n')
		});
		expect(res.status).toBe(422);
		expect(await res.json()).toEqual({
			codigo: 'nao_e_midia',
			mensagem: 'Este arquivo não é uma foto ou vídeo válido.'
		});
	});

	it('corpo acima de 8 MB dá 413', async () => {
		const res = await fetch(`${base}/limpar-imagem?destino=anexo`, {
			method: 'POST',
			headers: { 'x-midias-chave': CHAVE },
			body: Buffer.alloc(8 * 1024 * 1024 + 1)
		});
		expect(res.status).toBe(413);
	});

	it('GET /saude dá 401 sem chave e ok com ela', async () => {
		expect((await fetch(`${base}/saude`)).status).toBe(401);
		const res = await fetch(`${base}/saude`, { headers: { 'x-midias-chave': CHAVE } });
		expect(res.status).toBe(200);
		expect(await res.text()).toBe('ok');
	});
});
