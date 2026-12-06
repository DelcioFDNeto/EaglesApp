/**
 * API dos troféus do Hall da Fama: a estante (lista), o cadastro com a arte do evento e as
 * fotos, a edição e a exclusão (que levam junto os arquivos que saíram) e os eventos do ano
 * que o cadastro oferece.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, inArray } from 'drizzle-orm';
import {
	auditLog,
	event as eventTable,
	eventType,
	fileAsset
} from '../../src/lib/server/db/schema';
import { anoAtual } from '../../src/lib/shared/hall/regras';
import type { TrofeuApi } from '../../src/lib/shared/hall/tipos';
import * as trofeusRoute from '../../src/routes/api/hall/trofeus/+server';
import * as trofeuRoute from '../../src/routes/api/hall/trofeus/[id]/+server';
import * as eventosRoute from '../../src/routes/api/hall/eventos/+server';
import { montarCenarioHall, type CenarioHall } from './helpers/hall';

let c: CenarioHall;
let tipoId: string;

beforeAll(async () => {
	c = await montarCenarioHall();
	const [tipo] = await c.ctx.db
		.insert(eventType)
		.values({ teamId: c.ctx.teamId, name: 'Acampamento', slug: 'acampamento' })
		.returning({ id: eventType.id });
	tipoId = tipo!.id;
});

afterAll(async () => {
	await c.fechar();
});

const trofeu = (extra: Record<string, unknown> = {}) => ({
	nome: 'Campeões do Outside',
	ano: anoAtual() - 1,
	eventoId: null,
	eventoNome: 'Outside',
	forma: 'taca',
	emblema: 'barraca',
	metal: 'ouro',
	arte: null,
	texto: null,
	fotos: [],
	...extra
});

const listar = (token: string) => c.chamar(trofeusRoute, 'GET', '/api/hall/trofeus', token);
const criar = (token: string, corpo: unknown) =>
	c.chamar(trofeusRoute, 'POST', '/api/hall/trofeus', token, corpo);
const editar = (token: string, id: string, corpo: unknown) =>
	c.chamar(trofeuRoute, 'PUT', `/api/hall/trofeus/${id}`, token, corpo, { id });
const apagar = (token: string, id: string) =>
	c.chamar(trofeuRoute, 'DELETE', `/api/hall/trofeus/${id}`, token, undefined, { id });
const eventosDoAno = (token: string, ano: number | string) =>
	c.chamar(eventosRoute, 'GET', `/api/hall/eventos?ano=${ano}`, token);

async function imagem(scope: 'trofeu_arte' | 'trofeu_foto', largura?: number, altura?: number) {
	const { status, id } = await c.enviarImagem(c.tokens.conselheira, scope, largura, altura);
	expect(status).toBe(201);
	return id!;
}

async function novoEvento(titulo: string, inicio: string, extra: Record<string, unknown> = {}) {
	const [e] = await c.ctx.db
		.insert(eventTable)
		.values({
			teamId: c.ctx.teamId,
			eventTypeId: tipoId,
			title: titulo,
			startsAt: new Date(inicio),
			...extra
		})
		.returning({ id: eventTable.id });
	return e!.id;
}

/** Dos arquivos pedidos, os que ainda existem. */
async function existentes(ids: string[]) {
	const linhas = await c.ctx.db
		.select({ id: fileAsset.id })
		.from(fileAsset)
		.where(inArray(fileAsset.id, ids));
	return linhas.map((l) => l.id).sort();
}

const doTrofeu = (lista: TrofeuApi[], id: string) => lista.find((t) => t.id === id)!;

