/**
 * Tipo do arquivo pelos primeiros bytes. Nunca pelo nome nem pelo que o
 * navegador diz: é o primeiro filtro antes de abrir o arquivo com sharp ou
 * ffmpeg (listas HLS, ffconcat e texto ficam de fora aqui).
 */
export type TipoDetectado = 'jpeg' | 'png' | 'webp' | 'heif' | 'video-iso' | 'matroska';

/** Marcas `ftyp` de imagem (HEIC, HEIF, AVIF): não são vídeo nem foto aceita. */
const MARCAS_HEIF = new Set([
	'heic',
	'heix',
	'heim',
	'heis',
	'hevc',
	'hevx',
	'mif1',
	'msf1',
	'avif',
	'avis'
]);

const comeca = (bytes: Uint8Array, assinatura: number[], deslocamento = 0) =>
	bytes.length >= deslocamento + assinatura.length &&
	assinatura.every((b, i) => bytes[deslocamento + i] === b);

const ascii = (bytes: Uint8Array, inicio: number, fim: number) =>
	String.fromCharCode(...bytes.subarray(inicio, fim));

export function detectarTipo(bytes: Uint8Array): TipoDetectado | null {
	if (comeca(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
	if (comeca(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
	if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') {
		return 'webp';
	}
	if (bytes.length >= 12 && ascii(bytes, 4, 8) === 'ftyp') {
		return MARCAS_HEIF.has(ascii(bytes, 8, 12)) ? 'heif' : 'video-iso';
	}
	if (comeca(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return 'matroska';
	return null;
}
