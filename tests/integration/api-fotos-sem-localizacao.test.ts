/**
 * Toda foto que entra por /api/arquivos perde o lugar, a data e o aparelho antes de ir para o
 * banco. Comprovante e termo assinado: no serviço de mídias ou, com ele desligado ou fora do
 * ar, na própria API. Perfil e Hall: na API. PDF segue como veio.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { fotoComDefeitoTolerado, fotoDoCelular, lerFoto } from './helpers/foto-do-celular';
import {
	configurarAmbienteMidias,
	limparAmbienteMidias,
	subirServicoMidias,
	type ServicoMidiasDeTeste
} from './helpers/midias';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { fileAsset } from '../../src/lib/server/db/schema';
import { MAX_BYTES } from '../../src/lib/server/arquivos/validacao';
import * as arquivosRoute from '../../src/routes/api/arquivos/+server';

const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const NAO_ABRE = 'Não foi possível abrir esta foto. Tire outra ou escolha um arquivo diferente.';
/** Começa como JPEG (passa na conferência do tipo), mas não é uma imagem de verdade. */
const QUEBRADA = new Uint8Array([
	0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9
]);

let ctx: BancoDeTeste;
let token: string;
let servico: ServicoMidiasDeTeste;

async function enviar(scope: string, filename: string, bytes: Uint8Array) {
	const res = await arquivosRoute.POST({
		request: req('POST', '/api/arquivos', token, {
			scope,
			filename,
			dataBase64: Buffer.from(bytes).toString('base64')
		}),
		locals: {}
	} as never);
	return { status: res.status, corpo: await res.json() };
}

async function guardado(id: string) {
	const [linha] = await ctx.db.select().from(fileAsset).where(eq(fileAsset.id, id));
	return { ...linha!, bytes: Buffer.from(linha!.dataBase64, 'base64') };
}

async function quantosArquivos() {
	return (await ctx.db.select({ id: fileAsset.id }).from(fileAsset)).length;
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	({ token } = await criarPessoaComPapel(ctx, 'Líder Ciclano', 'ciclano@eagles.test', 'lider'));
	servico = await subirServicoMidias();
}, 60_000);

afterAll(async () => {
	limparAmbienteMidias();
	await servico?.fechar();
	await ctx?.fechar();
});

describe.each(['comprovante', 'consentimento'])('foto nova de %s', (scope) => {
	it('pelo serviço de mídias, sai em pé e sem os dados do celular', async () => {
		configurarAmbienteMidias(servico.url, servico.chave);
		const original = await fotoDoCelular();
		expect((await lerFoto(original)).dadosEscondidos).toBe(true);

		const { status, corpo } = await enviar(scope, 'papel.jpeg', original);
		expect(status).toBe(201);
		const salvo = await guardado(corpo.arquivo.id);
		expect(await lerFoto(salvo.bytes)).toEqual({
			formato: 'jpeg',
			largura: 48,
			altura: 64,
			dadosEscondidos: false
		});
		expect(salvo.limpaEm).toBeInstanceOf(Date);
		// A resposta descreve o que ficou guardado, e não o que chegou.
		expect(corpo.arquivo).toMatchObject({
			filename: 'papel.jpg',
			mimeType: 'image/jpeg',
			sizeBytes: salvo.bytes.length
		});
		expect(salvo).toMatchObject({
			filename: 'papel.jpg',
			mimeType: 'image/jpeg',
			sizeBytes: salvo.bytes.length
		});
	});

	it('com o serviço desligado, a própria API limpa e o envio segue', async () => {
		limparAmbienteMidias();
		const { status, corpo } = await enviar(scope, 'papel.jpeg', await fotoDoCelular());
		expect(status).toBe(201);
		const salvo = await guardado(corpo.arquivo.id);
		expect(await lerFoto(salvo.bytes)).toEqual({
			formato: 'webp',
			largura: 48,
			altura: 64,
			dadosEscondidos: false
		});
		expect(salvo).toMatchObject({ filename: 'papel.webp', mimeType: 'image/webp' });
		expect(salvo.limpaEm).toBeInstanceOf(Date);
	});

	it('com o serviço fora do ar, a própria API limpa e avisa no log', async () => {
		const fora = await subirServicoMidias();
		await fora.fechar();
		configurarAmbienteMidias(fora.url, fora.chave);
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		try {
			const { status, corpo } = await enviar(scope, 'papel.png', await fotoDoCelular('png'));
			expect(status).toBe(201);
			const { dadosEscondidos } = await lerFoto((await guardado(corpo.arquivo.id)).bytes);
			expect(dadosEscondidos).toBe(false);
			expect(log).toHaveBeenCalledWith('[midias]', expect.any(String), expect.anything());
		} finally {
			log.mockRestore();
		}
	});

	it.each([
		['pelo serviço', true],
		['pela API', false]
	])('a que não abre é recusada %s, e nada é guardado', async (_quem, comServico) => {
		if (comServico) configurarAmbienteMidias(servico.url, servico.chave);
		else limparAmbienteMidias();
		const antes = await quantosArquivos();
		const { status, corpo } = await enviar(scope, 'papel.jpg', QUEBRADA);
		expect(status).toBe(400);
		expect(corpo.erro).toBe(NAO_ABRE);
		expect(await quantosArquivos()).toBe(antes);
	});

	it.each([
		['pelo serviço', true],
		['pela API', false]
	])('captura de tela comprida mantém a largura %s', async (_quem, comServico) => {
		if (comServico) configurarAmbienteMidias(servico.url, servico.chave);
		else limparAmbienteMidias();
		const captura = await sharp({
			create: { width: 1080, height: 9000, channels: 3, background: '#fff' }
		})
			.png()
			.toBuffer();
		const { status, corpo } = await enviar(scope, 'compra.png', captura);
		expect(status).toBe(201);
		const { largura, altura } = await lerFoto((await guardado(corpo.arquivo.id)).bytes);
		expect([largura, altura]).toEqual([1080, 9000]);
	});

	it('PDF continua como veio', async () => {
		limparAmbienteMidias();
		const { status, corpo } = await enviar(scope, 'papel.pdf', PDF);
		expect(status).toBe(201);
		const salvo = await guardado(corpo.arquivo.id);
		expect(salvo.bytes).toEqual(Buffer.from(PDF));
		expect(salvo).toMatchObject({ filename: 'papel.pdf', limpaEm: null });
	});
});

