import { and, asc, eq, inArray, isNull, like } from 'drizzle-orm';
import type { Database } from '$server/db';
import { fileAsset } from '$server/db/schema';
import {
	ArquivoRecusado,
	MidiasForaDoAr,
	MidiasNaoConfiguradas,
	clienteMidias,
	trocarExtensao
} from '$server/midias/cliente';
import { ladoMaiorDoDocumento } from '$shared/midias';
import { comprimirParaWebP, medirImagem } from './comprimir-webp';
import { MAX_BYTES, sanitizarNomeArquivo } from './validacao';

/** Quando a foto não abre, seja no serviço de mídias ou na API. */
export const FOTO_NAO_ABRE =
	'Não foi possível abrir esta foto. Tire outra ou escolha um arquivo diferente.';

export type FotoLimpa = {
	bytes: Uint8Array;
	mime: 'image/jpeg' | 'image/png' | 'image/webp';
};

/** Refaz a foto no serviço de mídias, isolado. `null`: ele está desligado ou fora do ar. */
async function limparNoServico(bytes: Uint8Array): Promise<FotoLimpa | null> {
	try {
		return await clienteMidias().limparImagem(bytes, 'anexo');
	} catch (e) {
		// A frase do serviço fala de vídeo, que não se manda num comprovante.
		if (e instanceof ArquivoRecusado) throw new ArquivoRecusado(e.codigo, FOTO_NAO_ABRE);
		if (e instanceof MidiasForaDoAr) console.error('[midias]', e.message, e.cause ?? '');
		else if (!(e instanceof MidiasNaoConfiguradas)) throw e;
		return null;
	}
}

/** Refaz a foto na própria API, com o lado maior em até `larguraMaxima`. */
export async function limparNaApi(
	bytes: Uint8Array,
	opcoes: { larguraMaxima: number; qualidade?: number; esforco?: number }
): Promise<FotoLimpa> {
	const refeita = await comprimirParaWebP({ bytes, ...opcoes });
	if (!refeita.ok) throw new ArquivoRecusado('nao_abre', FOTO_NAO_ABRE);
	return { bytes: refeita.bytes, mime: refeita.mimeType };
}

/**
 * Refaz a foto de um documento (comprovante, termo assinado) sem os dados que o celular põe
 * nela: lugar, data, aparelho. Quem faz é o serviço de mídias; desligado ou fora do ar, a
 * própria API, para o envio não parar. Foto que não abre → `ArquivoRecusado`.
 */
export async function limparFoto(bytes: Uint8Array): Promise<FotoLimpa> {
	const doServico = await limparNoServico(bytes);
	if (doServico) return doServico;
	const medidas = await medirImagem(bytes);
	if (!medidas) throw new ArquivoRecusado('nao_abre', FOTO_NAO_ABRE);
	let larguraMaxima = ladoMaiorDoDocumento(medidas.largura, medidas.altura);
	for (;;) {
		// Esforço baixo: no máximo, uma foto de 12 MP deixaria a pessoa esperando vários segundos.
		const limpa = await limparNaApi(bytes, { larguraMaxima, qualidade: 80, esforco: 2 });
		if (limpa.bytes.byteLength <= MAX_BYTES) return limpa;
		// Não coube no banco: diminui de lado até caber.
		larguraMaxima = Math.floor(larguraMaxima * 0.75);
	}
}

/**
 * As marcas que JPEG, PNG e WebP põem antes dos dados que vão junto da imagem: EXIF (onde o
 * celular escreve o lugar, a data e o aparelho), XMP, IPTC e os textos do PNG.
 */
const MARCAS = [
	'Exif\0\0',
	'EXIF',
	'eXIf',
	'http://ns.adobe.com/',
	'XMP ',
	'Photoshop 3.0\0',
	'iTXt',
	'tEXt',
	'zTXt'
].map((marca) => Buffer.from(marca, 'latin1'));

/**
 * A foto leva dados escondidos? Procura as marcas nos bytes, sem abrir a imagem. Uma marca por
 * acaso, no meio do desenho, só faz refazer a foto à toa.
 */
export function temDadosEscondidos(foto: Uint8Array): boolean {
	const bytes = Buffer.from(foto.buffer, foto.byteOffset, foto.byteLength);
	return MARCAS.some((marca) => bytes.includes(marca));
}

/** Onde as fotos eram guardadas como chegavam; as de perfil e do Hall já eram refeitas. */
const ESCOPOS_SEM_LIMPEZA = ['comprovante', 'consentimento', 'evento_anexo'];

/**
 * Limpa as fotos guardadas antes de a limpeza existir, no mesmo endereço. Só muda a que tem
 * dados escondidos; a que não abre fica como está. Imagem de anexo só o serviço de mídias abre
 * (E-17): sem ele, espera a próxima rodada. Pode rodar quantas vezes for.
 */
export async function limparFotosGuardadas(
	banco: Database
): Promise<{ limpas: number; naoAbriram: number; esperando: number }> {
	const resultado = { limpas: 0, naoAbriram: 0, esperando: 0 };
	const pendentes = await banco
		.select({ id: fileAsset.id })
		.from(fileAsset)
		.where(
			and(
				inArray(fileAsset.scope, ESCOPOS_SEM_LIMPEZA),
				like(fileAsset.mimeType, 'image/%'),
				isNull(fileAsset.limpaEm)
			)
		)
		.orderBy(asc(fileAsset.createdAt));

	// Uma por vez: cada foto pode ter 3 MB.
	for (const { id } of pendentes) {
		const aindaPendente = and(eq(fileAsset.id, id), isNull(fileAsset.limpaEm));
		const [foto] = await banco
			.select({
				scope: fileAsset.scope,
				filename: fileAsset.filename,
				dataBase64: fileAsset.dataBase64
			})
			.from(fileAsset)
			.where(aindaPendente)
			.limit(1);
		if (!foto) continue;

		const bytes = Buffer.from(foto.dataBase64, 'base64');
		if (!temDadosEscondidos(bytes)) {
			await banco.update(fileAsset).set({ limpaEm: new Date() }).where(aindaPendente);
			continue;
		}
		try {
			const limpa =
				foto.scope === 'evento_anexo' ? await limparNoServico(bytes) : await limparFoto(bytes);
			if (!limpa) {
				resultado.esperando++;
				continue;
			}
			const trocadas = await banco
				.update(fileAsset)
				.set({
					filename: sanitizarNomeArquivo(trocarExtensao(foto.filename, limpa.mime), limpa.mime),
					mimeType: limpa.mime,
					sizeBytes: limpa.bytes.byteLength,
					dataBase64: Buffer.from(limpa.bytes).toString('base64'),
					limpaEm: new Date()
				})
				.where(aindaPendente)
				.returning({ id: fileAsset.id });
			resultado.limpas += trocadas.length;
		} catch (e) {
			if (!(e instanceof ArquivoRecusado)) throw e;
			resultado.naoAbriram++;
		}
	}
	return resultado;
}
