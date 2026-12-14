/**
 * Categorias do PG: o PG não usa responsável geral; cada categoria recebe uma
 * pessoa do app ou um nome digitado.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, isNotNull } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { hashPassword } from '../../src/lib/server/auth/password';
import {
	event as eventTable,
	eventType,
	person as personTable,
	personRole as personRoleTable,
	responsabilidade,
	team,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { garantirCategoriasPg } from '../../src/lib/server/eventos/categorias';

import * as eventosRoute from '../../src/routes/api/eventos/+server';
import * as eventoRoute from '../../src/routes/api/eventos/[id]/+server';
import * as opcoesRoute from '../../src/routes/api/eventos/opcoes/+server';
import * as escalasRoute from '../../src/routes/api/escalas/+server';
import * as respRoute from '../../src/routes/api/responsabilidades/+server';
import * as respIdRoute from '../../src/routes/api/responsabilidades/[id]/+server';

let ctx: BancoDeTeste;
let liderId: string;
let token: string;
let tipoPgId: string;
let tipoCultoId: string;

function req(method: string, path: string, body?: unknown): Request {
	return new Request(`https://app.eagles.test${path}`, {
		method,
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
		body: body !== undefined ? JSON.stringify(body) : undefined
	});
}

async function criarEvento(eventTypeId: string, extra: Record<string, unknown> = {}) {
	const res = await eventosRoute.POST({
		request: req('POST', '/api/eventos', {
			eventTypeId,
			title: 'PG na casa de Fulano',
			startsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
			...extra
		}),
		locals: {}
	} as never);
	expect(res.status).toBe(201);
	return ((await res.json()) as { evento: { id: string } }).evento.id;
}

async function lerEvento(id: string) {
	const res = await eventoRoute.GET({
		request: req('GET', `/api/eventos/${id}`),
		params: { id },
		url: new URL(`https://app.eagles.test/api/eventos/${id}`),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return res.json();
}

async function responsavelNoBanco(id: string) {
	const [linha] = await ctx.db
		.select({ r: eventTable.responsiblePersonId })
		.from(eventTable)
		.where(eq(eventTable.id, id));
	return linha!.r;
}

async function categoriasPg() {
	return ctx.db
		.select({ id: responsabilidade.id, nome: responsabilidade.nome })
		.from(responsabilidade)
		.where(and(eq(responsabilidade.teamId, ctx.teamId), isNotNull(responsabilidade.tipoEventoId)))
		.orderBy(responsabilidade.ordem);
}

describe('categorias do PG (servidor)', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const [p] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Líder Ciclano' })
			.returning({ id: personTable.id });
		liderId = p!.id;
		await ctx.db.insert(userAccountTable).values({
			personId: liderId,
			email: 'ciclano@eagles.test',
			passwordHash: await hashPassword('senha12345')
		});
		await ctx.db.insert(personRoleTable).values({
			personId: liderId,
			roleId: ctx.papeis.lider!,
			scopeType: 'global',
			scopeId: null
		});
		token = await tokenPara(ctx.db, liderId);

		const tipos = await ctx.db
			.insert(eventType)
			.values([
				{ teamId: ctx.teamId, name: 'PG (Pequeno Grupo)', slug: 'pg' },
				{ teamId: ctx.teamId, name: 'Culto de Jovens', slug: 'culto' }
			])
			.returning({ id: eventType.id });
		tipoPgId = tipos[0]!.id;
		tipoCultoId = tipos[1]!.id;
		await garantirCategoriasPg(ctx.db, ctx.teamId);
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('PG nasce sem responsável por padrão e traz as 5 categorias', async () => {
		const id = await criarEvento(tipoPgId);
		expect(await responsavelNoBanco(id)).toBeNull();

		const corpo = await lerEvento(id);
		expect(corpo.evento.usaCategorias).toBe(true);
		expect(corpo.evento.ehPg).toBe(true);
		expect(corpo.categorias).toHaveLength(5);
		expect(corpo.categorias.map((c: { nome: string }) => c.nome)).toEqual([
			'Convite',
			'Dinâmica',
			'Momento de oração',
			'Mensagem',
			'Divisão das comidas'
		]);
		expect(corpo.categorias.every((c: { itens: unknown[] }) => c.itens.length === 0)).toBe(true);
	});

	it('evento de tipo sem categorias também nasce sem responsável por padrão (e aceita responsável opcional)', async () => {
		const idSem = await criarEvento(tipoCultoId);
		expect(await responsavelNoBanco(idSem)).toBeNull();
		const corpo = await lerEvento(idSem);
		expect(corpo.evento.usaCategorias).toBe(false);
		expect(corpo.evento.ehPg).toBe(false);
		expect(corpo.categorias).toBeNull();

		const idCom = await criarEvento(tipoCultoId, { responsiblePersonId: liderId });
		expect(await responsavelNoBanco(idCom)).toBe(liderId);
	});

	it('responsável geral é opcional também em tipo com categorias (definir, preservar e limpar)', async () => {
		const id = await criarEvento(tipoPgId, { responsiblePersonId: liderId });
		expect(await responsavelNoBanco(id)).toBe(liderId);

		const resTitulo = await eventoRoute.PATCH({
			request: req('PATCH', `/api/eventos/${id}`, { title: 'PG de Sexta' }),
			params: { id },
			locals: {}
		} as never);
		expect(resTitulo.status).toBe(200);
		expect(await responsavelNoBanco(id)).toBe(liderId);

		const resLimpar = await eventoRoute.PATCH({
			request: req('PATCH', `/api/eventos/${id}`, { responsiblePersonId: null }),
			params: { id },
			locals: {}
		} as never);
		expect(resLimpar.status).toBe(200);
		expect(await responsavelNoBanco(id)).toBeNull();
	});

	it('categorias trazem pessoa e nome digitado', async () => {
		const id = await criarEvento(tipoPgId);
		const [convite, , , , comidas] = await categoriasPg();
		for (const corpo of [
			{ responsabilidadeId: convite!.id, personId: liderId },
			{ responsabilidadeId: comidas!.id, nomeLivre: 'todos' }
		]) {
			const res = await escalasRoute.POST({
				request: req('POST', '/api/escalas', { eventoId: id, ...corpo }),
				locals: {}
			} as never);
			expect(res.status).toBe(201);
		}

		const { categorias } = await lerEvento(id);
		expect(categorias[0].itens).toEqual([
			expect.objectContaining({ personId: liderId, nome: 'Líder Ciclano' })
		]);
		expect(categorias[4].itens).toEqual([
			expect.objectContaining({ personId: null, nome: 'todos' })
		]);
	});

	it('tipo com as categorias desativadas deixa de mostrar categorias e segue sem responsável por padrão', async () => {
		await ctx.db
			.update(responsabilidade)
			.set({ ativo: false })
			.where(eq(responsabilidade.tipoEventoId, tipoPgId));
		try {
			const id = await criarEvento(tipoPgId);
			expect(await responsavelNoBanco(id)).toBeNull();
			const corpo = await lerEvento(id);
			expect(corpo.evento.usaCategorias).toBe(false);
			expect(corpo.categorias).toBeNull();
		} finally {
			await ctx.db
				.update(responsabilidade)
				.set({ ativo: true })
				.where(eq(responsabilidade.tipoEventoId, tipoPgId));
		}
	});

	it('responsabilidade aceita tipo da equipe e recusa tipo de outra equipe', async () => {
		const res = await respRoute.POST({
			request: req('POST', '/api/responsabilidades', {
				nome: 'Louvor',
				tipoEventoId: tipoPgId
			}),
			locals: {}
		} as never);
		expect(res.status).toBe(201);
		const { responsabilidade: criada } = await res.json();
		expect(criada.tipoEventoId).toBe(tipoPgId);

		const [outraEquipe] = await ctx.db
			.insert(team)
			.values({ slug: 'vizinha', name: 'Vizinha' })
			.returning({ id: team.id });
		const [tipoDeFora] = await ctx.db
			.insert(eventType)
			.values({ teamId: outraEquipe!.id, name: 'PG', slug: 'pg' })
			.returning({ id: eventType.id });

		const resFora = await respIdRoute.PUT({
			request: req('PUT', `/api/responsabilidades/${criada.id}`, { tipoEventoId: tipoDeFora!.id }),
			params: { id: criada.id },
			locals: {}
		} as never);
		expect(resFora.status).toBe(404);
		expect((await resFora.json()).erro).toBe('Tipo de evento não encontrado.');

		const resSemTipo = await respIdRoute.PUT({
			request: req('PUT', `/api/responsabilidades/${criada.id}`, { tipoEventoId: null }),
			params: { id: criada.id },
			locals: {}
		} as never);
		expect(resSemTipo.status).toBe(200);
		expect((await resSemTipo.json()).responsabilidade.tipoEventoId).toBeNull();
	});

	it('opções marcam o tipo que usa categorias', async () => {
		const res = await opcoesRoute.GET({
			request: req('GET', '/api/eventos/opcoes'),
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		const { tipos } = await res.json();
		const pg = tipos.find((t: { id: string }) => t.id === tipoPgId);
		const culto = tipos.find((t: { id: string }) => t.id === tipoCultoId);
		expect(pg.usaCategorias).toBe(true);
		expect(culto.usaCategorias).toBe(false);
	});
});
