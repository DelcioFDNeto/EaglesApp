/**
 * Escala com nome digitado: quem não tem cadastro no app (ou "todos") entra
 * na escala pelo nome, sem notificação, confirmação, troca ou "Minhas escalas".
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { count, eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { hashPassword } from '../../src/lib/server/auth/password';
import {
	escala,
	event as eventTable,
	eventType,
	group as groupTable,
	groupMember,
	notification,
	person as personTable,
	personRole as personRoleTable,
	responsabilidade,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';

import * as escalasRoute from '../../src/routes/api/escalas/+server';
import * as escalaIdRoute from '../../src/routes/api/escalas/[id]/+server';
import * as substitutosRoute from '../../src/routes/api/escalas/[id]/substitutos/+server';
import * as minhasEscalasRoute from '../../src/routes/api/escalas/minhas/+server';
import * as renderizarRoute from '../../src/routes/api/comunicacao/renderizar/+server';

const SEM_CONFIRMACAO = 'Itens com nome digitado não têm confirmação nem troca.';

let ctx: BancoDeTeste;
let liderId: string;
let membroId: string;
let tokenLider: string;
let eventoId: string;
let rConvite: string;
let rComidas: string;

function req(method: string, path: string, token: string, body?: unknown): Request {
	return new Request(`https://app.eagles.test${path}`, {
		method,
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
		body: body !== undefined ? JSON.stringify(body) : undefined
	});
}

async function criarPessoa(nome: string, email: string, roleId: string, scope: 'global' | 'self') {
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: personTable.id });
	await ctx.db.insert(userAccountTable).values({
		personId: p!.id,
		email,
		passwordHash: await hashPassword('senha12345')
	});
	await ctx.db
		.insert(personRoleTable)
		.values({ personId: p!.id, roleId, scopeType: scope, scopeId: null });
	return p!.id;
}

async function atribuir(corpo: Record<string, unknown>) {
	return escalasRoute.POST({
		request: req('POST', '/api/escalas', tokenLider, { eventoId, ...corpo }),
		locals: {}
	} as never);
}

async function notificacoes() {
	const [linha] = await ctx.db.select({ n: count() }).from(notification);
	return linha!.n;
}

describe('escala com nome digitado', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const [g] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG Azul', slug: 'pg-azul' })
			.returning({ id: groupTable.id });
		liderId = await criarPessoa(
			'Líder Ciclano',
			'ciclano@eagles.test',
			ctx.papeis.lider!,
			'global'
		);
		membroId = await criarPessoa(
			'Membro Beltrano',
			'beltrano@eagles.test',
			ctx.papeis.membro!,
			'self'
		);
		await ctx.db
			.insert(groupMember)
			.values({ groupId: g!.id, personId: membroId, roleKey: 'membro' });
		tokenLider = await tokenPara(ctx.db, liderId);

		const [te] = await ctx.db
			.insert(eventType)
			.values({ teamId: ctx.teamId, name: 'PG (Pequeno Grupo)', slug: 'pg' })
			.returning({ id: eventType.id });
		const [ev] = await ctx.db
			.insert(eventTable)
			.values({
				teamId: ctx.teamId,
				eventTypeId: te!.id,
				groupId: g!.id,
				title: 'PG na casa de Fulano',
				startsAt: new Date(Date.now() + 86_400_000)
			})
			.returning({ id: eventTable.id });
		eventoId = ev!.id;

		const resps = await ctx.db
			.insert(responsabilidade)
			.values([
				{ teamId: ctx.teamId, nome: 'Convite', ordem: 1 },
				{ teamId: ctx.teamId, nome: 'Divisão das comidas', ordem: 5 }
			])
			.returning({ id: responsabilidade.id });
		rConvite = resps[0]!.id;
		rComidas = resps[1]!.id;
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('líder atribui nome digitado a uma responsabilidade', async () => {
		const res = await atribuir({ responsabilidadeId: rComidas, nomeLivre: '  todos ' });
		expect(res.status).toBe(201);
		const { escala: criada } = await res.json();
		expect(criada.personId).toBeNull();
		expect(criada.nomeLivre).toBe('todos');
		expect(criada.status).toBe('confirmada');
	});

	it('mesmo nome na mesma responsabilidade do evento, sem diferença de maiúsculas, dá 400', async () => {
		const res = await atribuir({ responsabilidadeId: rComidas, nomeLivre: 'Todos' });
		expect(res.status).toBe(400);
		expect((await res.json()).erro).toBe('Este nome já está nesta responsabilidade neste evento.');
	});

	it('pessoa e nome juntos, ou nenhum dos dois, dão 400', async () => {
		for (const corpo of [
			{ responsabilidadeId: rConvite, personId: membroId, nomeLivre: 'Fulano' },
			{ responsabilidadeId: rConvite },
			{ responsabilidadeId: rConvite, nomeLivre: '   ' }
		]) {
			const res = await atribuir(corpo);
			expect(res.status).toBe(400);
			expect((await res.json()).erro).toBe('Informe uma pessoa do app ou um nome.');
		}
	});

	it('nome digitado não gera notificação', async () => {
		const antes = await notificacoes();
		const res = await atribuir({ responsabilidadeId: rConvite, nomeLivre: 'Beltrana (Lions)' });
		expect(res.status).toBe(201);
		expect(await notificacoes()).toBe(antes);
	});

	it('lista do evento traz o nome digitado em pessoaNome', async () => {
		const res = await escalasRoute.GET({
			request: req('GET', `/api/escalas?eventoId=${eventoId}`, tokenLider),
			url: new URL(`https://app.eagles.test/api/escalas?eventoId=${eventoId}`),
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		const { escalas } = await res.json();
		const todos = escalas.find((e: { nomeLivre: string | null }) => e.nomeLivre === 'todos');
		expect(todos).toMatchObject({ personId: null, pessoaNome: 'todos' });
	});

	it('Minhas escalas ignora item com nome digitado', async () => {
		const res = await atribuir({ responsabilidadeId: rConvite, personId: liderId });
		expect(res.status).toBe(201);
		const resMinhas = await minhasEscalasRoute.GET({
			request: req('GET', '/api/escalas/minhas', tokenLider),
			locals: {}
		} as never);
		const { escalas } = await resMinhas.json();
		expect(escalas).toHaveLength(1);
		expect(escalas[0].responsabilidadeId).toBe(rConvite);
	});

	it('troca, confirmação e substitutos de item com nome digitado dão 400', async () => {
		const [item] = await ctx.db
			.select({ id: escala.id })
			.from(escala)
			.where(eq(escala.nomeLivre, 'todos'));
		for (const corpo of [
			{ acao: 'confirmar' },
			{ acao: 'cumprida' },
			{ acao: 'trocar', novoPersonId: membroId }
		]) {
			const res = await escalaIdRoute.PATCH({
				request: req('PATCH', `/api/escalas/${item!.id}`, tokenLider, corpo),
				params: { id: item!.id },
				locals: {}
			} as never);
			expect(res.status).toBe(400);
			expect((await res.json()).erro).toBe(SEM_CONFIRMACAO);
		}
		const resSub = await substitutosRoute.GET({
			request: req('GET', `/api/escalas/${item!.id}/substitutos`, tokenLider),
			params: { id: item!.id },
			url: new URL(`https://app.eagles.test/api/escalas/${item!.id}/substitutos`),
			locals: {}
		} as never);
		expect(resSub.status).toBe(400);
		expect((await resSub.json()).erro).toBe(SEM_CONFIRMACAO);
	});

	it('{{escala}} inclui o nome digitado', async () => {
		const res = await renderizarRoute.POST({
			request: req('POST', '/api/comunicacao/renderizar', tokenLider, {
				conteudo: '{{escala}}',
				eventoId
			}),
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		const { texto } = await res.json();
		expect(texto).toContain('• Divisão das comidas: todos');
		expect(texto).toContain('• Convite: Líder Ciclano');
	});

	it('remover item com nome digitado funciona', async () => {
		const [item] = await ctx.db
			.select({ id: escala.id })
			.from(escala)
			.where(eq(escala.nomeLivre, 'todos'));
		const res = await escalaIdRoute.DELETE({
			request: req('DELETE', `/api/escalas/${item!.id}`, tokenLider),
			params: { id: item!.id },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		expect((await res.json()).ok).toBe(true);
		const restantes = await ctx.db.select().from(escala).where(eq(escala.id, item!.id));
		expect(restantes).toHaveLength(0);
	});
});
