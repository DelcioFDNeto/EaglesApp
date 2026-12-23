/**
 * A sessão dura enquanto é usada: `POST /api/auth/renovar` estende o prazo de quem abre o app, sem
 * passar de um ano da entrada, e nunca reabre o que foi encerrado.
 */

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { eq, sql } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { emitirToken } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	invite as inviteTable,
	person as personTable,
	personRole as personRoleTable,
	session as sessionTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { issueInvite } from '../../src/lib/server/auth/invite';
import { revokeSession } from '../../src/lib/server/auth/session';
import { resetRateLimits } from '../../src/lib/server/auth/ratelimit';
import { resetEnvCache } from '../../src/lib/server/env';

import * as renovarRoute from '../../src/routes/api/auth/renovar/+server';
import * as conviteRoute from '../../src/routes/api/auth/convite/[token]/+server';
import * as meRoute from '../../src/routes/api/auth/me/+server';
import * as sessoesRoute from '../../src/routes/api/sessoes/+server';

const DIA = 86_400_000;
const MIGRACAO = 'src/lib/server/db/migrations/0050_sessao_e_pedido_de_senha.sql';

let ctx: BancoDeTeste;

function evento(
	method: string,
	path: string,
	opts: { token?: string; body?: unknown; params?: Record<string, string> } = {}
) {
	return {
		request: new Request(`https://app.eagles.test${path}`, {
			method,
			headers: {
				'Content-Type': 'application/json',
				...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {})
			},
			body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
		}),
		params: opts.params ?? {},
		locals: {},
		url: new URL(`https://app.eagles.test${path}`),
		getClientAddress: () => '203.0.113.20'
	} as any;
}

let contador = 0;

async function criarPessoa(comConta = true) {
	contador += 1;
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: `Fulano de Tal ${contador}` })
		.returning({ id: personTable.id });
	if (comConta) {
		await ctx.db
			.insert(userAccountTable)
			.values({ personId: p!.id, email: `fulano${contador}@eagles.test`, passwordHash: 'x' });
	}
	await ctx.db
		.insert(personRoleTable)
		.values({ personId: p!.id, roleId: ctx.papeis.membro!, scopeType: 'self', scopeId: null });
	return p!.id;
}

/** Sessão aberta há `haDias` que acaba em `faltamDias`. */
async function sessaoDe(personId: string, haDias: number, faltamDias: number) {
	const { token, sessionId } = await emitirToken(ctx.db, personId);
	await ctx.db
		.update(sessionTable)
		.set({
			createdAt: new Date(Date.now() - haDias * DIA),
			expiresAt: new Date(Date.now() + faltamDias * DIA)
		})
		.where(eq(sessionTable.id, sessionId));
	return { token, sessionId };
}

async function linhaDaSessao(id: string) {
	const [linha] = await ctx.db.select().from(sessionTable).where(eq(sessionTable.id, id));
	return linha!;
}

async function contaDe(personId: string) {
	const [conta] = await ctx.db
		.select()
		.from(userAccountTable)
		.where(eq(userAccountTable.personId, personId));
	return conta!;
}

async function renovar(token?: string) {
	const res = await renovarRoute.POST(evento('POST', '/api/auth/renovar', { token }));
	return { status: res.status, corpo: await res.json() };
}

const statusDoMe = async (token: string) =>
	(await meRoute.GET(evento('GET', '/api/auth/me', { token }))).status;

const diasAte = (data: Date) => (data.getTime() - Date.now()) / DIA;

