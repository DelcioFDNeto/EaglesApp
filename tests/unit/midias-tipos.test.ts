import { describe, expect, it } from 'vitest';
import { detectarTipo } from '../../src/midias/tipos';
import {
	CONTENT_TYPE_DA_VARIANTE,
	formatarLimite,
	ladoMaiorDoDocumento,
	variantesDe
} from '../../src/lib/shared/midias';

const bytes = (...partes: Array<string | number[]>) =>
	new Uint8Array(
		Buffer.concat(
			partes.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p)))
		)
	);

/** Caixa `ftyp` mínima de um arquivo ISO (MP4, MOV, HEIC…) com a marca dada. */
const ftyp = (marca: string) => bytes([0, 0, 0, 0x18], 'ftyp', marca, [0, 0, 0, 0], 'isom', 'mp42');

describe('detectarTipo', () => {
	it('reconhece JPEG, PNG e WebP pelos primeiros bytes', () => {
		expect(detectarTipo(bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]))).toBe('jpeg');
		expect(detectarTipo(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toBe('png');
		expect(detectarTipo(bytes('RIFF', [0x24, 0, 0, 0], 'WEBPVP8 '))).toBe('webp');
	});

	it('vídeo ISO (MP4 e MOV) vira video-iso', () => {
		expect(detectarTipo(ftyp('isom'))).toBe('video-iso');
		expect(detectarTipo(ftyp('qt  '))).toBe('video-iso');
	});

	it('HEIC, HEIF e AVIF viram heif', () => {
		expect(detectarTipo(ftyp('heic'))).toBe('heif');
		expect(detectarTipo(ftyp('mif1'))).toBe('heif');
		expect(detectarTipo(ftyp('avif'))).toBe('heif');
	});

	it('EBML (MKV e WebM) vira matroska', () => {
		expect(detectarTipo(bytes([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]))).toBe('matroska');
	});

	it('lista HLS, ffconcat, texto e vazio não são mídia', () => {
		expect(detectarTipo(bytes('#EXTM3U\n#EXT-X-VERSION:3\n'))).toBeNull();
		expect(detectarTipo(bytes('ffconcat version 1.0\nfile /etc/passwd\n'))).toBeNull();
		expect(detectarTipo(bytes('olá, isto é só texto'))).toBeNull();
		expect(detectarTipo(new Uint8Array())).toBeNull();
	});
});

describe('formatarLimite', () => {
	it('fala em minutos quando é minuto cheio e em segundos no resto', () => {
		expect(formatarLimite(180)).toBe('3 minutos');
		expect(formatarLimite(60)).toBe('1 minuto');
		expect(formatarLimite(40)).toBe('40 segundos');
		expect(formatarLimite(1)).toBe('1 segundo');
	});
});

describe('lado maior da foto de um documento', () => {
	it.each([
		['foto de 12 MP', 4032, 3024, 4032],
		['foto de 48 MP', 8000, 6000, 4096],
		['captura de tela', 1080, 2400, 2400],
		['captura com rolagem', 1080, 10_000, 10_000],
		['a mesma, deitada', 10_000, 1080, 10_000],
		['comprida e larga: encolhe até o lado menor ter 2048 px', 3000, 12_000, 8192],
		['mais comprida do que o WebP guarda', 1080, 20_000, 16_383]
	])('%s (%i × %i) fica com %i', (_nome, largura, altura, lado) => {
		expect(ladoMaiorDoDocumento(largura, altura)).toBe(lado);
	});
});

describe('variantes', () => {
	it('foto tem grande e miniatura; vídeo tem vídeo e capa, cada uma com o seu tipo', () => {
		expect(variantesDe('foto')).toEqual(['grande', 'miniatura']);
		expect(variantesDe('video')).toEqual(['video', 'capa']);
		expect(CONTENT_TYPE_DA_VARIANTE).toEqual({
			grande: 'image/jpeg',
			miniatura: 'image/webp',
			video: 'video/mp4',
			capa: 'image/webp'
		});
	});
});
