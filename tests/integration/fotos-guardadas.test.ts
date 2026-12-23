/**
 * Comprovantes, termos e imagens de anexos guardados antes de 22/12/2026 levam os dados do
 * celular. A rotina periódica limpa essas fotos sem mudar o endereço delas.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { fotoDoCelular, lerFoto } from './helpers/foto-do-celular';
import {
	configurarAmbienteMidias,
	limparAmbienteMidias,
	subirServicoMidias,
	type ServicoMidiasDeTeste
} from './helpers/midias';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { fileAsset } from '../../src/lib/server/db/schema';
import { limparFotosGuardadas } from '../../src/lib/server/arquivos/limpar-foto';
import { iniciarManutencao, pararManutencao } from '../../src/lib/server/manutencao';
import * as arquivoRoute from '../../src/routes/api/arquivos/[id]/+server';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const LIMPA_EM_PE = { largura: 48, altura: 64, dadosEscondidos: false };

let ctx: BancoDeTeste;
let token: string;
let personId: string;
let servico: ServicoMidiasDeTeste;

/** Guarda o arquivo como a versão antiga guardava: do jeito que chegou. */
async function guardarComoAntes(
	scope: string,
	filename: string,
	bytes: Buffer,
	mimeType = 'image/jpeg'
): Promise<string> {
	const [linha] = await ctx.db
		.insert(fileAsset)
		.values({
			teamId: ctx.teamId,
			scope,
			filename,
			mimeType,
			sizeBytes: bytes.length,
			dataBase64: bytes.toString('base64'),
			uploadedByPersonId: personId
		})
		.returning({ id: fileAsset.id });
	return linha!.id;
}

async function guardado(id: string) {
	const [linha] = await ctx.db.select().from(fileAsset).where(eq(fileAsset.id, id));
	return { ...linha!, bytes: Buffer.from(linha!.dataBase64, 'base64') };
}