describe.each(['perfil_foto', 'trofeu_arte', 'trofeu_foto'])('foto nova de %s', (scope) => {
	it.each(['jpeg', 'png', 'webp'] as const)(
		'%s pequeno também é refeito, sem os dados do celular',
		async (formato) => {
			const original = await fotoDoCelular(formato, 'deitada');
			const { status, corpo } = await enviar(scope, `foto.${formato}`, original);
			expect(status).toBe(201);
			const salvo = await guardado(corpo.arquivo.id);
			expect(await lerFoto(salvo.bytes)).toEqual({
				formato: 'webp',
				largura: 64,
				altura: 48,
				dadosEscondidos: false
			});
			expect(salvo).toMatchObject({ filename: 'foto.webp', mimeType: 'image/webp' });
			expect(salvo.limpaEm).toBeInstanceOf(Date);
		}
	);

	it('a que não abre é recusada, e nada é guardado', async () => {
		const antes = await quantosArquivos();
		const { status, corpo } = await enviar(scope, 'foto.jpg', QUEBRADA);
		expect(status).toBe(400);
		expect(corpo.erro).toBe(NAO_ABRE);
		expect(await quantosArquivos()).toBe(antes);
	});
});

it.each([
	['perfil_foto', 'na API', false],
	['comprovante', 'na API', false],
	['comprovante', 'no serviço', true]
])(
	'%s: foto com defeito que os programas toleram é aceita %s',
	async (scope, _onde, comServico) => {
		if (comServico) configurarAmbienteMidias(servico.url, servico.chave);
		else limparAmbienteMidias();
		const { status, corpo } = await enviar(scope, 'foto.jpg', await fotoComDefeitoTolerado());
		expect(status).toBe(201);
		expect(await lerFoto((await guardado(corpo.arquivo.id)).bytes)).toMatchObject({
			largura: 48,
			altura: 64,
			dadosEscondidos: false
		});
	}
);

it('anexo de evento não entra por aqui: a imagem dele só é aberta pelo serviço de mídias', async () => {
	const antes = await quantosArquivos();
	const { status, corpo } = await enviar('evento_anexo', 'mapa.jpg', await fotoDoCelular());
	expect(status).toBe(400);
	expect(corpo.erro).toBe('O anexo se envia na página do evento.');
	expect(await quantosArquivos()).toBe(antes);
});

describe('com a API de reserva', () => {
	beforeEach(limparAmbienteMidias);

	it('a foto cheia de detalhes diminui de lado até caber no limite do banco', async () => {
		const detalhada = await sharp({
			create: {
				width: 3200,
				height: 2400,
				channels: 3,
				background: '#808080',
				noise: { type: 'gaussian', mean: 128, sigma: 60 }
			}
		})
			.jpeg({ quality: 40 })
			.toBuffer();
		const { status, corpo } = await enviar('comprovante', 'detalhada.jpg', detalhada);
		expect(status).toBe(201);
		expect(corpo.arquivo.sizeBytes).toBeLessThanOrEqual(MAX_BYTES);
		expect((await lerFoto((await guardado(corpo.arquivo.id)).bytes)).largura).toBe(2400);
	}, 60_000);

	it('a imagem pequena no arquivo e enorme ao abrir é recusada', async () => {
		const enorme = await sharp({
			create: { width: 9000, height: 9000, channels: 3, background: '#fff' }
		})
			.png()
			.toBuffer();
		expect(enorme.length).toBeLessThan(MAX_BYTES);
		expect((await enviar('comprovante', 'enorme.png', enorme)).status).toBe(400);
	}, 60_000);
});