describe('sessão que dura enquanto é usada', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	beforeEach(() => resetRateLimits());

	it('estende o prazo e devolve um token que vence junto com a sessão', async () => {
		const personId = await criarPessoa();
		const { token, sessionId } = await sessaoDe(personId, 27, 3);

		const { status, corpo } = await renovar(token);

		expect(status).toBe(200);
		const linha = await linhaDaSessao(sessionId);
		expect(diasAte(linha.expiresAt)).toBeCloseTo(30, 1);

		const lido = jwt.decode(corpo.token) as Record<string, unknown>;
		expect(lido).toMatchObject({ personId, sessionId });
		expect(Math.abs((lido.exp as number) * 1000 - linha.expiresAt.getTime())).toBeLessThan(2_000);

		expect(await statusDoMe(corpo.token)).toBe(200);
		// Outra aba ainda com o token de antes continua valendo: é a mesma sessão.
		expect(await statusDoMe(token)).toBe(200);
	});

	it('para em um ano depois da entrada, mesmo para quem usa todo dia', async () => {
		const personId = await criarPessoa();
		const { token, sessionId } = await sessaoDe(personId, 350, 2);

		expect((await renovar(token)).status).toBe(200);

		const linha = await linhaDaSessao(sessionId);
		expect(diasAte(linha.expiresAt)).toBeGreaterThan(14);
		expect(diasAte(linha.expiresAt)).toBeLessThan(17);
	});

	it('não reabre sessão encerrada, vencida ou de conta desativada', async () => {
		const encerrada = await sessaoDe(await criarPessoa(), 1, 29);
		await revokeSession(ctx.db, encerrada.sessionId);
		expect((await renovar(encerrada.token)).status).toBe(401);

		const vencida = await sessaoDe(await criarPessoa(), 31, -1);
		expect((await renovar(vencida.token)).status).toBe(401);
		expect(diasAte((await linhaDaSessao(vencida.sessionId)).expiresAt)).toBeLessThan(0);

		const desativada = await criarPessoa();
		const dela = await sessaoDe(desativada, 1, 29);
		await ctx.db
			.update(userAccountTable)
			.set({ disabledAt: new Date() })
			.where(eq(userAccountTable.personId, desativada));
		expect((await renovar(dela.token)).status).toBe(401);

		expect((await renovar()).status).toBe(401);
	});

	it('com senha provisória não renova, e também não desconecta a pessoa', async () => {
		const personId = await criarPessoa();
		const { token, sessionId } = await sessaoDe(personId, 1, 5);
		await ctx.db
			.update(userAccountTable)
			.set({ mustChangePassword: true })
			.where(eq(userAccountTable.personId, personId));

		const { status, corpo } = await renovar(token);

		expect(status).toBe(200);
		expect(corpo).toEqual({ token: null });
		expect(diasAte((await linhaDaSessao(sessionId)).expiresAt)).toBeCloseTo(5, 1);
	});

	it('Aparelhos conectados diz quando cada um foi usado', async () => {
		const personId = await criarPessoa();
		const parado = await sessaoDe(personId, 20, 10);
		const emUso = await sessaoDe(personId, 25, 5);
		const { corpo } = await renovar(emUso.token);

		const res = await sessoesRoute.GET(evento('GET', '/api/sessoes', { token: corpo.token }));
		const lista: { id: string; criadaEm: string; usadaEm: string }[] = await res.json();
		const usadaHa = (id: string) => -diasAte(new Date(lista.find((s) => s.id === id)!.usadaEm));

		expect(usadaHa(emUso.sessionId)).toBeCloseTo(0, 1);
		expect(usadaHa(parado.sessionId)).toBeCloseTo(20, 1);
	});

	describe('último acesso', () => {
		it('conta o uso do app, e não só a tela de entrada', async () => {
			const personId = await criarPessoa();
			const { token } = await sessaoDe(personId, 10, 20);
			await ctx.db
				.update(userAccountTable)
				.set({ lastLoginAt: new Date(Date.now() - 10 * DIA) })
				.where(eq(userAccountTable.personId, personId));

			await renovar(token);

			expect(diasAte((await contaDe(personId)).lastLoginAt!)).toBeCloseTo(0, 1);
		});

		it('conta o convite aceito', async () => {
			const personId = await criarPessoa(false);
			const { token } = await issueInvite(ctx.db, {
				teamId: ctx.teamId,
				personId,
				createdByPersonId: personId
			});
			const res = await conviteRoute.POST(
				evento('POST', `/api/auth/convite/${token}`, {
					params: { token },
					body: { senha: 'Uma frase longa', confirmacao: 'Uma frase longa' }
				})
			);
			expect(res.status).toBe(201);
			expect((await contaDe(personId)).lastLoginAt).not.toBeNull();
		});

		it('a migração acerta quem aparecia como "Nunca entrou"', async () => {
			const usou = await criarPessoa();
			const { sessionId } = await emitirToken(ctx.db, usou);
			const convidada = await criarPessoa();
			const entrou = await criarPessoa();
			const nunca = await criarPessoa();
			const ontem = new Date(Date.now() - DIA);
			await ctx.db.insert(inviteTable).values({
				teamId: ctx.teamId,
				personId: convidada,
				tokenHash: 'convite-usado',
				expiresAt: new Date(Date.now() + DIA),
				usedAt: ontem
			});
			await ctx.db.update(userAccountTable).set({ lastLoginAt: null });
			await ctx.db
				.update(userAccountTable)
				.set({ lastLoginAt: ontem })
				.where(eq(userAccountTable.personId, entrou));

			// Roda de novo o arquivo inteiro: em produção ele também passa por um banco com dados.
			for (const comando of readFileSync(MIGRACAO, 'utf8').split('--> statement-breakpoint')) {
				await ctx.db.execute(sql.raw(comando));
			}

			expect((await contaDe(usou)).lastLoginAt).toEqual((await linhaDaSessao(sessionId)).createdAt);
			expect((await contaDe(convidada)).lastLoginAt).toEqual(ontem);
			expect((await contaDe(entrou)).lastLoginAt).toEqual(ontem);
			expect((await contaDe(nunca)).lastLoginAt).toBeNull();
		});
	});
});
