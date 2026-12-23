/** Conquistas guardadas no servidor, contra PGlite: só da própria pessoa, com o dia da primeira vez. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { conquista } from '../../src/lib/server/db/schema';
import { anonimizarPessoaDefinitivamente } from '../../src/lib/server/pessoas/remocao';
import * as conquistasRoute from '../../src/routes/api/conquistas/+server';
import * as perfilRoute from '../../src/routes/api/pessoas/me/+server';

type Pessoa = { id: string; token: string };

let ctx: BancoDeTeste;
let fulano: Pessoa;
let ciclano: Pessoa;

const guardar = (token: string, corpo: unknown) =>
	conquistasRoute.POST({
		request: req('POST', '/api/conquistas', token, corpo),
		locals: {}
	} as never) as Promise<Response>;

async function doPerfil(quem: Pessoa) {
	const res = await perfilRoute.GET({
		request: req('GET', '/api/pessoas/me', quem.token),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return (await res.json()).conquistas;
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	fulano = await criarPessoaComPapel(ctx, 'Fulano de Tal', 'fulano@eagles.test', 'membro', 'self');
	ciclano = await criarPessoaComPapel(ctx, 'Ciclano', 'ciclano@eagles.test', 'membro', 'self');
});

afterAll(async () => {
	setTestDatabase(null);
	await ctx.fechar();
});

beforeEach(async () => {
	await ctx.db.delete(conquista);
});

describe('conquistas no servidor', () => {
	const OUTUBRO = '2026-10-05T22:10:00.000Z';
	const NOVEMBRO = '2026-11-20T12:00:00.000Z';

	it('ficam no perfil da pessoa, com o dia, se o aparelho souber', async () => {
		expect(await doPerfil(fulano)).toEqual([]);
		const res = await guardar(fulano.token, {
			conquistas: [
				{ chave: 'chegada', em: null },
				{ chave: 'presenca', em: OUTUBRO }
			]
		});
		expect(res.status).toBe(204);
		await guardar(fulano.token, { conquistas: [{ chave: 'ficha-draft', em: NOVEMBRO }] });
		const guardadas = await doPerfil(fulano);
		expect(guardadas).toHaveLength(3);
		expect(guardadas).toEqual(
			expect.arrayContaining([
				{ chave: 'chegada', em: null },
				{ chave: 'presenca', em: OUTUBRO },
				{ chave: 'ficha-draft', em: NOVEMBRO }
			])
		);
		expect(await doPerfil(ciclano)).toEqual([]);
	});

	it('vale o dia da primeira vez, mesmo que outro aparelho mande de novo', async () => {
		await guardar(fulano.token, { conquistas: [{ chave: 'presenca', em: OUTUBRO }] });
		const res = await guardar(fulano.token, { conquistas: [{ chave: 'presenca', em: NOVEMBRO }] });
		expect(res.status).toBe(204);
		expect(await doPerfil(fulano)).toEqual([{ chave: 'presenca', em: OUTUBRO }]);
	});

	it('o aparelho com o relógio adiantado não guarda um dia que não chegou', async () => {
		const antes = Date.now();
		await guardar(fulano.token, {
			conquistas: [{ chave: 'presenca', em: new Date(antes + 40 * 86_400_000).toISOString() }]
		});
		const [guardada] = await doPerfil(fulano);
		expect(Date.parse(guardada.em)).toBeGreaterThanOrEqual(antes);
		expect(Date.parse(guardada.em)).toBeLessThanOrEqual(Date.now());
	});

	it.each([
		['sem corpo', undefined],
		['lista vazia', { conquistas: [] }],
		['conquista que não existe', { conquistas: [{ chave: 'campeao', em: null }] }],
		['data que não é data', { conquistas: [{ chave: 'presenca', em: 'ontem' }] }],
		['mais do que existem', { conquistas: Array(9).fill({ chave: 'presenca', em: null }) }]
	])('recusa %s', async (_caso, corpo) => {
		expect((await guardar(fulano.token, corpo)).status).toBe(400);
		expect(await doPerfil(fulano)).toEqual([]);
	});

	it('é sempre de quem está usando o app', async () => {
		await guardar(fulano.token, {
			personId: ciclano.id,
			conquistas: [{ chave: 'presenca', em: OUTUBRO, personId: ciclano.id }]
		});
		expect(await doPerfil(ciclano)).toEqual([]);
		expect(await doPerfil(fulano)).toHaveLength(1);
	});

	it('quem não tem perfil no app não guarda', async () => {
		const corpo = { conquistas: [{ chave: 'presenca', em: OUTUBRO }] };
		const visita = await criarPessoaComPapel(
			ctx,
			'Beltrano',
			'visita@eagles.test',
			'visitante',
			'self'
		);
		expect((await guardar(visita.token, corpo)).status).toBe(403);
		expect((await guardar('invalido', corpo)).status).toBe(401);
		expect(await ctx.db.select().from(conquista)).toEqual([]);
	});

	it('a exclusão definitiva apaga', async () => {
		const saiu = await criarPessoaComPapel(
			ctx,
			'Beltrana',
			'beltrana@eagles.test',
			'membro',
			'self'
		);
		const corpo = { conquistas: [{ chave: 'presenca', em: OUTUBRO }] };
		await guardar(saiu.token, corpo);
		await guardar(fulano.token, corpo);
		await anonimizarPessoaDefinitivamente(ctx.db, {
			personId: saiu.id,
			teamId: ctx.teamId,
			atorId: fulano.id,
			motivo: null
		});
		const guardadas = await ctx.db.select({ de: conquista.personId }).from(conquista);
		expect(guardadas).toEqual([{ de: fulano.id }]);
	});
});
