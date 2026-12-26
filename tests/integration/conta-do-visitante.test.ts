/**
 * O que o menu oferece a quem só vê eventos precisa abrir: as preferências de aviso e os aparelhos
 * da própria conta. O perfil fica fora do papel de visitante (EM-13).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
	notificationPreference,
	personRole,
	session,
	userAccount
} from '../../src/lib/server/db/schema';
import * as preferenciasRoute from '../../src/routes/api/comunicacao/preferencias/+server';
import * as sessoesRoute from '../../src/routes/api/sessoes/+server';
import * as revogarRoute from '../../src/routes/api/sessoes/revogar-outras/+server';
import * as perfilRoute from '../../src/routes/api/pessoas/me/+server';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { tokenPara } from './helpers/token';

const PREFERENCIAS = {
	announcementsEnabled: true,
	eventRemindersEnabled: true,
	rsvpRemindersEnabled: false,
	responsibilityRemindersEnabled: true,
	quietStartHour: 21,
	quietEndHour: 8
};

let ctx: BancoDeTeste;
let visitante: { id: string; token: string };
let outra: { id: string; token: string };

/** Chama a rota como o navegador chama, com o token da pessoa. */
async function chamar(
	rota: unknown,
	metodo: string,
	caminho: string,
	token: string,
	corpo?: object
) {
	const evento = {
		request: req(metodo, caminho, token, corpo),
		url: new URL(`https://app.eagles.test${caminho}`),
		params: {},
		locals: {},
		getClientAddress: () => '198.51.100.7'
	};
	const resposta: Response = await (rota as Record<string, any>)[metodo](evento);
	return { status: resposta.status, corpo: await resposta.json() };
}

/** As sessões vivas da pessoa, direto do banco. */
async function sessoesVivas(personId: string): Promise<number> {
	const linhas = await ctx.db
		.select({ revogada: session.revokedAt })
		.from(session)
		.innerJoin(userAccount, eq(userAccount.id, session.accountId))
		.where(eq(userAccount.personId, personId));
	return linhas.filter((l) => l.revogada === null).length;
}

describe('a conta de quem só vê eventos', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
		visitante = await criarPessoaComPapel(
			ctx,
			'Fulana Prado',
			'fulana@eagles.test',
			'visitante',
			'self'
		);
		outra = await criarPessoaComPapel(
			ctx,
			'Ciclano Souza',
			'ciclano@eagles.test',
			'visitante',
			'self'
		);
	});

	afterAll(async () => {
		setTestDatabase(null);
		await ctx.fechar();
	});

	it('lê e guarda as próprias preferências de aviso, sem mexer nas de mais ninguém', async () => {
		const caminho = '/api/comunicacao/preferencias';
		const antes = await chamar(preferenciasRoute, 'GET', caminho, visitante.token);
		expect(antes.status).toBe(200);
		expect(antes.corpo.preferencias.quietStartHour).toBe(22);

		const salvo = await chamar(preferenciasRoute, 'PUT', caminho, visitante.token, PREFERENCIAS);
		expect(salvo.status).toBe(200);
		const depois = await chamar(preferenciasRoute, 'GET', caminho, visitante.token);
		expect(depois.corpo.preferencias).toMatchObject(PREFERENCIAS);

		const guardadas = await ctx.db.select().from(notificationPreference);
		expect(guardadas.map((p) => p.personId)).toEqual([visitante.id]);
	});

	it('vê os próprios aparelhos e desconecta só os outros dele', async () => {
		await tokenPara(ctx.db, visitante.id);
		expect(await sessoesVivas(visitante.id)).toBe(2);

		const lista = await chamar(sessoesRoute, 'GET', '/api/sessoes', visitante.token);
		expect(lista.status).toBe(200);
		expect(lista.corpo).toHaveLength(2);
		expect(lista.corpo.filter((s: { atual: boolean }) => s.atual)).toHaveLength(1);

		const fora = await chamar(revogarRoute, 'POST', '/api/sessoes/revogar-outras', visitante.token);
		expect(fora.status).toBe(200);
		expect(fora.corpo.revogadas).toBe(1);
		expect(await sessoesVivas(visitante.id)).toBe(1);
		expect(await sessoesVivas(outra.id)).toBe(1);
	});

	it('não abre o perfil, que é de quem entrou para a equipe', async () => {
		const perfil = await chamar(perfilRoute, 'GET', '/api/pessoas/me', visitante.token);
		expect(perfil.status).toBe(403);
	});

	it('sem papel nenhum, a conta continua fechada', async () => {
		const semPapel = await criarPessoaComPapel(
			ctx,
			'Beltrano Reis',
			'beltrano@eagles.test',
			'visitante',
			'self'
		);
		await ctx.db.delete(personRole).where(eq(personRole.personId, semPapel.id));
		for (const [rota, metodo, caminho] of [
			[preferenciasRoute, 'GET', '/api/comunicacao/preferencias'],
			[preferenciasRoute, 'PUT', '/api/comunicacao/preferencias'],
			[sessoesRoute, 'GET', '/api/sessoes'],
			[revogarRoute, 'POST', '/api/sessoes/revogar-outras']
		] as const) {
			const corpo = metodo === 'PUT' ? PREFERENCIAS : undefined;
			const { status } = await chamar(rota, metodo, caminho, semPapel.token, corpo);
			expect(status, `${metodo} ${caminho}`).toBe(403);
		}
	});
});
