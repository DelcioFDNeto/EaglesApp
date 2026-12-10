import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarServidorMidias, type ConfigServico } from '../../src/midias/servidor';

const executar = promisify(execFile);
const CHAVE = 'chave-de-teste-do-servico-de-midias-0123456789';
const COM_CHAVE = { 'x-midias-chave': CHAVE };

type Servico = { servidor: Server; base: string; raiz: string };
const abertos: Servico[] = [];

async function subir(raiz: string, ajustes: Partial<ConfigServico> = {}): Promise<Servico> {
	const cfg: ConfigServico = {
		raiz,
		chave: CHAVE,
		ladoMenorVideo: 720,
		maxSegundosVideo: 180,
		tempoMaxMs: 60_000,
		...ajustes
	};
	const servidor = criarServidorMidias(cfg);
	await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
	const s = {
		servidor,
		raiz,
		base: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`
	};
	abertos.push(s);
	return s;
}

async function enviar(s: Servico, bytes: Buffer, tipo: 'foto' | 'video', partes = 1) {
	const id = randomUUID();
	const tamanho = Math.ceil(bytes.length / partes);
	for (let n = 0; n < partes; n++) {
		const res = await fetch(`${s.base}/envios/${id}/partes/${n}`, {
			method: 'PUT',
			headers: COM_CHAVE,
			body: new Uint8Array(bytes.subarray(n * tamanho, (n + 1) * tamanho))
		});
		expect(res.status).toBe(204);
	}
	const res = await fetch(`${s.base}/envios/${id}/concluir`, {
		method: 'POST',
		headers: { ...COM_CHAVE, 'content-type': 'application/json' },
		body: JSON.stringify({ tipo, partes })
	});
	expect(res.status).toBe(202);
	return id;
}

async function situacao(s: Servico, id: string) {
	const res = await fetch(`${s.base}/midias/${id}`, { headers: COM_CHAVE });
	expect(res.status).toBe(200);
	return (await res.json()) as {
		situacao: string;
		motivo?: string;
		largura?: number;
		altura?: number;
		duracaoSegundos?: number;
		bytes?: number;
	};
}

async function esperarFim(s: Servico, id: string) {
	const limite = Date.now() + 25_000;
	for (;;) {
		const atual = await situacao(s, id);
		if (atual.situacao !== 'processando') return atual;
		if (Date.now() > limite) throw new Error(`a mídia ${id} não terminou`);
		await new Promise((ok) => setTimeout(ok, 100));
	}
}

async function baixar(s: Servico, id: string, variante: string, range?: string) {
	return fetch(`${s.base}/midias/${id}/${variante}`, {
		headers: range ? { ...COM_CHAVE, range } : COM_CHAVE
	});
}

async function sondar(arquivo: string) {
	const { stdout } = await executar('ffprobe', [
		'-v',
		'error',
		'-print_format',
		'json',
		'-show_format',
		'-show_streams',
		arquivo
	]);
	return JSON.parse(stdout) as {
		format: { tags?: Record<string, string> };
		streams: Array<{
			codec_type: string;
			codec_name: string;
			width?: number;
			height?: number;
			tags?: Record<string, string>;
			side_data_list?: Array<{ side_data_type: string; rotation?: number }>;
		}>;
	};
}

let pasta: string;
let videoComMarcas: Buffer;
let videoEmPe: Buffer;
let foto: Buffer;
let principal: Servico;

beforeAll(async () => {
	pasta = await mkdtemp(join(tmpdir(), 'midias-galeria-'));
	const marcado = join(pasta, 'marcado.mp4');
	await executar('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-f',
		'lavfi',
		'-i',
		'testsrc=duration=2:size=320x240:rate=25',
		'-f',
		'lavfi',
		'-i',
		'sine=frequency=440:duration=2',
		'-c:v',
		'libx264',
		'-c:a',
		'aac',
		'-shortest',
		'-metadata',
		'title=MARCADOR',
		'-metadata',
		'location=+12.3456-045.6789/',
		'-y',
		marcado
	]);
	const deitado = join(pasta, 'deitado.mp4');
	await executar('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-f',
		'lavfi',
		'-i',
		'testsrc=duration=1:size=1280x720:rate=25',
		'-c:v',
		'libx264',
		'-preset',
		'ultrafast',
		'-y',
		deitado
	]);
	// Como o celular grava em pé: quadros deitados e a rotação nos metadados.
	const emPe = join(pasta, 'em-pe.mp4');
	await executar('ffmpeg', [
		'-hide_banner',
		'-loglevel',
		'error',
		'-display_rotation:v:0',
		'90',
		'-i',
		deitado,
		'-c',
		'copy',
		'-y',
		emPe
	]);
	videoComMarcas = await readFile(marcado);
	videoEmPe = await readFile(emPe);
	foto = await sharp({
		create: { width: 1200, height: 800, channels: 3, background: { r: 30, g: 90, b: 160 } }
	})
		.jpeg()
		.withMetadata({ exif: { IFD0: { Copyright: 'MARCADOR-SECRETO' } } })
		.toBuffer();
	principal = await subir(join(pasta, 'principal'));
}, 60_000);

afterAll(async () => {
	for (const s of abertos) await new Promise((ok) => s.servidor.close(ok));
	await rm(pasta, { recursive: true, force: true });
});

describe('galeria no serviço de mídias (ffmpeg de verdade)', () => {
	it('vídeo enviado em duas partes fica pronto, sem metadados', async () => {
		const id = await enviar(principal, videoComMarcas, 'video', 2);
		const fim = await esperarFim(principal, id);
		expect(fim.situacao).toBe('pronta');
		expect(fim.duracaoSegundos).toBe(2);
		expect([fim.largura, fim.altura]).toEqual([320, 240]);

		const res = await baixar(principal, id, 'video');
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('video/mp4');
		const saida = join(pasta, `${id}.mp4`);
		await writeFile(saida, Buffer.from(await res.arrayBuffer()));
		const info = await sondar(saida);
		expect(info.format.tags?.title).toBeUndefined();
		expect(info.format.tags?.location).toBeUndefined();
		expect(info.streams.map((s) => s.codec_name).sort()).toEqual(['aac', 'h264']);
		expect(fim.bytes).toBeGreaterThan(0);

		const capa = await baixar(principal, id, 'capa');
		expect(capa.headers.get('content-type')).toBe('image/webp');
		const meta = await sharp(Buffer.from(await capa.arrayBuffer())).metadata();
		expect(meta.format).toBe('webp');
		expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(480);
		expect(existsSync(join(principal.raiz, 'quarentena', id))).toBe(false);
	});

	it('vídeo em pé sai em pé, com lado menor até 720', async () => {
		const id = await enviar(principal, videoEmPe, 'video');
		const fim = await esperarFim(principal, id);
		expect(fim.situacao).toBe('pronta');
		expect([fim.largura, fim.altura]).toEqual([720, 1280]);

		const saida = join(pasta, `${id}.mp4`);
		await writeFile(saida, Buffer.from(await (await baixar(principal, id, 'video')).arrayBuffer()));
		const video = (await sondar(saida)).streams.find((s) => s.codec_type === 'video')!;
		expect([video.width, video.height]).toEqual([720, 1280]);
		expect(video.tags?.rotate).toBeUndefined();
		expect(
			(video.side_data_list ?? []).filter((d) => d.side_data_type === 'Display Matrix')
		).toEqual([]);
	});

	it('Range devolve 206 com o pedaço certo e 416 fora do arquivo', async () => {
		const id = await enviar(principal, foto, 'foto');
		expect((await esperarFim(principal, id)).situacao).toBe('pronta');
		const inteiro = Buffer.from(await (await baixar(principal, id, 'grande')).arrayBuffer());
		const total = inteiro.length;

		const comeco = await baixar(principal, id, 'grande', 'bytes=0-1');
		expect(comeco.status).toBe(206);
		expect(comeco.headers.get('content-range')).toBe(`bytes 0-1/${total}`);
		expect(comeco.headers.get('accept-ranges')).toBe('bytes');
		expect(Buffer.from(await comeco.arrayBuffer())).toEqual(inteiro.subarray(0, 2));

		const resto = await baixar(principal, id, 'grande', 'bytes=100-');
		expect(resto.status).toBe(206);
		expect(resto.headers.get('content-range')).toBe(`bytes 100-${total - 1}/${total}`);
		expect(Buffer.from(await resto.arrayBuffer())).toEqual(inteiro.subarray(100));

		const fora = await baixar(principal, id, 'grande', `bytes=${total}-`);
		expect(fora.status).toBe(416);
		expect(fora.headers.get('content-range')).toBe(`bytes */${total}`);
	});

	it('foto fica pronta com grande e miniatura', async () => {
		const id = await enviar(principal, foto, 'foto');
		const fim = await esperarFim(principal, id);
		expect(fim).toMatchObject({ situacao: 'pronta', largura: 1200, altura: 800 });

		const grande = await baixar(principal, id, 'grande');
		expect(grande.headers.get('content-type')).toBe('image/jpeg');
		const bytesGrande = Buffer.from(await grande.arrayBuffer());
		expect(bytesGrande.includes('MARCADOR-SECRETO')).toBe(false);

		const miniatura = await baixar(principal, id, 'miniatura');
		expect(miniatura.headers.get('content-type')).toBe('image/webp');
		expect((await sharp(Buffer.from(await miniatura.arrayBuffer())).metadata()).width).toBe(480);

		expect((await baixar(principal, id, 'video')).status).toBe(404);
	});

	it('lista HLS disfarçada de vídeo é recusada e a quarentena fica vazia', async () => {
		const hls = Buffer.from('#EXTM3U\n#EXTINF:1,\nhttp://exemplo.invalid/a.ts\n#EXT-X-ENDLIST\n');
		const id = await enviar(principal, hls, 'video');
		const fim = await esperarFim(principal, id);
		expect(fim).toEqual({
			situacao: 'recusada',
			motivo: 'Este arquivo não é uma foto ou vídeo válido.'
		});
		expect(existsSync(join(principal.raiz, 'quarentena', id))).toBe(false);
	});

	it('foto declarada como vídeo é recusada', async () => {
		const id = await enviar(principal, foto, 'video');
		expect((await esperarFim(principal, id)).motivo).toBe(
			'Este arquivo não é uma foto ou vídeo válido.'
		);
	});

	it('vídeo acima da duração é recusado com O vídeo passa de 1 segundo.', async () => {
		const curto = await subir(join(pasta, 'curto'), { maxSegundosVideo: 1 });
		const id = await enviar(curto, videoComMarcas, 'video');
		expect(await esperarFim(curto, id)).toEqual({
			situacao: 'recusada',
			motivo: 'O vídeo passa de 1 segundo.'
		});
	});

	it('conversão que passa do tempo é recusada e o ffmpeg é parado', async () => {
		const lento = await subir(join(pasta, 'lento'), { tempoMaxMs: 1 });
		const id = await enviar(lento, videoComMarcas, 'video');
		expect(await esperarFim(lento, id)).toEqual({
			situacao: 'recusada',
			motivo: 'O vídeo demorou demais para ser preparado.'
		});
		expect(existsSync(join(lento.raiz, 'acervo', id, 'video.mp4'))).toBe(false);
	});

	it('concluir sem todas as partes dá 400', async () => {
		const id = randomUUID();
		await fetch(`${principal.base}/envios/${id}/partes/0`, {
			method: 'PUT',
			headers: COM_CHAVE,
			body: new Uint8Array(foto.subarray(0, 100))
		});
		const res = await fetch(`${principal.base}/envios/${id}/concluir`, {
			method: 'POST',
			headers: COM_CHAVE,
			body: JSON.stringify({ tipo: 'foto', partes: 2 })
		});
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ erro: 'falta_parte' });
	});

	it('id que não é UUID dá 400', async () => {
		const parte = await fetch(`${principal.base}/envios/nao-e-uuid/partes/0`, {
			method: 'PUT',
			headers: COM_CHAVE,
			body: 'x'
		});
		expect(parte.status).toBe(400);
		expect(
			(await fetch(`${principal.base}/midias/nao-e-uuid`, { headers: COM_CHAVE })).status
		).toBe(400);
		const numero = await fetch(`${principal.base}/envios/${randomUUID()}/partes/100`, {
			method: 'PUT',
			headers: COM_CHAVE,
			body: 'x'
		});
		expect(numero.status).toBe(400);
	});

	it('retoma a fila depois de reiniciar', async () => {
		const raiz = join(pasta, 'reinicio');
		const id = randomUUID();
		const quarentena = join(raiz, 'quarentena', id);
		await mkdir(quarentena, { recursive: true });
		await writeFile(join(quarentena, '0.parte'), foto);
		await writeFile(join(quarentena, 'pedido.json'), JSON.stringify({ tipo: 'foto', partes: 1 }));

		const novo = await subir(raiz);
		expect((await esperarFim(novo, id)).situacao).toBe('pronta');
	});

	it('DELETE apaga e a situação vira desconhecida', async () => {
		const id = await enviar(principal, foto, 'foto');
		expect((await esperarFim(principal, id)).situacao).toBe('pronta');
		const apagar = () =>
			fetch(`${principal.base}/midias/${id}`, { method: 'DELETE', headers: COM_CHAVE });
		expect((await apagar()).status).toBe(204);
		expect(await situacao(principal, id)).toEqual({ situacao: 'desconhecida' });
		expect((await apagar()).status).toBe(204);
		expect(existsSync(join(principal.raiz, 'acervo', id))).toBe(false);
	});
});
