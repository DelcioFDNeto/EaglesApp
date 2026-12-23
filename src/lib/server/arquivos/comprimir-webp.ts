import sharp, { type SharpOptions } from 'sharp';

/**
 * As mesmas regras do serviço de mídias: um arquivo pequeno pode abrir enorme, e um aviso do
 * JPEG que os programas toleram não impede de abrir a foto.
 */
const LEITURA: SharpOptions = { limitInputPixels: 50_000_000, failOn: 'error' };

/** As medidas da imagem, ou `null` quando ela não abre. */
export async function medirImagem(
	bytes: Uint8Array
): Promise<{ largura: number; altura: number } | null> {
	try {
		const { width, height } = await sharp(bytes, LEITURA).metadata();
		return { largura: width, altura: height };
	} catch {
		return null;
	}
}

/**
 * Refaz uma imagem em WebP, menor e sem os dados que o celular põe nela (lugar, data,
 * aparelho). Refaz sempre, mesmo a que já é um WebP pequeno: os dados iriam junto.
 *
 * @param bytes - bytes da imagem original (JPEG, PNG ou WebP)
 * @param qualidade - qualidade do WebP (0–100), padrão 85
 * @param larguraMaxima - lado maior em px (redimensiona se exceder), padrão 800
 * @param esforco - quanto o WebP se esforça para ficar menor (0–6), padrão 6, o mais lento
 * @returns { ok: true; bytes; mimeType: 'image/webp'; sizeBytes } ou { ok: false; erro }
 */
export async function comprimirParaWebP(params: {
	bytes: Uint8Array;
	qualidade?: number;
	larguraMaxima?: number;
	esforco?: number;
}): Promise<
	| { ok: true; bytes: Uint8Array; mimeType: 'image/webp'; sizeBytes: number }
	| { ok: false; erro: string }
> {
	const { bytes, qualidade = 85, larguraMaxima = 800, esforco = 6 } = params;

	try {
		const resultado = await sharp(bytes, LEITURA)
			// O WebP sai sem metadados: sem girar aqui, a foto tirada com o celular
			// em pé ficaria deitada para sempre.
			.autoOrient()
			.resize(larguraMaxima, larguraMaxima, { fit: 'inside', withoutEnlargement: true })
			.webp({ quality: qualidade, effort: esforco })
			.toBuffer();

		return {
			ok: true,
			bytes: new Uint8Array(resultado),
			mimeType: 'image/webp',
			sizeBytes: resultado.length
		};
	} catch (erro) {
		return {
			ok: false,
			erro: erro instanceof Error ? erro.message : 'Falha ao comprimir imagem.'
		};
	}
}

/**
 * Verifica se um buffer de bytes é uma imagem (JPEG, PNG ou WebP).
 */
export function ehImagem(bytes: Uint8Array): boolean {
	if (bytes.length < 3) return false;

	// JPEG: FF D8 FF
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;

	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if (
		bytes.length >= 8 &&
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47 &&
		bytes[4] === 0x0d &&
		bytes[5] === 0x0a &&
		bytes[6] === 0x1a &&
		bytes[7] === 0x0a
	)
		return true;

	// WebP: RIFF + WEBP
	if (
		bytes.length >= 12 &&
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	)
		return true;

	return false;
}
