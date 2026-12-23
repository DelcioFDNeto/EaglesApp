/**
 * Momentos do evento: fotos e vídeos enviados em partes pela API, preparados
 * no serviço de mídias (de verdade, numa porta local) e entregues por links
 * assinados só a quem vê o evento.
 */

import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
	eventoMidia,
	eventRegistration,
	eventType,
	group as groupTable,
	groupMember,
	presence
} from '../../src/lib/server/db/schema';
import { assinarLink } from '../../src/lib/server/midias/link';
import { clienteMidias } from '../../src/lib/server/midias/cliente';
import { iniciarManutencao, pararManutencao } from '../../src/lib/server/manutencao';
import { conferirMidiasEmPreparo } from '../../src/lib/server/midias/momentos';
import { TAMANHO_PARTE } from '../../src/lib/shared/midias';

import * as listaRoute from '../../src/routes/api/eventos/[id]/midias/+server';
import * as itemRoute from '../../src/routes/api/eventos/[id]/midias/[midiaId]/+server';
import * as parteRoute from '../../src/routes/api/eventos/[id]/midias/[midiaId]/partes/[n]/+server';
import * as concluirRoute from '../../src/routes/api/eventos/[id]/midias/[midiaId]/concluir/+server';
import * as midiaRoute from '../../src/routes/api/midias/[id]/[variante]/+server';

const BASE = 'https://app.eagles.test';
const MARCADOR = 'MARCADOR-SECRETO';
const MB = 1024 * 1024;

type Pessoa = { id: string; token: string };
type Item = {
	id: string;
	tipo: 'foto' | 'video';
	situacao: 'enviando' | 'processando' | 'pronta' | 'recusada';
	motivo: string | null;
	largura: number | null;
	altura: number | null;
	duracaoSegundos: number | null;
	enviadoPorNome: string | null;
	podeRemover: boolean;
	urls: Partial<Record<'grande' | 'miniatura' | 'video' | 'capa', string>>;
};
type Lista = {
	podeAdicionar: boolean;
	limites: { videoMaxSegundos: number; videoMaxMb: number };
	itens: Item[];
};

let ctx: BancoDeTeste;
let servico: ServicoMidiasDeTeste;
let lider: Pessoa;
let ciclano: Pessoa;
let beltrana: Pessoa;
let beltrano: Pessoa;
let fulana: Pessoa;
let pgId: string;
let canceladoId: string;

/** A foto pronta do primeiro teste, usada pelos de link, Range e remoção. */
let fotoPronta: string;
let urlsDaFoto: Item['urls'];

async function foto(): Promise<Buffer> {
	return sharp({ create: { width: 320, height: 240, channels: 3, background: '#a91825' } })
		.withMetadata({ exif: { IFD0: { Copyright: MARCADOR } } })
		.jpeg()
		.toBuffer();
}

/** Um vídeo de 1 segundo, com som, gerado pelo ffmpeg. */
async function videoCurto(): Promise<Buffer> {
	const pasta = await mkdtemp(join(tmpdir(), 'momentos-video-'));
	try {
		const saida = join(pasta, 'curto.mp4');
		await promisify(execFile)('ffmpeg', [
			'-hide_banner',
			'-loglevel',
			'error',
			'-f',
			'lavfi',
			'-i',
			'testsrc=duration=1:size=320x240:rate=25',
			'-f',
			'lavfi',
			'-i',
			'sine=frequency=440:duration=1',
			'-c:v',
			'libx264',
			'-c:a',
			'aac',
			'-shortest',
			saida
		]);
		return await readFile(saida);
	} finally {
		await rm(pasta, { recursive: true, force: true });
	}
}

function chamar(resposta: Response | Promise<Response>) {
	return Promise.resolve(resposta).then(async (res) => ({
		status: res.status,
		corpo: (res.status === 204 ? null : await res.json()) as Record<string, any> | null
	}));
}

async function lista(pessoa: Pessoa, eventoId = pgId): Promise<{ status: number; corpo: Lista }> {
	const caminho = `/api/eventos/${eventoId}/midias`;
	const res = await listaRoute.GET({
		request: req('GET', caminho, pessoa.token),
		params: { id: eventoId },
		url: new URL(caminho, BASE),
		locals: {}
	} as never);
	return { status: res.status, corpo: (await res.json()) as Lista };
}

