import sharp, { type Sharp, type SharpOptions } from 'sharp';
import { ladoMaiorDoDocumento } from '../lib/shared/midias';
import { Recusa } from './recusa';
import { detectarTipo } from './tipos';

/**
 * Leitura com limite de pixels (bomba de descompressão) e falha em erro de
 * decodificação. A saída nunca leva metadados: sem `withMetadata`, o sharp
 * descarta EXIF (GPS, aparelho), XMP, IPTC e perfis; a rotação é aplicada antes.
 */
const LEITURA: SharpOptions = { limitInputPixels: 50_000_000, failOn: 'error' };

/** Resultado de `limparImagem` até 3 MB, como os anexos do app. */
const MAX_BYTES_LIMPA = 3 * 1024 * 1024;
const LADO_MAX = { arte: 2048, retrato: 800 } as const;
const QUALIDADES_JPEG = [90, 80, 70, 60];
const QUALIDADE_MINIMA = 60;
/** Depois das qualidades, o lado diminui para 85% por vez até caber. */
const FATOR_LADO = 0.85;
const LADO_MINIMO = 64;

const GRANDE_LADO = 2048;
const GRANDE_QUALIDADE = 85;
const MINIATURA_LADO = 480;

const BRANCO = { r: 255, g: 255, b: 255 };

export type ImagemLimpa = {
	bytes: Buffer;
	mime: 'image/jpeg' | 'image/png';
	largura: number;
	altura: number;
};

/** Só JPEG, PNG e WebP pelos bytes; HEIC/AVIF têm mensagem própria. */
function exigirImagem(bytes: Buffer): 'jpeg' | 'png' | 'webp' {
	const tipo = detectarTipo(bytes);
	if (tipo === 'jpeg' || tipo === 'png' || tipo === 'webp') return tipo;
	if (tipo === 'heif') throw new Recusa('formato');
	throw new Recusa('nao_e_midia');
}

/** Erro do sharp ao abrir o arquivo vira recusa; recusa passa adiante. */
async function abrindo<T>(tarefa: () => Promise<T>): Promise<T> {
	try {
		return await tarefa();
	} catch (e) {
		if (e instanceof Recusa) throw e;
		throw new Recusa('nao_e_midia');
	}
}

function reduzida(bytes: Buffer, lado: number): Sharp {
	return sharp(bytes, LEITURA)
		.rotate()
		.resize({ width: lado, height: lado, fit: 'inside', withoutEnlargement: true });
}

/**
 * Imagem limpa para a arte do convite (até 2048 px), para anexo, comprovante ou termo
 * (`anexo`, ver `ladoMaiorDoDocumento`) ou para a foto de quem não tem cadastro no Eagles
 * Awards (`retrato`, até 800 px), em até 3 MB. PNG continua PNG; JPEG e WebP viram JPEG, com a
 * transparência sobre branco. Para caber: qualidade 90 → 80 → 70 → 60 e
 * depois 85% do lado por vez. Bytes colados depois da imagem não passam.
 */
export async function limparImagem(
	bytes: Buffer,
	destino: 'anexo' | keyof typeof LADO_MAX
): Promise<ImagemLimpa> {
	const tipo = exigirImagem(bytes);
	return abrindo(async () => {
		const { width, height } = await sharp(bytes, LEITURA).metadata();
		let lado =
			destino === 'anexo'
				? ladoMaiorDoDocumento(width, height)
				: Math.min(LADO_MAX[destino], Math.max(width, height));
		const png = tipo === 'png';
		let qualidades = png ? [0] : QUALIDADES_JPEG;

		for (;;) {
			for (const qualidade of qualidades) {
				const pipeline = reduzida(bytes, lado);
				const { data, info } = await (
					png
						? pipeline.png()
						: pipeline.flatten({ background: BRANCO }).jpeg({ quality: qualidade })
				).toBuffer({ resolveWithObject: true });
				if (data.length <= MAX_BYTES_LIMPA) {
					return {
						bytes: data,
						mime: png ? 'image/png' : 'image/jpeg',
						largura: info.width,
						altura: info.height
					};
				}
			}
			const proximo = Math.floor(lado * FATOR_LADO);
			if (proximo < LADO_MINIMO) throw new Recusa('falhou');
			lado = proximo;
			qualidades = png ? [0] : [QUALIDADE_MINIMA];
		}
	});
}

/**
 * Foto da galeria: `grande` em JPEG qualidade 85 até 2048 px e `miniatura`
 * em WebP de até 480 px, ambas sem metadados e já na posição certa.
 */
export async function processarFoto(
	bytes: Buffer
): Promise<{ grande: Buffer; miniatura: Buffer; largura: number; altura: number }> {
	exigirImagem(bytes);
	return abrindo(async () => {
		const [grande, miniatura] = await Promise.all([
			reduzida(bytes, GRANDE_LADO)
				.flatten({ background: BRANCO })
				.jpeg({ quality: GRANDE_QUALIDADE })
				.toBuffer({ resolveWithObject: true }),
			reduzida(bytes, MINIATURA_LADO).webp().toBuffer()
		]);
		return {
			grande: grande.data,
			miniatura,
			largura: grande.info.width,
			altura: grande.info.height
		};
	});
}
