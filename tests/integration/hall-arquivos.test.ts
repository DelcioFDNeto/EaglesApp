/**
 * Arquivos do Hall da Fama: a arte do evento (`trofeu_arte`) e as fotos dos troféus
 * (`trofeu_foto`). Quem gerencia o Hall envia e apaga; quem vê o Hall abre.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { fileAsset } from '../../src/lib/server/db/schema';
import * as arquivosRoute from '../../src/routes/api/arquivos/+server';
import * as arquivoRoute from '../../src/routes/api/arquivos/[id]/+server';
import * as trofeusRoute from '../../src/routes/api/hall/trofeus/+server';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';

let c: CenarioHall;

beforeAll(async () => {
	c = await montarCenarioHall();
});

afterAll(async () => {
	await c.fechar();
});

const abrir = (token: string, id: string) =>
	c.chamar(arquivoRoute, 'GET', `/api/arquivos/${id}`, token, undefined, { id });
const apagar = (token: string, id: string) =>
	c.chamar(arquivoRoute, 'DELETE', `/api/arquivos/${id}`, token, undefined, { id });

describe('arquivos do Hall da Fama', () => {
	it('o membro não envia imagem do Hall; a conselheira envia, e ela vira WebP com 1200 px', async () => {
		expect((await c.enviarImagem(c.tokens.membro, 'trofeu_arte')).status).toBe(403);

		const envio = await c.enviarImagem(c.tokens.conselheira, 'trofeu_arte');
		expect(envio.status).toBe(201);
		const [gravado] = await c.ctx.db
			.select({ dataBase64: fileAsset.dataBase64 })
			.from(fileAsset)
			.where(eq(fileAsset.id, envio.id!));
		const meta = await sharp(Buffer.from(gravado!.dataBase64, 'base64')).metadata();
		expect(meta.format).toBe('webp');
		expect(meta.width).toBe(1200);
	});

	it('PDF não entra como foto de troféu', async () => {
		const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
		const r = await c.chamar(arquivosRoute, 'POST', '/api/arquivos', c.tokens.conselheira, {
			scope: 'trofeu_foto',
			filename: 'foto.pdf',
			dataBase64: pdf.toString('base64')
		});
		expect(r.status).toBe(400);
		expect(r.corpo.erro).toBe('O Hall da Fama aceita apenas imagens JPEG, PNG ou WebP.');
	});

	it('o membro abre a arte; o visitante não', async () => {
		const { id } = await c.enviarImagem(c.tokens.lider, 'trofeu_arte', 600, 800);
		expect((await abrir(c.tokens.membro, id!)).status).toBe(200);
		expect((await abrir(c.tokens.visitante, id!)).status).toBe(403);
	});

	it('o membro não apaga foto do Hall; a conselheira apaga a que a líder enviou', async () => {
		const { id } = await c.enviarImagem(c.tokens.lider, 'trofeu_foto', 800, 600);
		expect((await apagar(c.tokens.membro, id!)).status).toBe(403);
		expect((await apagar(c.tokens.conselheira, id!)).status).toBe(200);
	});

	it('arte ou foto vinculada a um troféu não pode ser removida diretamente (409)', async () => {
		const arte = await c.enviarImagem(c.tokens.lider, 'trofeu_arte', 600, 800);
		const foto = await c.enviarImagem(c.tokens.lider, 'trofeu_foto', 800, 600);
		expect(arte.status).toBe(201);
		expect(foto.status).toBe(201);

		const criado = await c.chamar(trofeusRoute, 'POST', '/api/hall/trofeus', c.tokens.lider, {
			nome: 'Troféu Protegido',
			ano: 2025,
			eventoId: null,
			eventoNome: 'Outside',
			forma: 'taca',
			emblema: 'barraca',
			metal: 'ouro',
			arte: { arquivoId: arte.id, formato: 'retrato' },
			texto: null,
			fotos: [foto.id]
		});
		expect(criado.status).toBe(201);

		const resArte = await apagar(c.tokens.lider, arte.id!);
		expect(resArte.status).toBe(409);
		expect(resArte.corpo.erro).toContain('vinculada a um troféu');

		const resFoto = await apagar(c.tokens.conselheira, foto.id!);
		expect(resFoto.status).toBe(409);
		expect(resFoto.corpo.erro).toContain('vinculada a um troféu');
	});

	it('foto de nome digitado não sai pela rota genérica (403) e continua no banco', async () => {
		// Nem quem enviou a apaga por aqui: ela se troca ou remove na folha do registro.
		const [foto] = await c.ctx.db
			.insert(fileAsset)
			.values({
				teamId: c.ctx.teamId,
				scope: 'award_foto',
				filename: 'foto.jpg',
				mimeType: 'image/jpeg',
				sizeBytes: 4,
				dataBase64: 'AAAA',
				uploadedByPersonId: c.pessoas.conselheira
			})
			.returning({ id: fileAsset.id });

		expect(await apagar(c.tokens.conselheira, foto!.id)).toEqual({
			status: 403,
			corpo: { erro: 'A foto de quem não tem cadastro se troca ou remove na folha do registro.' }
		});
		const [ainda] = await c.ctx.db
			.select({ id: fileAsset.id })
			.from(fileAsset)
			.where(eq(fileAsset.id, foto!.id));
		expect(ainda?.id).toBe(foto!.id);
	});
});
