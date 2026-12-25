/**
 * Foto de quem não tem cadastro no Eagles Awards e foto do Hall dos Líderes: entram só por
 * `POST /api/hall/fotos`, de quem gerencia o Hall, e passam pelo serviço de mídias (destino
 * `retrato`: até 800 px, sem metadados). Quem vê o Hall abre a foto.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { auditLog, fileAsset } from '../../src/lib/server/db/schema';
import * as fotosRoute from '../../src/routes/api/hall/fotos/+server';
import * as arquivoRoute from '../../src/routes/api/arquivos/[id]/+server';
import * as arquivosRoute from '../../src/routes/api/arquivos/+server';
import { req } from './helpers/financeiro';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';
import {
	configurarAmbienteMidias,
	limparAmbienteMidias,
	subirServicoMidias,
	type ServicoMidiasDeTeste
} from './helpers/midias';

const MARCADOR = 'MARCADOR-SECRETO';

let c: CenarioHall;
let servico: ServicoMidiasDeTeste;

beforeAll(async () => {
	c = await montarCenarioHall();
	servico = await subirServicoMidias();
});

beforeEach(() => {
	configurarAmbienteMidias(servico.url, servico.chave);
});

afterAll(async () => {
	limparAmbienteMidias();
	await servico?.fechar();
	await c?.fechar();
});

/** JPEG liso com um EXIF que não pode sair do servidor. */
function jpeg(largura = 80, altura = 60): Promise<Buffer> {
	return sharp({ create: { width: largura, height: altura, channels: 3, background: '#ef5a66' } })
		.withMetadata({ exif: { IFD0: { Copyright: MARCADOR } } })
		.jpeg()
		.toBuffer();
}

async function enviar(
	token: string,
	bytes: Uint8Array,
	nome = 'foto.jpg',
	tipo = 'image/jpeg',
	uso?: string
) {
	const fd = new FormData();
	if (uso !== undefined) fd.append('uso', uso);
	fd.append('file', new File([new Uint8Array(bytes)], nome, { type: tipo }));
	const res = await fotosRoute.POST({
		request: new Request('https://app.eagles.test/api/hall/fotos', {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}` },
			body: fd
		}),
		locals: {}
	} as never);
	return { status: res.status, corpo: (await res.json()) as Record<string, any> };
}

describe('foto de quem não tem cadastro no Eagles Awards', () => {
	it('a conselheira envia: a foto chega limpa, com até 800 px, e o membro abre', async () => {
		const original = await jpeg(2000, 1500);
		expect(original.includes(MARCADOR)).toBe(true);
		const { status, corpo } = await enviar(c.tokens.conselheira, original);
		expect(status).toBe(201);
		const { id, url } = corpo.arquivo as { id: string; url: string };
		expect(url).toMatch(/^\/api\/arquivos\/[0-9a-f-]{36}$/);
		expect(url).toBe(`/api/arquivos/${id}`);

		const res = await arquivoRoute.GET({
			request: req('GET', url, c.tokens.membro),
			params: { id },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('image/jpeg');
		const bytes = Buffer.from(await res.arrayBuffer());
		expect(bytes.includes(MARCADOR)).toBe(false);
		expect((await sharp(bytes).metadata()).width).toBe(800);

		const [gravado] = await c.ctx.db
			.select({
				scope: fileAsset.scope,
				filename: fileAsset.filename,
				dono: fileAsset.ownerPersonId
			})
			.from(fileAsset)
			.where(eq(fileAsset.id, id));
		expect(gravado).toEqual({ scope: 'award_foto', filename: 'foto.jpg', dono: null });
		const [registro] = await c.ctx.db
			.select({ after: auditLog.after })
			.from(auditLog)
			.where(and(eq(auditLog.action, 'file.enviado'), eq(auditLog.entityId, id)));
		expect(registro?.after).toEqual({
			scope: 'award_foto',
			filename: 'foto.jpg',
			mimeType: 'image/jpeg',
			sizeBytes: bytes.byteLength
		});
	});

	it('a foto do Hall dos Líderes entra pela mesma rota, limpa, com o escopo dela', async () => {
		const { status, corpo } = await enviar(
			c.tokens.conselheira,
			await jpeg(2000, 1500),
			'foto.jpg',
			'image/jpeg',
			'lider'
		);
		expect(status).toBe(201);
		const [gravado] = await c.ctx.db
			.select({ scope: fileAsset.scope, bytes: fileAsset.dataBase64 })
			.from(fileAsset)
			.where(eq(fileAsset.id, corpo.arquivo.id));
		expect(gravado!.scope).toBe('lider_foto');
		expect(Buffer.from(gravado!.bytes, 'base64').includes(MARCADOR)).toBe(false);

		expect(
			await enviar(c.tokens.conselheira, await jpeg(), 'foto.jpg', 'image/jpeg', 'perfil')
		).toEqual({ status: 400, corpo: { erro: 'Não dá para usar a foto aí.' } });
	});

	it('o membro não envia (403)', async () => {
		for (const uso of [undefined, 'lider']) {
			expect(await enviar(c.tokens.membro, await jpeg(), 'foto.jpg', 'image/jpeg', uso)).toEqual({
				status: 403,
				corpo: { erro: 'Sem permissão para enviar fotos do Hall da Fama.' }
			});
		}
	});

	it('acima de 8 MB dá 400 com a mensagem', async () => {
		expect(await enviar(c.tokens.conselheira, new Uint8Array(8 * 1024 * 1024 + 1))).toEqual({
			status: 400,
			corpo: { erro: 'A foto pode ter até 8 MB.' }
		});
	});

	it('arquivo que não é imagem dá 400 com a mensagem do serviço', async () => {
		const pdf = new TextEncoder().encode(
			'%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n'
		);
		expect(await enviar(c.tokens.conselheira, pdf, 'foto.pdf', 'application/pdf')).toEqual({
			status: 400,
			corpo: { erro: 'Este arquivo não é uma foto ou vídeo válido.', codigo: 'nao_e_midia' }
		});
	});

	it('sem o serviço configurado dá 503 com a mensagem', async () => {
		limparAmbienteMidias();
		expect(await enviar(c.tokens.conselheira, await jpeg())).toEqual({
			status: 503,
			corpo: { erro: 'Fotos e vídeos ainda não estão configurados no servidor.' }
		});
	});

	it('serviço fora do ar dá 503 com a mensagem de tentar de novo', async () => {
		const fora = await subirServicoMidias();
		await fora.fechar();
		configurarAmbienteMidias(fora.url, fora.chave);
		expect(await enviar(c.tokens.conselheira, await jpeg())).toEqual({
			status: 503,
			corpo: { erro: 'Não foi possível preparar a foto agora. Tente de novo em alguns minutos.' }
		});
	});

	it('a rota genérica de arquivos não aceita os escopos dessas fotos', async () => {
		for (const [scope, erro] of [
			['award_foto', 'A foto de quem não tem cadastro se envia na folha do registro.'],
			['lider_foto', 'A foto do retrato se envia no Hall dos Líderes.']
		]) {
			const r = await c.chamar(arquivosRoute, 'POST', '/api/arquivos', c.tokens.conselheira, {
				scope,
				filename: 'foto.jpg',
				dataBase64: (await jpeg()).toString('base64')
			});
			expect(r).toEqual({ status: 400, corpo: { erro } });
		}
	});
});
