/**
 * Integração das melhorias de Eventos:
 *   - `locationUrl` (Google Maps) no POST/PATCH/GET e séries recorrentes;
 *   - `locaisRecentes` e `iaAtiva` em `GET /api/eventos/opcoes`;
 *   - `GET /api/eventos/cep/[cep]` (RBAC + validação);
 *   - `POST /api/eventos/ia-texto` (RBAC, feature flag, variações e log).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { hashPassword } from '../../src/lib/server/auth/password';
import {
	aiInteractionLog,
	event as eventTable,
	eventType,
	featureFlag,
	person as personTable,
	personRole as personRoleTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';

import * as eventosRoute from '../../src/routes/api/eventos/+server';
import * as eventoRoute from '../../src/routes/api/eventos/[id]/+server';
import * as opcoesRoute from '../../src/routes/api/eventos/opcoes/+server';
import * as cepRoute from '../../src/routes/api/eventos/cep/[cep]/+server';
import * as iaTextoRoute from '../../src/routes/api/eventos/ia-texto/+server';

let ctx: BancoDeTeste;
let liderToken: string;
let membroToken: string;
let tipoPgId: string;

function req(method: string, path: string, token: string, body?: unknown): Request {
	return new Request(`https://app.eagles.test${path}`, {
		method,
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
		body: body !== undefined ? JSON.stringify(body) : undefined
	});
}

describe('API de Eventos — Maps, locais recentes, CEP e textos com IA', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const senhaHash = await hashPassword('senha12345');

		const [lider] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Líder Eventos' })
			.returning({ id: personTable.id });
		await ctx.db.insert(userAccountTable).values({
			personId: lider!.id,
			email: 'lider-ev@eagles.test',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: lider!.id,
			roleId: ctx.papeis.lider!,
			scopeType: 'global',
			scopeId: null
		});
		liderToken = await tokenPara(ctx.db, lider!.id);

		const [membro] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Membro Eventos' })
			.returning({ id: personTable.id });
		await ctx.db.insert(userAccountTable).values({
			personId: membro!.id,
			email: 'membro-ev@eagles.test',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: membro!.id,
			roleId: ctx.papeis.membro!,
			scopeType: 'self',
			scopeId: null
		});
		membroToken = await tokenPara(ctx.db, membro!.id);

		const [tipo] = await ctx.db
			.insert(eventType)
			.values({ teamId: ctx.teamId, name: 'PG (Pequeno Grupo)', slug: 'pg' })
			.returning({ id: eventType.id });
		tipoPgId = tipo!.id;
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('grava, edita, limpa e propaga locationUrl em eventos e séries; recusa URL insegura', async () => {
		const resInvalido = await eventosRoute.POST({
			request: req('POST', '/api/eventos', liderToken, {
				eventTypeId: tipoPgId,
				title: 'PG Link Ruim',
				startsAt: new Date(Date.now() + 86_400_000).toISOString(),
				location: 'Casa A',
				locationUrl: 'javascript:alert(1)'
			}),
			locals: {}
		} as never);
		expect(resInvalido.status).toBe(400);

		const resCriado = await eventosRoute.POST({
			request: req('POST', '/api/eventos', liderToken, {
				eventTypeId: tipoPgId,
				title: 'PG Casa do Fulano',
				startsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
				location: 'Rua das Acácias, 100 - Centro (Casa do Fulano)',
				locationUrl: 'https://maps.app.goo.gl/exemplo123',
				recorrencia: { frequencia: 'semanal' }
			}),
			locals: {}
		} as never);
		expect(resCriado.status).toBe(201);
		const criado = await resCriado.json();
		const id = criado.evento.id as string;
		expect(criado.evento.locationUrl).toBe('https://maps.app.goo.gl/exemplo123');

		// Ocorrências da série herdam o link do mapa.
		const serieEventos = await ctx.db
			.select({ url: eventTable.locationUrl })
			.from(eventTable)
			.where(eq(eventTable.seriesId, criado.serie.id));
		expect(serieEventos.length).toBeGreaterThan(1);
		expect(serieEventos.every((e) => e.url === 'https://maps.app.goo.gl/exemplo123')).toBe(true);

		// GET /api/eventos/opcoes devolve locaisRecentes deduplicados com o link.
		const resOpcoes = await opcoesRoute.GET({
			request: req('GET', '/api/eventos/opcoes', liderToken),
			locals: {}
		} as never);
		expect(resOpcoes.status).toBe(200);
		const opcoes = await resOpcoes.json();
		expect(opcoes.locaisRecentes).toEqual([
			{
				local: 'Rua das Acácias, 100 - Centro (Casa do Fulano)',
				localUrl: 'https://maps.app.goo.gl/exemplo123'
			}
		]);
		expect(opcoes.iaAtiva).toBe(false);

		// PATCH limpa locationUrl com null.
		const resPatch = await eventoRoute.PATCH({
			request: req('PATCH', `/api/eventos/${id}`, liderToken, { locationUrl: null }),
			params: { id },
			locals: {}
		} as never);
		expect(resPatch.status).toBe(200);

		const resDetalhe = await eventoRoute.GET({
			request: req('GET', `/api/eventos/${id}`, liderToken),
			params: { id },
			url: new URL(`https://app.eagles.test/api/eventos/${id}`),
			locals: {}
		} as never);
		const detalhe = await resDetalhe.json();
		expect(detalhe.evento.locationUrl).toBeNull();
	});

	it('GET /api/eventos/cep/[cep] protege por permissão e valida formato', async () => {
		const resMembro = await cepRoute.GET({
			request: req('GET', '/api/eventos/cep/12345678', membroToken),
			params: { cep: '12345678' },
			locals: {}
		} as never);
		expect(resMembro.status).toBe(403);

		const resCurto = await cepRoute.GET({
			request: req('GET', '/api/eventos/cep/123', liderToken),
			params: { cep: '123' },
			locals: {}
		} as never);
		expect(resCurto.status).toBe(400);
	});

	it('POST /api/eventos/ia-texto exige permissão + flag ia_assistente, varia textos e registra log', async () => {
		// Membro não gerencia eventos → 403.
		const resMembro = await iaTextoRoute.POST({
			request: req('POST', '/api/eventos/ia-texto', membroToken, {
				tipo: 'convite',
				titulo: 'PG',
				tom: 'acolhedor'
			}),
			locals: {}
		} as never);
		expect(resMembro.status).toBe(403);

		// Flag desligada → 403.
		const resDesligada = await iaTextoRoute.POST({
			request: req('POST', '/api/eventos/ia-texto', liderToken, {
				tipo: 'convite',
				titulo: 'PG de Sexta',
				tom: 'acolhedor'
			}),
			locals: {}
		} as never);
		expect(resDesligada.status).toBe(403);

		// Liga ia_assistente e gera 2 variações distintas de convite + 1 descrição.
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'ia_assistente', enabled: true })
			.onConflictDoUpdate({
				target: [featureFlag.teamId, featureFlag.key],
				set: { enabled: true }
			});

		const basePayload = {
			tipo: 'convite',
			titulo: 'PG de Sexta',
			ehPg: true,
			inicio: '2026-12-18T22:00:00.000Z',
			local: 'Rua das Acácias, 100 - Centro (Casa do Fulano)',
			localUrl: 'https://maps.app.goo.gl/exemplo123',
			tom: 'acolhedor'
		};

		const r1 = await iaTextoRoute.POST({
			request: req('POST', '/api/eventos/ia-texto', liderToken, { ...basePayload, variacao: 0 }),
			locals: {}
		} as never);
		expect(r1.status).toBe(200);
		const d1 = await r1.json();
		expect(d1.texto).toContain('🗺️ Mapa: https://maps.app.goo.gl/exemplo123');

		const r2 = await iaTextoRoute.POST({
			request: req('POST', '/api/eventos/ia-texto', liderToken, {
				...basePayload,
				variacao: 1,
				textoAnterior: d1.texto,
				anteriores: [d1.texto]
			}),
			locals: {}
		} as never);
		expect(r2.status).toBe(200);
		const d2 = await r2.json();
		expect(d2.texto).not.toBe(d1.texto);
		expect(d2.texto).toContain('📍 Local: Rua das Acácias, 100 - Centro (Casa do Fulano)');

		const rDesc = await iaTextoRoute.POST({
			request: req('POST', '/api/eventos/ia-texto', liderToken, {
				tipo: 'descricao',
				titulo: 'Reencontro Outside',
				tipoEvento: 'Reencontro Outside',
				tom: 'animado'
			}),
			locals: {}
		} as never);
		expect(rDesc.status).toBe(200);
		expect((await rDesc.json()).texto.length).toBeGreaterThan(20);

		const logs = await ctx.db
			.select({ kind: aiInteractionLog.kind })
			.from(aiInteractionLog)
			.where(eq(aiInteractionLog.teamId, ctx.teamId));
		expect(logs.map((l) => l.kind)).toEqual(
			expect.arrayContaining(['convite_evento', 'descricao_evento'])
		);
	});
});
