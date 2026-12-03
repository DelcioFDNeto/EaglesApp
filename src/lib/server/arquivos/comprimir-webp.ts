import sharp from 'sharp';

/**
 * Comprime uma imagem para WebP, reduzindo o tamanho sem perda perceptível
 * de qualidade. Usado para fotos de perfil (economia de banda e armazenamento
 * em base64 no banco).
 *
 * @param bytes - bytes da imagem original (JPEG, PNG ou WebP)
 * @param qualidade - qualidade do WebP (0–100), padrão 85
 * @param larguraMaxima - largura máxima em px (redimensiona se exceder), padrão 800
 * @returns { ok: true; bytes; mimeType: 'image/webp'; sizeBytes; nomeOriginal } ou { ok: false; erro }
 */
export async function comprimirParaWebP(params: {
	bytes: Uint8Array;
	qualidade?: number;
	larguraMaxima?: number;
}): Promise<
	| { ok: true; bytes: Uint8Array; mimeType: 'image/webp'; sizeBytes: number; nomeOriginal: string }
	| { ok: false; erro: string }
> {
	const { bytes, qualidade = 85, larguraMaxima = 800 } = params;

	try {
		const imagem = sharp(bytes);

		// Obtém metadados para saber se já é WebP e as dimensões atuais
		const meta = await imagem.metadata();

		// Se já é WebP, de pé e dentro dos limites, não comprime novamente
		// (evita perda acumulativa de qualidade)
		if (
			meta.format === 'webp' &&
			(meta.width ?? 0) <= larguraMaxima &&
			(meta.orientation ?? 1) === 1
		) {
			const tamanhoAtual = bytes.length;
			if (tamanhoAtual <= 3 * 1024 * 1024) {
				return {
					ok: true,
					bytes,
					mimeType: 'image/webp',
					sizeBytes: tamanhoAtual,
					nomeOriginal: 'webp'
				};
			}
		}

		// O WebP sai sem metadados: sem girar aqui, a foto tirada com o celular
		// em pé ficaria deitada para sempre.
		let pipeline = imagem.autoOrient().resize(larguraMaxima, larguraMaxima, {
			fit: 'inside',
			withoutEnlargement: true
		});

		pipeline = pipeline.webp({ quality: qualidade, effort: 6 });

		const resultado = await pipeline.toBuffer();

		return {
			ok: true,
			bytes: new Uint8Array(resultado),
			mimeType: 'image/webp',
			sizeBytes: resultado.length,
			nomeOriginal: meta.format ?? 'imagem'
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
