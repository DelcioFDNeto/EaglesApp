/**
 * Imagens nos anexos do evento passam pelo serviço de mídias antes de ir para
 * o banco (sem EXIF nem localização); PDF segue como antes, sem depender dele.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import {
	configurarAmbienteMidias,
	limparAmbienteMidias,
	subirServicoMidias,
	type ServicoMidiasDeTeste
} from './helpers/midias';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	event as eventTable,
	eventAttachment,
	eventType,
	fileAsset
} from '../../src/lib/server/db/schema';
import * as anexosRoute from '../../src/routes/api/eventos/[id]/anexos/+server';

const MARCADOR = 'MARCADOR-SECRETO';
const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');

let ctx: BancoDeTeste;
let token: string;
let eventoId: string;
let servico: ServicoMidiasDeTeste;

async function imagemComMarcador(formato: 'jpeg' | 'webp'): Promise<Buffer> {
	return sharp({ create: { width: 64, height: 48, channels: 3, background: '#a91825' } })
		.withMetadata({ exif: { IFD0: { Copyright: MARCADOR } } })
		.toFormat(formato)
		.toBuffer();
}

async function anexar(filename: string, bytes: Uint8Array) {
	const res = await anexosRoute.POST({
		request: req('POST', `/api/eventos/${eventoId}/anexos`, token, {
			filename,
			dataBase64: Buffer.from(bytes).toString('base64')
		}),
		params: { id: eventoId },
		locals: {}
	} as never);
	return { status: res.status, corpo: await res.json() };
}

async function guardado(fileAssetId: string) {
	const [linha] = await ctx.db.select().from(fileAsset).where(eq(fileAsset.id, fileAssetId));
	return { ...linha!, bytes: Buffer.from(linha!.dataBase64, 'base64') };
}

async function quantosAnexos() {
	const linhas = await ctx.db
		.select({ id: eventAttachment.id })
		.from(eventAttachment)
		.where(eq(eventAttachment.eventId, eventoId));
	return linhas.length;
}

describe('imagens nos anexos do evento', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		({ token } = await criarPessoaComPapel(ctx, 'Líder Ciclano', 'ciclano@eagles.test', 'lider'));
		const [tipo] = await ctx.db
			.insert(eventType)
			.values({ teamId: ctx.teamId, name: 'PG (Pequeno Grupo)', slug: 'pg' })
			.returning({ id: eventType.id });
		const [evento] = await ctx.db
			.insert(eventTable)
			.values({
				teamId: ctx.teamId,
				eventTypeId: tipo!.id,
				title: 'PG na casa de Fulano',
				startsAt: new Date(Date.now() + 86_400_000)
			})
			.returning({ id: eventTable.id });
		eventoId = evento!.id;
		servico = await subirServicoMidias();
	});

	afterAll(async () => {
		limparAmbienteMidias();
		await servico?.fechar();
		await ctx?.fechar();
	});

	it('imagem anexada chega limpa', async () => {
		configurarAmbienteMidias(servico.url, servico.chave);
		const original = await imagemComMarcador('jpeg');
		expect(original.includes(MARCADOR)).toBe(true);

		const { status, corpo } = await anexar('mapa.jpeg', original);
		expect(status).toBe(201);
		expect(corpo.anexo.mimeType).toBe('image/jpeg');

		const salvo = await guardado(corpo.anexo.fileAssetId);
		expect(salvo.bytes.includes(MARCADOR)).toBe(false);
		expect(salvo.mimeType).toBe('image/jpeg');
		expect(salvo.sizeBytes).toBe(salvo.bytes.length);
		expect(corpo.anexo.sizeBytes).toBe(salvo.bytes.length);
		expect((await sharp(salvo.bytes).metadata()).width).toBe(64);
		// Já entra limpa: a rotina das fotos guardadas não lê de novo.
		expect(salvo.limpaEm).toBeInstanceOf(Date);
	});

	it('WebP vira JPEG e o nome troca de extensão', async () => {
		configurarAmbienteMidias(servico.url, servico.chave);
		const { status, corpo } = await anexar('mapa da chácara.webp', await imagemComMarcador('webp'));
		expect(status).toBe(201);
		expect(corpo.anexo.mimeType).toBe('image/jpeg');
		expect(corpo.anexo.filename).toBe('mapa da chácara.jpg');
		expect(corpo.anexo.titulo).toBe('mapa da chácara.jpg');
		expect((await guardado(corpo.anexo.fileAssetId)).bytes.includes(MARCADOR)).toBe(false);
	});

	it('PDF continua igual sem o serviço', async () => {
		limparAmbienteMidias();
		const { status, corpo } = await anexar('roteiro.pdf', PDF);
		expect(status).toBe(201);
		expect(corpo.anexo.mimeType).toBe('application/pdf');
		expect((await guardado(corpo.anexo.fileAssetId)).bytes).toEqual(Buffer.from(PDF));
	});

	it('sem o serviço configurado, imagem dá 503 com a mensagem', async () => {
		limparAmbienteMidias();
		const antes = await quantosAnexos();
		const { status, corpo } = await anexar('mapa.jpeg', await imagemComMarcador('jpeg'));
		expect(status).toBe(503);
		expect(corpo.erro).toBe('Fotos e vídeos ainda não estão configurados no servidor.');
		expect(await quantosAnexos()).toBe(antes);
	});

	it('serviço fora do ar dá 503 com a mensagem de tentar de novo', async () => {
		const fora = await subirServicoMidias();
		await fora.fechar();
		configurarAmbienteMidias(fora.url, fora.chave);
		const antes = await quantosAnexos();
		const { status, corpo } = await anexar('mapa.jpeg', await imagemComMarcador('jpeg'));
		expect(status).toBe(503);
		expect(corpo.erro).toBe(
			'Não foi possível preparar a imagem agora. Tente de novo em alguns minutos.'
		);
		expect(await quantosAnexos()).toBe(antes);
	});

	it('imagem que o serviço recusa dá 400 com a mensagem dele', async () => {
		configurarAmbienteMidias(servico.url, servico.chave);
		// Começa como JPEG (passa na checagem da API), mas não é uma imagem de verdade.
		const quebrada = new Uint8Array([
			0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9
		]);
		const { status, corpo } = await anexar('quebrada.jpg', quebrada);
		expect(status).toBe(400);
		expect(corpo.erro).toBe('Este arquivo não é uma foto ou vídeo válido.');
	});
});