describe('fotos já guardadas', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
		const lider = await criarPessoaComPapel(ctx, 'Líder Ciclano', 'ciclano@eagles.test', 'lider');
		({ token, id: personId } = lider);
		servico = await subirServicoMidias();
	}, 60_000);

	beforeEach(async () => {
		await ctx.db.delete(fileAsset);
		configurarAmbienteMidias(servico.url, servico.chave);
	});

	afterAll(async () => {
		limparAmbienteMidias();
		await servico?.fechar();
		await ctx?.fechar();
	});

	it('limpa comprovante, termo e imagem de anexo, no mesmo endereço', async () => {
		const ids = await Promise.all([
			guardarComoAntes('comprovante', 'recibo.jpeg', await fotoDoCelular()),
			guardarComoAntes('consentimento', 'termo.png', await fotoDoCelular('png'), 'image/png'),
			guardarComoAntes('evento_anexo', 'mapa.webp', await fotoDoCelular('webp'), 'image/webp')
		]);

		expect(await limparFotosGuardadas(ctx.db)).toEqual({ limpas: 3, naoAbriram: 0, esperando: 0 });

		const [recibo, termo, mapa] = await Promise.all(ids.map(guardado));
		for (const [foto, filename, mimeType, formato] of [
			[recibo!, 'recibo.jpg', 'image/jpeg', 'jpeg'],
			[termo!, 'termo.png', 'image/png', 'png'],
			[mapa!, 'mapa.jpg', 'image/jpeg', 'jpeg']
		] as const) {
			expect(await lerFoto(foto.bytes)).toEqual({ formato, ...LIMPA_EM_PE });
			expect(foto).toMatchObject({ filename, mimeType, sizeBytes: foto.bytes.length });
			expect(foto.limpaEm).toBeInstanceOf(Date);
		}

		const aberta = await arquivoRoute.GET({
			request: req('GET', `/api/arquivos/${ids[0]}`, token),
			params: { id: ids[0] },
			locals: {}
		} as never);
		expect(aberta.status).toBe(200);
		expect(await lerFoto(Buffer.from(await aberta.arrayBuffer()))).toMatchObject(LIMPA_EM_PE);

		expect(await limparFotosGuardadas(ctx.db)).toEqual({ limpas: 0, naoAbriram: 0, esperando: 0 });
	});

	it('não muda a foto sem dados escondidos, o PDF nem as fotos de perfil e do Hall', async () => {
		const captura = await sharp({
			create: { width: 40, height: 80, channels: 3, background: '#fff' }
		})
			.png()
			.toBuffer();
		const foto = await fotoDoCelular();
		const semDados = await guardarComoAntes('comprovante', 'captura.png', captura, 'image/png');
		const pdf = await guardarComoAntes('comprovante', 'nota.pdf', PDF, 'application/pdf');
		const perfil = await guardarComoAntes('perfil_foto', 'eu.jpg', foto);
		const trofeu = await guardarComoAntes('trofeu_foto', 'taca.jpg', foto);

		expect(await limparFotosGuardadas(ctx.db)).toEqual({ limpas: 0, naoAbriram: 0, esperando: 0 });

		expect(await guardado(semDados)).toMatchObject({ filename: 'captura.png', bytes: captura });
		// Conferida: a próxima rodada não lê de novo.
		expect((await guardado(semDados)).limpaEm).toBeInstanceOf(Date);
		expect(await guardado(pdf)).toMatchObject({ bytes: PDF, limpaEm: null });
		expect(await guardado(perfil)).toMatchObject({ bytes: foto, limpaEm: null });
		expect(await guardado(trofeu)).toMatchObject({ bytes: foto, limpaEm: null });
	});

	it('a que não abre fica como está, e as outras seguem', async () => {
		const inteira = await fotoDoCelular();
		const cortada = inteira.subarray(0, inteira.length - 40);
		const quebrada = await guardarComoAntes('comprovante', 'cortada.jpg', cortada);
		const boa = await guardarComoAntes('comprovante', 'boa.jpg', inteira);

		expect(await limparFotosGuardadas(ctx.db)).toEqual({ limpas: 1, naoAbriram: 1, esperando: 0 });
		expect(await guardado(quebrada)).toMatchObject({ bytes: cortada, limpaEm: null });
		expect((await lerFoto((await guardado(boa)).bytes)).dadosEscondidos).toBe(false);
	});

	it('com o serviço de mídias desligado, a própria API limpa', async () => {
		limparAmbienteMidias();
		const id = await guardarComoAntes('consentimento', 'termo.jpg', await fotoDoCelular());
		expect(await limparFotosGuardadas(ctx.db)).toEqual({ limpas: 1, naoAbriram: 0, esperando: 0 });
		const salvo = await guardado(id);
		expect(await lerFoto(salvo.bytes)).toEqual({ formato: 'webp', ...LIMPA_EM_PE });
		expect(salvo).toMatchObject({ filename: 'termo.webp', mimeType: 'image/webp' });
	});

	it('imagem de anexo só é aberta pelo serviço: sem ele, espera a próxima rodada', async () => {
		const original = await fotoDoCelular();
		const id = await guardarComoAntes('evento_anexo', 'mapa.jpg', original);
		const fora = await subirServicoMidias();
		await fora.fechar();
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		try {
			for (const semServico of [
				limparAmbienteMidias,
				() => configurarAmbienteMidias(fora.url, fora.chave)
			]) {
				semServico();
				expect(await limparFotosGuardadas(ctx.db)).toEqual({
					limpas: 0,
					naoAbriram: 0,
					esperando: 1
				});
				expect(await guardado(id)).toMatchObject({ bytes: original, limpaEm: null });
			}
		} finally {
			log.mockRestore();
		}

		configurarAmbienteMidias(servico.url, servico.chave);
		expect((await limparFotosGuardadas(ctx.db)).limpas).toBe(1);
		expect((await lerFoto((await guardado(id)).bytes)).dadosEscondidos).toBe(false);
	});

	it('roda sozinha um minuto depois de a API subir', async () => {
		const id = await guardarComoAntes('comprovante', 'recibo.jpg', await fotoDoCelular());
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearInterval'] });
		try {
			iniciarManutencao(() => ctx.db);
			vi.advanceTimersByTime(59_000);
			expect((await guardado(id)).limpaEm).toBeNull();
			vi.advanceTimersByTime(1_000);
			vi.useRealTimers();
			await vi.waitFor(
				() =>
					expect(log).toHaveBeenCalledWith(
						expect.stringContaining('fotos guardadas: 1 limpas dos dados do celular')
					),
				{ timeout: 10_000 }
			);
			expect((await lerFoto((await guardado(id)).bytes)).dadosEscondidos).toBe(false);
		} finally {
			vi.useRealTimers();
			pararManutencao();
			log.mockRestore();
		}
	});

	it('duas rodadas ao mesmo tempo não limpam a mesma foto duas vezes', async () => {
		await guardarComoAntes('comprovante', 'recibo.jpg', await fotoDoCelular());
		const rodadas = await Promise.all([limparFotosGuardadas(ctx.db), limparFotosGuardadas(ctx.db)]);
		expect(rodadas[0].limpas + rodadas[1].limpas).toBe(1);
	});
});