describe('API dos troféus', () => {
	it('o membro vê a estante e não cadastra; o visitante não vê', async () => {
		const doMembro = await listar(c.tokens.membro);
		expect(doMembro.status).toBe(200);
		expect(doMembro.corpo.podeGerenciar).toBe(false);

		expect(await criar(c.tokens.membro, trofeu())).toEqual({
			status: 403,
			corpo: { erro: 'Só líderes e conselheiros cadastram troféus.' }
		});
		expect(await listar(c.tokens.visitante)).toEqual({
			status: 403,
			corpo: { erro: 'Você não tem acesso ao Hall da Fama.' }
		});
	});

	it('a conselheira cadastra com arte, fotos e evento digitado, e a lista vem na ordem da estante', async () => {
		const arte = await imagem('trofeu_arte', 600, 800);
		const foto1 = await imagem('trofeu_foto');
		const foto2 = await imagem('trofeu_foto');

		const primeiro = await criar(
			c.tokens.conselheira,
			trofeu({
				arte: { arquivoId: arte, formato: 'retrato' },
				fotos: [foto2, foto1],
				texto: 'Primeiro lugar geral.'
			})
		);
		expect(primeiro.status).toBe(201);
		const segundo = await criar(
			c.tokens.conselheira,
			trofeu({ nome: 'Melhor torcida', eventoNome: null, forma: 'medalha', metal: 'prata' })
		);
		const doAno = await criar(
			c.tokens.conselheira,
			trofeu({ nome: 'Gincana da igreja', ano: anoAtual(), eventoNome: 'Gincana' })
		);

		const { status, corpo } = await listar(c.tokens.conselheira);
		expect(status).toBe(200);
		expect(corpo.podeGerenciar).toBe(true);
		const ids = [doAno.corpo.id, primeiro.corpo.id, segundo.corpo.id];
		expect(
			corpo.trofeus.map((t: TrofeuApi) => t.id).filter((id: string) => ids.includes(id))
		).toEqual(ids);

		expect(doTrofeu(corpo.trofeus, primeiro.corpo.id)).toEqual({
			id: primeiro.corpo.id,
			nome: 'Campeões do Outside',
			ano: anoAtual() - 1,
			evento: { titulo: 'Outside', id: null },
			forma: 'taca',
			emblema: 'barraca',
			metal: 'ouro',
			arte: { arquivoId: arte, url: `/api/arquivos/${arte}`, formato: 'retrato' },
			texto: 'Primeiro lugar geral.',
			fotos: [
				{ arquivoId: foto2, url: `/api/arquivos/${foto2}` },
				{ arquivoId: foto1, url: `/api/arquivos/${foto1}` }
			]
		});
		expect(doTrofeu(corpo.trofeus, segundo.corpo.id)).toMatchObject({
			evento: null,
			forma: 'medalha',
			metal: 'prata',
			arte: null,
			fotos: []
		});
	});

	it('o evento da agenda vira link só para quem pode vê-lo', async () => {
		const ano = anoAtual() - 1;
		const aberto = await novoEvento('Outside', `${ano}-07-20T12:00:00Z`);
		const restrito = await novoEvento('Reunião da liderança', `${ano}-08-10T12:00:00Z`, {
			audienceScope: 'people'
		});
		const comAberto = await criar(
			c.tokens.conselheira,
			trofeu({ nome: 'Campeões', eventoId: aberto, eventoNome: 'Nome digitado' })
		);
		const comRestrito = await criar(
			c.tokens.conselheira,
			trofeu({ nome: 'Liderança', eventoId: restrito, eventoNome: null })
		);
		expect(comAberto.status).toBe(201);
		expect(comRestrito.status).toBe(201);

		const doMembro = (await listar(c.tokens.membro)).corpo.trofeus;
		expect(doTrofeu(doMembro, comAberto.corpo.id).evento).toEqual({
			titulo: 'Outside',
			id: aberto
		});
		expect(doTrofeu(doMembro, comRestrito.corpo.id).evento).toEqual({
			titulo: 'Reunião da liderança',
			id: null
		});
		const daLider = (await listar(c.tokens.lider)).corpo.trofeus;
		expect(doTrofeu(daLider, comRestrito.corpo.id).evento).toEqual({
			titulo: 'Reunião da liderança',
			id: restrito
		});
	});

	it('evento que não é da equipe é recusado', async () => {
		expect(await criar(c.tokens.conselheira, trofeu({ eventoId: crypto.randomUUID() }))).toEqual({
			status: 400,
			corpo: { erro: 'Evento não encontrado.' }
		});
	});

	it('imagem que não é do Hall ou que já está em outro troféu é recusada', async () => {
		const [perfil] = await c.ctx.db
			.insert(fileAsset)
			.values({
				teamId: c.ctx.teamId,
				scope: 'perfil_foto',
				ownerPersonId: c.pessoas.conselheira,
				filename: 'eu.webp',
				mimeType: 'image/webp',
				sizeBytes: 4,
				dataBase64: 'AAAA',
				uploadedByPersonId: c.pessoas.conselheira
			})
			.returning({ id: fileAsset.id });
		const recusa = (erro: string) => ({ status: 400, corpo: { erro } });

		expect(
			await criar(
				c.tokens.conselheira,
				trofeu({ arte: { arquivoId: perfil!.id, formato: 'quadrado' } })
			)
		).toEqual(recusa('Imagem não encontrada.'));

		const arte = await imagem('trofeu_arte');
		expect(await criar(c.tokens.conselheira, trofeu({ fotos: [arte] }))).toEqual(
			recusa('Imagem não encontrada.')
		);
		const foto = await imagem('trofeu_foto');
		expect(await criar(c.tokens.conselheira, trofeu({ fotos: [foto, foto] }))).toEqual(
			recusa('Imagem não encontrada.')
		);

		const primeiro = await criar(c.tokens.conselheira, trofeu({ nome: 'Com foto', fotos: [foto] }));
		expect(primeiro.status).toBe(201);
		expect(await criar(c.tokens.conselheira, trofeu({ nome: 'Outro', fotos: [foto] }))).toEqual(
			recusa('Esta imagem já está em outro troféu.')
		);
	});

	it('nove fotos são recusadas', async () => {
		const nove = Array.from({ length: 9 }, () => crypto.randomUUID());
		const r = await criar(c.tokens.conselheira, trofeu({ fotos: nove }));
		expect(r.status).toBe(400);
		expect(r.corpo.erro).toBe('Dados inválidos.');
		expect(r.corpo.detalhes.fotos).toContain('No máximo 8 fotos.');
	});

	it('editar troca a arte e apaga a antiga; tirar uma foto apaga o arquivo', async () => {
		const arteVelha = await imagem('trofeu_arte');
		const fica = await imagem('trofeu_foto');
		const sai = await imagem('trofeu_foto');
		const criado = await criar(
			c.tokens.conselheira,
			trofeu({
				nome: 'Para editar',
				arte: { arquivoId: arteVelha, formato: 'paisagem' },
				fotos: [fica, sai]
			})
		);
		const id = criado.corpo.id as string;

		const arteNova = await imagem('trofeu_arte', 800, 800);
		expect(
			await editar(
				c.tokens.conselheira,
				id,
				trofeu({
					nome: 'Editado',
					arte: { arquivoId: arteNova, formato: 'quadrado' },
					fotos: [fica]
				})
			)
		).toEqual({ status: 200, corpo: { id } });

		expect(await existentes([arteVelha, sai, arteNova, fica])).toEqual([arteNova, fica].sort());
		const editado = doTrofeu((await listar(c.tokens.conselheira)).corpo.trofeus, id);
		expect(editado.nome).toBe('Editado');
		expect(editado.arte).toEqual({
			arquivoId: arteNova,
			url: `/api/arquivos/${arteNova}`,
			formato: 'quadrado'
		});
		expect(editado.fotos.map((f) => f.arquivoId)).toEqual([fica]);

		// Manter as próprias imagens não conta como "imagem de outro troféu".
		expect(
			(
				await editar(
					c.tokens.conselheira,
					id,
					trofeu({
						nome: 'De novo',
						arte: { arquivoId: arteNova, formato: 'quadrado' },
						fotos: [fica]
					})
				)
			).status
		).toBe(200);
		expect(await existentes([arteNova, fica])).toEqual([arteNova, fica].sort());

		expect(await editar(c.tokens.conselheira, crypto.randomUUID(), trofeu())).toEqual({
			status: 404,
			corpo: { erro: 'Troféu não encontrado.' }
		});
	});

	it('apagar o troféu apaga a arte e as fotos', async () => {
		const arte = await imagem('trofeu_arte');
		const foto = await imagem('trofeu_foto');
		const criado = await criar(
			c.tokens.conselheira,
			trofeu({ nome: 'Para apagar', arte: { arquivoId: arte, formato: 'paisagem' }, fotos: [foto] })
		);
		const id = criado.corpo.id as string;

		expect((await apagar(c.tokens.membro, id)).status).toBe(403);
		expect(await apagar(c.tokens.conselheira, id)).toEqual({ status: 200, corpo: { ok: true } });
		expect(await existentes([arte, foto])).toEqual([]);

		const registros = await c.ctx.db
			.select({ id: auditLog.id })
			.from(auditLog)
			.where(and(eq(auditLog.action, 'hall.trofeu_apagado'), eq(auditLog.entityId, id)));
		expect(registros).toHaveLength(1);
		expect((await apagar(c.tokens.conselheira, id)).status).toBe(404);
	});

	it('eventos do ano para o cadastro', async () => {
		const ano = anoAtual() - 2;
		const carnaval = await novoEvento('Retiro de carnaval', `${ano}-02-10T12:00:00Z`);
		const outside = await novoEvento('Outside', `${ano}-07-20T12:00:00Z`);
		await novoEvento('Cancelado', `${ano}-05-01T12:00:00Z`, {
			status: 'cancelled',
			cancelledAt: new Date()
		});
		// 22h de 31/12 em Brasília: ainda é o ano; 23h de 31/12 do ano anterior não é.
		const virada = await novoEvento('Virada', `${ano + 1}-01-01T01:00:00Z`);
		await novoEvento('Véspera', `${ano}-01-01T02:00:00Z`);

		const r = await eventosDoAno(c.tokens.conselheira, ano);
		expect(r.status).toBe(200);
		expect(r.corpo.eventos).toEqual([
			{
				id: virada,
				titulo: 'Virada',
				inicio: new Date(`${ano + 1}-01-01T01:00:00Z`).toISOString()
			},
			{ id: outside, titulo: 'Outside', inicio: new Date(`${ano}-07-20T12:00:00Z`).toISOString() },
			{
				id: carnaval,
				titulo: 'Retiro de carnaval',
				inicio: new Date(`${ano}-02-10T12:00:00Z`).toISOString()
			}
		]);

		expect((await eventosDoAno(c.tokens.membro, ano)).status).toBe(403);
		expect(await eventosDoAno(c.tokens.conselheira, 'abc')).toEqual({
			status: 400,
			corpo: { erro: 'Ano inválido.' }
		});
	});
});