function criar(pessoa: Pessoa, corpo: unknown, eventoId = pgId) {
	return chamar(
		listaRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/midias`, pessoa.token, corpo),
			params: { id: eventoId },
			locals: {}
		} as never)
	);
}

function enviarParte(pessoa: Pessoa, midiaId: string, n: number, bytes: Uint8Array) {
	return chamar(
		parteRoute.PUT({
			request: new Request(`${BASE}/api/eventos/${pgId}/midias/${midiaId}/partes/${n}`, {
				method: 'PUT',
				headers: {
					Authorization: `Bearer ${pessoa.token}`,
					'Content-Type': 'application/octet-stream'
				},
				body: new Uint8Array(bytes)
			}),
			params: { id: pgId, midiaId, n: String(n) },
			locals: {}
		} as never)
	);
}

function concluir(pessoa: Pessoa, midiaId: string) {
	return chamar(
		concluirRoute.POST({
			request: req('POST', `/api/eventos/${pgId}/midias/${midiaId}/concluir`, pessoa.token),
			params: { id: pgId, midiaId },
			locals: {}
		} as never)
	);
}

function remover(pessoa: Pessoa, midiaId: string) {
	return chamar(
		itemRoute.DELETE({
			request: req('DELETE', `/api/eventos/${pgId}/midias/${midiaId}`, pessoa.token),
			params: { id: pgId, midiaId },
			locals: {}
		} as never)
	);
}

/** Abre um link de mídia como o `<img>` faria: sem login, só com o `?t=`. */
function abrir(caminho: string, headers: Record<string, string> = {}) {
	const url = new URL(caminho, BASE);
	const [, , , id, variante] = url.pathname.split('/');
	return midiaRoute.GET({
		request: new Request(url, { headers }),
		params: { id: id!, variante: variante! },
		url,
		locals: {}
	} as never);
}

/** Cria, manda as partes e conclui; devolve o id da mídia. */
async function enviarFoto(
	pessoa: Pessoa,
	bytes: Buffer,
	tipo: 'foto' | 'video' = 'foto'
): Promise<string> {
	const criado = await criar(pessoa, { tipo, bytes: bytes.byteLength });
	expect(criado.status).toBe(201);
	const { id, partes, tamanhoParte } = criado.corpo as {
		id: string;
		partes: number;
		tamanhoParte: number;
	};
	for (let n = 0; n < partes; n++) {
		const parte = await enviarParte(
			pessoa,
			id,
			n,
			bytes.subarray(n * tamanhoParte, (n + 1) * tamanhoParte)
		);
		expect(parte.status).toBe(204);
	}
	expect(await concluir(pessoa, id)).toEqual({ status: 200, corpo: { situacao: 'processando' } });
	return id;
}

/** Pergunta a lista (como a tela faz) até a mídia chegar à situação, por até 20 s. */
async function esperar(pessoa: Pessoa, midiaId: string, situacao: Item['situacao']) {
	const fim = Date.now() + 20_000;
	for (;;) {
		const { corpo } = await lista(pessoa);
		const item = corpo.itens.find((i) => i.id === midiaId);
		if (item?.situacao === situacao) return item;
		if (Date.now() > fim) {
			throw new Error(`a mídia não chegou a ${situacao}: ${JSON.stringify(item)}`);
		}
		await new Promise((r) => setTimeout(r, 200));
	}
}

/** Espera o serviço terminar de preparar, perguntando a ele: o banco segue em "processando". */
async function terminarNoServico(midiaId: string) {
	const fim = Date.now() + 20_000;
	while ((await clienteMidias().situacao(midiaId)).situacao === 'processando') {
		if (Date.now() > fim) throw new Error('o serviço não terminou de preparar a foto');
		await new Promise((r) => setTimeout(r, 100));
	}
}

async function noBanco(midiaId: string) {
	const [linha] = await ctx.db
		.select({ situacao: eventoMidia.situacao, largura: eventoMidia.largura })
		.from(eventoMidia)
		.where(eq(eventoMidia.id, midiaId));
	return linha;
}

describe('momentos do evento', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = BASE;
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

		lider = await criarPessoaComPapel(ctx, 'Líder Fulano', 'lider@eagles.test', 'lider');
		ciclano = await criarPessoaComPapel(ctx, 'Ciclano', 'ciclano@eagles.test', 'membro', 'self');
		beltrana = await criarPessoaComPapel(ctx, 'Beltrana', 'beltrana@eagles.test', 'membro', 'self');
		beltrano = await criarPessoaComPapel(ctx, 'Beltrano', 'beltrano@eagles.test', 'membro', 'self');
		fulana = await criarPessoaComPapel(ctx, 'Fulana', 'fulana@eagles.test', 'membro', 'self');
		await ctx.db.insert(groupMember).values([
			{ groupId: norte, personId: ciclano.id },
			{ groupId: norte, personId: beltrana.id },
			{ groupId: norte, personId: beltrano.id },
			{ groupId: sul, personId: fulana.id }
		]);

		const [tipo] = await ctx.db
			.insert(eventType)
			.values({ teamId: ctx.teamId, name: 'PG (Pequeno Grupo)', slug: 'pg' })
			.returning({ id: eventType.id });
		const eventos = await ctx.db
			.insert(eventTable)
			.values([
				{
					teamId: ctx.teamId,
					eventTypeId: tipo!.id,
					title: 'PG na casa de Fulano',
					startsAt: new Date(Date.now() - 86_400_000),
					groupId: norte,
					audienceScope: 'groups'
				},
				{
					teamId: ctx.teamId,
					eventTypeId: tipo!.id,
					title: 'PG cancelado',
					startsAt: new Date(Date.now() - 2 * 86_400_000),
					groupId: norte,
					audienceScope: 'groups',
					status: 'cancelled',
					cancelledAt: new Date()
				}
			])
			.returning({ id: eventTable.id });
		[pgId, canceladoId] = [eventos[0]!.id, eventos[1]!.id];
		await ctx.db.insert(eventAudience).values([
			{ eventId: pgId, groupId: norte },
			{ eventId: canceladoId, groupId: norte }
		]);
		await ctx.db.insert(eventRegistration).values([
			{ eventId: pgId, personId: ciclano.id, option: 'confirmado' },
			{ eventId: pgId, personId: beltrano.id, option: 'talvez' }
		]);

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

	it('participante confirmado envia uma foto e ela fica pronta', async () => {
		const id = await enviarFoto(ciclano, await foto());
		const item = await esperar(ciclano, id, 'pronta');
		expect(item).toMatchObject({
			tipo: 'foto',
			motivo: null,
			largura: 320,
			altura: 240,
			duracaoSegundos: null,
			enviadoPorNome: 'Ciclano',
			podeRemover: true
		});
		expect(Object.keys(item.urls).sort()).toEqual(['grande', 'miniatura']);

		const res = await abrir(item.urls.grande!);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('image/jpeg');
		expect(res.headers.get('x-content-type-options')).toBe('nosniff');
		expect(res.headers.get('cache-control')).toBe('private, max-age=1800');
		expect(res.headers.get('content-disposition')).toBeNull();
		const bytes = Buffer.from(await res.arrayBuffer());
		expect(bytes.includes(MARCADOR)).toBe(false);
		const meta = await sharp(bytes).metadata();
		expect(meta.format).toBe('jpeg');
		expect(meta.exif).toBeUndefined();

		// Quem só vê o evento vê a foto, sem poder remover.
		const vista = (await lista(beltrano)).corpo.itens.find((i) => i.id === id);
		expect(vista).toMatchObject({ situacao: 'pronta', podeRemover: false });

		fotoPronta = id;
		urlsDaFoto = item.urls;
	});

	it('baixar pede o arquivo como download, com nome sem dado da pessoa', async () => {
		const res = await abrir(`${urlsDaFoto.grande!}&baixar=1`);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-disposition')).toBe(
			`attachment; filename="momento-${fotoPronta.slice(0, 8)}.jpg"`
		);
		const mini = await abrir(`${urlsDaFoto.miniatura!}&baixar=1`);
		expect(mini.headers.get('content-type')).toBe('image/webp');
		expect(mini.headers.get('content-disposition')).toBe(
			`attachment; filename="momento-${fotoPronta.slice(0, 8)}.webp"`
		);
	});

	it('presença registrada como atrasado conta como participação', async () => {
		expect((await criar(beltrana, { tipo: 'foto', bytes: 1000 })).status).toBe(403);
		await ctx.db.insert(presence).values({ eventId: pgId, personId: beltrana.id, status: 'late' });
		const criado = await criar(beltrana, { tipo: 'foto', bytes: 1000 });
		expect(criado.status).toBe(201);
		expect(criado.corpo).toMatchObject({ partes: 1, tamanhoParte: TAMANHO_PARTE });
	});

	it('quem não participou recebe 403 com a mensagem', async () => {
		// Beltrano respondeu "Talvez": vê o evento, mas não conta como participação.
		expect(await criar(beltrano, { tipo: 'foto', bytes: 1000 })).toEqual({
			status: 403,
			corpo: { erro: 'Só quem participou do evento pode adicionar fotos e vídeos.' }
		});
		const dele = await lista(beltrano);
		expect(dele.status).toBe(200);
		expect(dele.corpo.podeAdicionar).toBe(false);
		expect(dele.corpo.limites).toEqual({ videoMaxSegundos: 180, videoMaxMb: 300 });
		expect((await lista(ciclano)).corpo.podeAdicionar).toBe(true);
		expect((await lista(lider)).corpo.podeAdicionar).toBe(true);
	});

	it('evento cancelado recebe 409 com a mensagem', async () => {
		expect(await criar(lider, { tipo: 'foto', bytes: 1000 }, canceladoId)).toEqual({
			status: 409,
			corpo: { erro: 'Evento cancelado não recebe fotos e vídeos novos.' }
		});
		expect((await lista(lider, canceladoId)).corpo.podeAdicionar).toBe(false);
	});

	it('vídeo acima do limite dá 413 com O vídeo passa de 300 MB.', async () => {
		expect(await criar(ciclano, { tipo: 'video', bytes: 300 * MB + 1 })).toEqual({
			status: 413,
			corpo: { erro: 'O vídeo passa de 300 MB.' }
		});
		expect(await criar(ciclano, { tipo: 'foto', bytes: 25 * MB + 1 })).toEqual({
			status: 413,
			corpo: { erro: 'A foto passa de 25 MB.' }
		});
		expect((await criar(ciclano, { tipo: 'audio', bytes: 1000 })).status).toBe(400);
		expect((await criar(ciclano, { tipo: 'foto', bytes: 0 })).status).toBe(400);
	});

	it('cota estourada dá 507', async () => {
		// 0,000001 GB ≈ 1 KB: a foto pronta do primeiro teste já ocupa mais que isso.
		process.env.MIDIAS_COTA_GB = '0.000001';
		resetEnvCache();
		try {
			expect(await criar(ciclano, { tipo: 'foto', bytes: 10 })).toEqual({
				status: 507,
				corpo: { erro: 'O espaço para fotos e vídeos acabou. Fale com a liderança.' }
			});
		} finally {
			delete process.env.MIDIAS_COTA_GB;
			resetEnvCache();
		}
	});

	it('concluir faltando parte dá 400 com a mensagem', async () => {
		const criado = await criar(ciclano, { tipo: 'foto', bytes: TAMANHO_PARTE + 10 });
		expect(criado.corpo).toMatchObject({ partes: 2, tamanhoParte: TAMANHO_PARTE });
		const id = criado.corpo!.id as string;
		expect((await enviarParte(ciclano, id, 1, new Uint8Array(10))).status).toBe(204);
		expect(await concluir(ciclano, id)).toEqual({
			status: 400,
			corpo: { erro: 'Falta enviar parte do arquivo.' }
		});
	});

	it('só quem enviou manda as partes, no tamanho combinado e enquanto envia', async () => {
		const criado = await criar(ciclano, { tipo: 'foto', bytes: 100 });
		const id = criado.corpo!.id as string;
		expect((await enviarParte(beltrana, id, 0, new Uint8Array(100))).status).toBe(403);
		expect((await enviarParte(ciclano, id, 1, new Uint8Array(100))).status).toBe(400);
		expect((await enviarParte(ciclano, id, 0, new Uint8Array(99))).status).toBe(400);
		expect((await concluir(beltrana, id)).status).toBe(403);
		// Mídia pronta não recebe parte nova.
		expect((await enviarParte(ciclano, fotoPronta, 0, new Uint8Array(100))).status).toBe(409);
	});

	it('link vencido, de outra variante ou de outra mídia dá 403', async () => {
		const segredo = process.env.MIDIAS_LINK_SEGREDO!;
		const tGrande = new URL(urlsDaFoto.grande!, BASE).searchParams.get('t')!;
		const tMini = new URL(urlsDaFoto.miniatura!, BASE).searchParams.get('t')!;

		const vencido = assinarLink(
			{ midiaId: fotoPronta, variante: 'grande', personId: ciclano.id, expiraEm: Date.now() - 1 },
			segredo
		);
		expect((await abrir(`/api/midias/${fotoPronta}/grande?t=${vencido}`)).status).toBe(403);
		expect((await abrir(`/api/midias/${fotoPronta}/grande?t=${tMini}`)).status).toBe(403);
		const outra = '018f0000-0000-7000-8000-0000000000aa';
		expect((await abrir(`/api/midias/${outra}/grande?t=${tGrande}`)).status).toBe(403);

		const [payload, assinatura] = tGrande.split('.') as [string, string];
		const adulterado = `${payload[0] === 'A' ? 'B' : 'A'}${payload.slice(1)}.${assinatura}`;
		expect((await abrir(`/api/midias/${fotoPronta}/grande?t=${adulterado}`)).status).toBe(403);
		expect((await abrir(`/api/midias/${fotoPronta}/grande`)).status).toBe(403);

		// Assinatura certa, mas para quem não vê o evento.
		const deFora = assinarLink(
			{
				midiaId: fotoPronta,
				variante: 'grande',
				personId: fulana.id,
				expiraEm: Date.now() + 60_000
			},
			segredo
		);
		expect((await abrir(`/api/midias/${fotoPronta}/grande?t=${deFora}`)).status).toBe(403);
	});

	it('Range passa pela API', async () => {
		const inteiro = await abrir(urlsDaFoto.grande!);
		const total = (await inteiro.arrayBuffer()).byteLength;

		const inicio = await abrir(urlsDaFoto.grande!, { Range: 'bytes=0-9' });
		expect(inicio.status).toBe(206);
		expect(inicio.headers.get('content-range')).toBe(`bytes 0-9/${total}`);
		expect(inicio.headers.get('content-type')).toBe('image/jpeg');
		expect((await inicio.arrayBuffer()).byteLength).toBe(10);

		const resto = await abrir(urlsDaFoto.grande!, { Range: 'bytes=100-' });
		expect(resto.status).toBe(206);
		expect(resto.headers.get('content-range')).toBe(`bytes 100-${total - 1}/${total}`);
		expect((await resto.arrayBuffer()).byteLength).toBe(total - 100);

		const fora = await abrir(urlsDaFoto.grande!, { Range: `bytes=${total + 10}-` });
		expect(fora.status).toBe(416);
	});

	it('vídeo fica pronto com capa e duração, e atende ao Range que o Safari pede', async () => {
		const id = await enviarFoto(ciclano, await videoCurto(), 'video');
		const item = await esperar(ciclano, id, 'pronta');
		expect(item).toMatchObject({ tipo: 'video', duracaoSegundos: 1 });
		expect(Object.keys(item.urls).sort()).toEqual(['capa', 'video']);

		// O Safari do iPhone só toca o vídeo se o servidor responder a este pedido com 206.
		const sonda = await abrir(item.urls.video!, { Range: 'bytes=0-1' });
		expect(sonda.status).toBe(206);
		expect(sonda.headers.get('content-type')).toBe('video/mp4');
		expect(sonda.headers.get('accept-ranges')).toBe('bytes');
		expect(sonda.headers.get('content-range')).toMatch(/^bytes 0-1\/\d+$/);
		expect((await sonda.arrayBuffer()).byteLength).toBe(2);

		const capa = await abrir(item.urls.capa!);
		expect(capa.status).toBe(200);
		expect(capa.headers.get('content-type')).toBe('image/webp');
		await capa.arrayBuffer();

		const baixar = await abrir(`${item.urls.video!}&baixar=1`);
		expect(baixar.headers.get('content-disposition')).toBe(
			`attachment; filename="momento-${id.slice(0, 8)}.mp4"`
		);
		await baixar.arrayBuffer();
	});

	it('recusada aparece só para quem enviou, com o motivo', async () => {
		const id = await enviarFoto(ciclano, Buffer.from('isto não é uma foto'));
		const item = await esperar(ciclano, id, 'recusada');
		expect(item).toMatchObject({
			motivo: 'Este arquivo não é uma foto ou vídeo válido.',
			urls: {},
			podeRemover: true
		});
		expect((await lista(beltrano)).corpo.itens.map((i) => i.id)).not.toContain(id);
		expect((await lista(lider)).corpo.itens.map((i) => i.id)).not.toContain(id);
		// "Descartar": quem enviou apaga a recusada.
		expect((await remover(ciclano, id)).status).toBe(204);
		expect((await lista(ciclano)).corpo.itens.map((i) => i.id)).not.toContain(id);
	});

	it('HEIC enviado como foto vira recusa com a mensagem de formato', async () => {
		const heic = Buffer.concat([
			Buffer.from([0, 0, 0, 0x18]),
			Buffer.from('ftypheic'),
			Buffer.from([0, 0, 0, 0]),
			Buffer.from('mif1heic')
		]);
		const id = await enviarFoto(ciclano, heic);
		const item = await esperar(ciclano, id, 'recusada');
		expect(item.motivo).toBe('Este formato de foto não é aceito. Envie em JPEG, PNG ou WebP.');
	});

	it('quem enviou remove a sua; outro participante recebe 403; quem gerencia remove qualquer uma', async () => {
		const daBeltrana = await enviarFoto(beltrana, await foto());
		await esperar(beltrana, daBeltrana, 'pronta');

		expect(await remover(ciclano, daBeltrana)).toEqual({
			status: 403,
			corpo: { erro: 'Só quem enviou ou quem gerencia o evento pode remover esta foto.' }
		});
		expect((await remover(beltrana, daBeltrana)).status).toBe(204);
		expect((await remover(lider, fotoPronta)).status).toBe(204);

		for (const id of [daBeltrana, fotoPronta]) {
			expect((await clienteMidias().situacao(id)).situacao).toBe('desconhecida');
		}
		const ids = (await lista(ciclano)).corpo.itens.map((i) => i.id);
		expect(ids).not.toContain(daBeltrana);
		expect(ids).not.toContain(fotoPronta);
		// O link que a tela ainda tinha não abre mais nada.
		expect((await abrir(urlsDaFoto.grande!)).status).toBe(404);
	});

	it('a foto que ficou pronta com a tela já fechada, o servidor confere sozinho', async () => {
		const id = await enviarFoto(ciclano, await foto());
		await terminarNoServico(id);
		expect(await noBanco(id)).toEqual({ situacao: 'processando', largura: null });

		limparAmbienteMidias();
		expect(await conferirMidiasEmPreparo(ctx.db)).toBe(0);
		configurarAmbienteMidias('http://127.0.0.1:9', servico.chave);
		expect(await conferirMidiasEmPreparo(ctx.db)).toBe(0);
		expect(await noBanco(id)).toEqual({ situacao: 'processando', largura: null });

		// A cada 10 minutos, junto com a manutenção.
		configurarAmbienteMidias(servico.url, servico.chave);
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
		try {
			iniciarManutencao(() => ctx.db);
			vi.advanceTimersByTime(10 * 60_000);
			await vi.waitFor(async () =>
				expect(await noBanco(id)).toEqual({ situacao: 'pronta', largura: 320 })
			);
		} finally {
			pararManutencao();
			vi.useRealTimers();
		}
	});

	it('sem o serviço configurado, adicionar dá 503 com a mensagem', async () => {
		limparAmbienteMidias();
		expect(await criar(ciclano, { tipo: 'foto', bytes: 1000 })).toEqual({
			status: 503,
			corpo: { erro: 'Fotos e vídeos ainda não estão configurados no servidor.' }
		});
		expect((await lista(ciclano)).status).toBe(200);
	});

	it('quem não vê o evento recebe 403 na lista', async () => {
		const res = await lista(fulana);
		expect(res).toEqual({ status: 403, corpo: { erro: 'Sem permissão para ver este evento.' } });
		expect(await criar(fulana, { tipo: 'foto', bytes: 1000 })).toEqual({
			status: 403,
			corpo: { erro: 'Sem permissão para ver este evento.' }
		});
	});

	it('com o serviço fora do ar, a lista responde e a mídia segue processando', async () => {
		const outro = await subirServicoMidias();
		configurarAmbienteMidias(outro.url, outro.chave);
		const id = await enviarFoto(ciclano, await foto());
		await terminarNoServico(id);
		await outro.fechar();

		const fora = await lista(ciclano);
		expect(fora.status).toBe(200);
		expect(fora.corpo.itens.find((i) => i.id === id)).toMatchObject({
			situacao: 'processando',
			urls: {}
		});

		// Um serviço que não conhece a mídia (volume trocado, arquivo perdido): vira recusada.
		configurarAmbienteMidias(servico.url, servico.chave);
		const item = (await lista(ciclano)).corpo.itens.find((i) => i.id === id);
		expect(item).toMatchObject({
			situacao: 'recusada',
			motivo: 'Não foi possível preparar este arquivo.'
		});
	});
});
