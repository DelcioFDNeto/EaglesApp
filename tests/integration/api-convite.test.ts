/**
 * Convite do evento: texto próprio (ou o padrão) e a arte, que passa pelo
 * serviço de mídias antes de ir para o banco e só abre para quem vê o evento.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
	eventAudience,
	eventType,
	fileAsset,
	group as groupTable,
	groupMember
} from '../../src/lib/server/db/schema';

import * as conviteRoute from '../../src/routes/api/eventos/[id]/convite/+server';
import * as arteRoute from '../../src/routes/api/eventos/[id]/convite/arte/+server';
import * as eventoRoute from '../../src/routes/api/eventos/[id]/+server';
import * as arquivoRoute from '../../src/routes/api/arquivos/[id]/+server';
import * as arquivosRoute from '../../src/routes/api/arquivos/+server';

const MARCADOR = 'MARCADOR-SECRETO';

let ctx: BancoDeTeste;
let servico: ServicoMidiasDeTeste;
let lider: string;
let membroDoPg: string;
let membroDeOutroPg: string;
let eventoId: string;

async function imagem(formato: 'jpeg' | 'png'): Promise<Buffer> {
	return sharp({ create: { width: 80, height: 60, channels: 3, background: '#ef5a66' } })
		.withMetadata({ exif: { IFD0: { Copyright: MARCADOR } } })
		.toFormat(formato)
		.toBuffer();
}

function chamar<T extends { status: number; json(): Promise<unknown> }>(resposta: Promise<T> | T) {
	return Promise.resolve(resposta).then(async (res) => ({
		status: res.status,
		corpo: (res.status === 204 ? null : await res.json()) as Record<string, any> | null
	}));
}

function salvarTexto(token: string, texto: string | null) {
	return chamar(
		conviteRoute.PUT({
			request: req('PUT', `/api/eventos/${eventoId}/convite`, token, { texto }),
			params: { id: eventoId },
			locals: {}
		} as never)
	);
}

function enviarArte(token: string, bytes: Uint8Array, nome: string, tipo: string) {
	const fd = new FormData();
	fd.append('file', new File([new Uint8Array(bytes)], nome, { type: tipo }));
	return chamar(
		arteRoute.POST({
			request: new Request(`https://app.eagles.test/api/eventos/${eventoId}/convite/arte`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${token}` },
				body: fd
			}),
			params: { id: eventoId },
			locals: {}
		} as never)
	);
}

function removerArte(token: string) {
	return chamar(
		arteRoute.DELETE({
			request: req('DELETE', `/api/eventos/${eventoId}/convite/arte`, token),
			params: { id: eventoId },
			locals: {}
		} as never)
	);
}

async function conviteNoEvento(token: string) {
	const res = await eventoRoute.GET({
		request: req('GET', `/api/eventos/${eventoId}`, token),
		params: { id: eventoId },
		url: new URL(`https://app.eagles.test/api/eventos/${eventoId}`),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return (
		(await res.json()) as { evento: { convite: { texto: string | null; arteUrl: string | null } } }
	).evento.convite;
}

async function abrirArquivo(token: string, url: string) {
	const id = url.split('/').pop()!;
	return arquivoRoute.GET({
		request: req('GET', url, token),
		params: { id },
		locals: {}
	} as never);
}

async function arquivoExiste(url: string) {
	const id = url.split('/').pop()!;
	const linhas = await ctx.db
		.select({ id: fileAsset.id })
		.from(fileAsset)
		.where(eq(fileAsset.id, id));
	return linhas.length === 1;
}

describe('convite do evento', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const grupos = await ctx.db
			.insert(groupTable)
			.values([
				{ teamId: ctx.teamId, name: 'PG Norte', slug: 'pg-norte' },
				{ teamId: ctx.teamId, name: 'PG Sul', slug: 'pg-sul' }
			])
			.returning({ id: groupTable.id });
		const [norte, sul] = [grupos[0]!.id, grupos[1]!.id];

		({ token: lider } = await criarPessoaComPapel(
			ctx,
			'Líder Ciclano',
			'ciclano@eagles.test',
			'lider'
		));
		const doPg = await criarPessoaComPapel(ctx, 'Fulano', 'fulano@eagles.test', 'membro', 'self');
		const deFora = await criarPessoaComPapel(
			ctx,
			'Beltrano',
			'beltrano@eagles.test',
			'membro',
			'self'
		);
		membroDoPg = doPg.token;
		membroDeOutroPg = deFora.token;
		await ctx.db.insert(groupMember).values([
			{ groupId: norte, personId: doPg.id },
			{ groupId: sul, personId: deFora.id }
		]);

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
				startsAt: new Date(Date.now() + 2 * 86_400_000),
				groupId: norte,
				audienceScope: 'groups'
			})
			.returning({ id: eventTable.id });
		eventoId = evento!.id;
		await ctx.db.insert(eventAudience).values({ eventId: eventoId, groupId: norte });

		servico = await subirServicoMidias();
	});

	beforeEach(() => {
		configurarAmbienteMidias(servico.url, servico.chave);
	});

	afterAll(async () => {
		limparAmbienteMidias();
		await servico?.fechar();
		await ctx?.fechar();
	});

	it('quem gerencia salva e limpa o texto', async () => {
		expect(await salvarTexto(lider, '  Venham todos!  ')).toEqual({
			status: 200,
			corpo: { texto: 'Venham todos!' }
		});
		expect((await conviteNoEvento(membroDoPg)).texto).toBe('Venham todos!');

		expect((await salvarTexto(lider, '   ')).corpo).toEqual({ texto: null });
		expect((await salvarTexto(lider, null)).corpo).toEqual({ texto: null });
		expect((await conviteNoEvento(lider)).texto).toBeNull();
	});

	it('texto acima de 2000 caracteres dá 400 com a mensagem', async () => {
		expect(await salvarTexto(lider, 'a'.repeat(2001))).toEqual({
			status: 400,
			corpo: { erro: 'O texto do convite pode ter até 2000 caracteres.' }
		});
		expect((await salvarTexto(lider, 'a'.repeat(2000))).status).toBe(200);
		await salvarTexto(lider, null);
	});

	it('quem não gerencia recebe 403', async () => {
		expect((await salvarTexto(membroDoPg, 'Oi')).status).toBe(403);
		expect(
			(await enviarArte(membroDoPg, await imagem('jpeg'), 'arte.jpg', 'image/jpeg')).status
		).toBe(403);
		expect((await removerArte(membroDoPg)).status).toBe(403);
	});

	it('arte chega limpa e abre para quem vê o evento', async () => {
		const original = await imagem('jpeg');
		expect(original.includes(MARCADOR)).toBe(true);
		const { status, corpo } = await enviarArte(lider, original, 'arte.jpg', 'image/jpeg');
		expect(status).toBe(200);
		expect(corpo!.arteUrl).toMatch(/^\/api\/arquivos\/[0-9a-f-]{36}$/);
		expect((await conviteNoEvento(membroDoPg)).arteUrl).toBe(corpo!.arteUrl);

		const res = await abrirArquivo(membroDoPg, corpo!.arteUrl);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('image/jpeg');
		const bytes = Buffer.from(await res.arrayBuffer());
		expect(bytes.includes(MARCADOR)).toBe(false);
		expect((await sharp(bytes).metadata()).width).toBe(80);
	});

	it('trocar a arte apaga a anterior', async () => {
		const primeira = (await enviarArte(lider, await imagem('jpeg'), 'a.jpg', 'image/jpeg')).corpo!
			.arteUrl as string;
		const segunda = (await enviarArte(lider, await imagem('png'), 'b.png', 'image/png')).corpo!
			.arteUrl as string;
		expect(segunda).not.toBe(primeira);
		expect(await arquivoExiste(primeira)).toBe(false);
		expect(await arquivoExiste(segunda)).toBe(true);
		expect((await conviteNoEvento(lider)).arteUrl).toBe(segunda);
		expect((await abrirArquivo(lider, segunda)).headers.get('content-type')).toBe('image/png');
	});

	it('DELETE tira a arte', async () => {
		const url = (await enviarArte(lider, await imagem('jpeg'), 'a.jpg', 'image/jpeg')).corpo!
			.arteUrl as string;
		expect((await removerArte(lider)).status).toBe(204);
		expect((await conviteNoEvento(lider)).arteUrl).toBeNull();
		expect(await arquivoExiste(url)).toBe(false);
		expect((await removerArte(lider)).status).toBe(204);
	});

	it('quem não vê o evento não abre a arte', async () => {
		const url = (await enviarArte(lider, await imagem('jpeg'), 'a.jpg', 'image/jpeg')).corpo!
			.arteUrl as string;
		expect((await abrirArquivo(membroDeOutroPg, url)).status).toBe(403);
		expect((await abrirArquivo(membroDoPg, url)).status).toBe(200);
	});

	it('a arte não sai pela rota genérica de arquivos', async () => {
		const url = (await enviarArte(lider, await imagem('jpeg'), 'a.jpg', 'image/jpeg')).corpo!
			.arteUrl as string;
		const id = url.split('/').pop()!;
		const res = await arquivoRoute.DELETE({
			request: req('DELETE', url, lider),
			params: { id },
			locals: {}
		} as never);
		expect(res.status).toBe(403);
		expect(await arquivoExiste(url)).toBe(true);
	});

	it('a rota genérica de arquivos não aceita o escopo do convite', async () => {
		const res = await arquivosRoute.POST({
			request: req('POST', '/api/arquivos', lider, {
				scope: 'evento_convite',
				filename: 'arte.jpg',
				dataBase64: (await imagem('jpeg')).toString('base64')
			}),
			locals: {}
		} as never);
		expect(res.status).toBe(400);
	});

	it('arquivo que não é imagem dá 400 com a mensagem do serviço', async () => {
		const pdf = new TextEncoder().encode(
			'%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n'
		);
		expect(await enviarArte(lider, pdf, 'convite.pdf', 'application/pdf')).toEqual({
			status: 400,
			corpo: { erro: 'Este arquivo não é uma foto ou vídeo válido.', codigo: 'nao_e_midia' }
		});
	});

	it('sem o serviço configurado, a arte dá 503 com a mensagem', async () => {
		const antes = (await conviteNoEvento(lider)).arteUrl;
		limparAmbienteMidias();
		expect(await enviarArte(lider, await imagem('jpeg'), 'a.jpg', 'image/jpeg')).toEqual({
			status: 503,
			corpo: { erro: 'Fotos e vídeos ainda não estão configurados no servidor.' }
		});
		expect((await conviteNoEvento(lider)).arteUrl).toBe(antes);
	});

	it('serviço fora do ar dá 503 com a mensagem de tentar de novo', async () => {
		const fora = await subirServicoMidias();
		await fora.fechar();
		configurarAmbienteMidias(fora.url, fora.chave);
		expect(await enviarArte(lider, await imagem('jpeg'), 'a.jpg', 'image/jpeg')).toEqual({
			status: 503,
			corpo: { erro: 'Não foi possível preparar a arte agora. Tente de novo em alguns minutos.' }
		});
	});
});
