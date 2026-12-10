/**
 * Suporte a contas (Administração → Contas), remoção/restauração de pessoas e
 * troca da própria senha — contra PostgreSQL real (PGlite).
 *
 * O que importa provar aqui:
 *   - só quem tem `account.manage` (líder, Master) dá suporte, e ela é reservada;
 *   - cada ação tem o efeito prometido no LOGIN, não só no banco;
 *   - um líder não toma a conta de outro líder;
 *   - remover tira a pessoa de listas, do subgrupo e do acesso, e restaurar desfaz.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq, isNull } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { emitirToken } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	group as groupTable,
	groupMember as groupMemberTable,
	person as personTable,
	personRole as personRoleTable,
	session as sessionTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { resetRateLimits } from '../../src/lib/server/auth/ratelimit';
import { resetEnvCache } from '../../src/lib/server/env';

import * as contasRoute from '../../src/routes/api/admin/contas/+server';
import * as contaIdRoute from '../../src/routes/api/admin/contas/[id]/+server';
import * as removerRoute from '../../src/routes/api/pessoas/[id]/remover/+server';
import * as restaurarRoute from '../../src/routes/api/pessoas/[id]/restaurar/+server';
import * as removidasRoute from '../../src/routes/api/pessoas/removidas/+server';
import * as pessoasRoute from '../../src/routes/api/pessoas/+server';
import * as senhaRoute from '../../src/routes/api/conta/senha/+server';
import * as loginRoute from '../../src/routes/api/auth/login/+server';
import * as resetarRoute from '../../src/routes/api/auth/resetar-senha/+server';
import * as meRoute from '../../src/routes/api/auth/me/+server';
import * as papeisRoute from '../../src/routes/api/admin/papeis/+server';
import * as convitePessoaRoute from '../../src/routes/api/pessoas/[id]/convite/+server';

let ctx: BancoDeTeste;
let liderId: string;
let lider2Id: string;
let conselheiroId: string;
let membroId: string;
let visitanteId: string;
let grupoId: string;
let tokenLider: string;
let tokenLider2: string;
let tokenConselheiro: string;

const SENHA = 'Uma frase longa e secreta';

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
				'User-Agent': 'Mozilla/5.0 (Linux; Android 14)',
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

async function criarPessoa(
	nome: string,
	email: string,
	papel: string,
	escopo: 'global' | 'self' = 'self'
) {
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: personTable.id });
	await ctx.db
		.insert(userAccountTable)
		.values({ personId: p!.id, email, passwordHash: await hashPassword(SENHA) });
	await ctx.db
		.insert(personRoleTable)
		.values({ personId: p!.id, roleId: ctx.papeis[papel]!, scopeType: escopo, scopeId: null });
	return p!.id;
}

async function acao(token: string, personId: string, corpo: Record<string, unknown>) {
	const res = await contaIdRoute.POST(
		evento('POST', `/api/admin/contas/${personId}`, {
			token,
			body: corpo,
			params: { id: personId }
		})
	);
	return { status: res.status, corpo: await res.json() };
}

async function entrar(email: string, senha: string) {
	const res = await loginRoute.POST(
		evento('POST', '/api/auth/login', { body: { identificador: email, senha } })
	);
	return { status: res.status, corpo: await res.json() };
}

async function conta(personId: string) {
	const [c] = await ctx.db
		.select()
		.from(userAccountTable)
		.where(eq(userAccountTable.personId, personId));
	return c!;
}

describe('Suporte a contas, remoção de pessoas e troca de senha', () => {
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
		grupoId = g!.id;

		liderId = await criarPessoa('Ana Líder', 'ana@eagles.test', 'lider', 'global');
		lider2Id = await criarPessoa('Beto Líder', 'beto@eagles.test', 'lider', 'global');
		conselheiroId = await criarPessoa(
			'Caio Conselheiro',
			'caio@eagles.test',
			'conselheiro',
			'global'
		);
		membroId = await criarPessoa('Duda Membro', 'duda@eagles.test', 'membro');
		visitanteId = await criarPessoa('Enzo Visitante', 'enzo@eagles.test', 'visitante');

		await ctx.db.insert(groupMemberTable).values({ groupId: grupoId, personId: membroId });

		tokenLider = (await emitirToken(ctx.db, liderId)).token;
		tokenLider2 = (await emitirToken(ctx.db, lider2Id)).token;
		tokenConselheiro = (await emitirToken(ctx.db, conselheiroId)).token;
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	beforeEach(() => {
		resetRateLimits();
	});

	it('só líderes dão suporte; a permissão é reservada e não entra em papel personalizado', async () => {
		const negado = await contasRoute.GET(
			evento('GET', '/api/admin/contas', { token: tokenConselheiro })
		);
		expect(negado.status).toBe(403);

		const res = await contasRoute.GET(evento('GET', '/api/admin/contas', { token: tokenLider }));
		expect(res.status).toBe(200);
		const corpo = await res.json();
		expect(corpo.resumo.ativo).toBe(5);
		const duda = corpo.contas.find((c: any) => c.personId === membroId);
		expect(duda).toMatchObject({ estado: 'ativo', grupo: 'PG Azul', sessoesAtivas: 0 });
		expect(corpo.contas.find((c: any) => c.personId === liderId).eu).toBe(true);

		const papel = await papeisRoute.POST(
			evento('POST', '/api/admin/papeis', {
				token: tokenLider,
				body: { key: 'suporte', name: 'Suporte', permissions: ['account.manage'] }
			})
		);
		expect(papel.status).toBe(400);
		expect((await papel.json()).codigo).toBe('permissao_reservada');
	});

	it('link de nova senha vale 24 h, funciona uma vez e registra quando a senha mudou', async () => {
		const r = await acao(tokenLider, membroId, { acao: 'link_senha' });
		expect(r.status).toBe(200);
		expect(r.corpo.link).toMatch(/\/resetar-senha\?token=/);
		expect(r.corpo.whatsapp).toMatch(/^https:\/\/wa\.me\//);
		const horas = (new Date(r.corpo.expiraEm).getTime() - Date.now()) / 3_600_000;
		expect(horas).toBeGreaterThan(23.9);

		const token = new URL(r.corpo.link).searchParams.get('token')!;
		const novaSenha = 'Outra frase bem comprida';
		const reset = await resetarRoute.POST(
			evento('POST', '/api/auth/resetar-senha', { body: { token, novaSenha } })
		);
		expect(reset.status).toBe(200);
		expect((await conta(membroId)).passwordChangedAt).not.toBeNull();
		expect((await entrar('duda@eagles.test', novaSenha)).status).toBe(200);

		// Uso único.
		const deNovo = await resetarRoute.POST(
			evento('POST', '/api/auth/resetar-senha', {
				body: { token, novaSenha: 'Mais uma frase longa' }
			})
		);
		expect(deNovo.status).toBe(400);
	});

	it('senha provisória derruba as sessões, e a pessoa cria a própria senha logo ao entrar', async () => {
		const { token: tokenAntigo } = await emitirToken(ctx.db, membroId);

		const fraca = await acao(tokenLider, membroId, { acao: 'senha_provisoria', senha: '123' });
		expect(fraca.status).toBe(400);
		expect(fraca.corpo.campo).toBe('senha');
		const semMaiuscula = await acao(tokenLider, membroId, {
			acao: 'senha_provisoria',
			senha: 'abcdefgh'
		});
		expect(semMaiuscula.status).toBe(400);
		expect(semMaiuscula.corpo.erro).toBe('A senha precisa ter pelo menos uma letra maiúscula.');

		const r = await acao(tokenLider, membroId, {
			acao: 'senha_provisoria',
			senha: 'Aguia-norte-4821'
		});
		expect(r.status).toBe(200);
		expect((await meRoute.GET(evento('GET', '/api/auth/me', { token: tokenAntigo }))).status).toBe(
			401
		);

		const login = await entrar('duda@eagles.test', 'Aguia-norte-4821');
		expect(login.status).toBe(200);
		expect(login.corpo.trocarSenha).toBe(true);

		// Enquanto não troca a senha provisória, outras rotas da API ficam bloqueadas no servidor.
		const bloqueado = await pessoasRoute.GET(
			evento('GET', '/api/pessoas', { token: login.corpo.token })
		);
		expect(bloqueado.status).toBe(401);

		// Acabou de entrar com a provisória: não pede de novo.
		const estado = await senhaRoute.GET(
			evento('GET', '/api/conta/senha', { token: login.corpo.token })
		);
		expect(await estado.json()).toMatchObject({ trocaObrigatoria: true, exigeSenhaAtual: false });

		const igual = await senhaRoute.POST(
			evento('POST', '/api/conta/senha', {
				token: login.corpo.token,
				body: { novaSenha: 'Aguia-norte-4821' }
			})
		);
		expect(igual.status).toBe(400);

		const troca = await senhaRoute.POST(
			evento('POST', '/api/conta/senha', {
				token: login.corpo.token,
				body: { novaSenha: 'Minha própria frase secreta' }
			})
		);
		expect(troca.status).toBe(200);
		expect((await conta(membroId)).mustChangePassword).toBe(false);
		expect(
			(await entrar('duda@eagles.test', 'Minha própria frase secreta')).corpo.trocarSenha
		).toBe(false);
	});

	it('troca da própria senha confere a atual e desconecta os outros aparelhos', async () => {
		const { token: tokenA } = await emitirToken(ctx.db, visitanteId);
		const { token: tokenB } = await emitirToken(ctx.db, visitanteId);

		const errada = await senhaRoute.POST(
			evento('POST', '/api/conta/senha', {
				token: tokenA,
				body: { senhaAtual: 'não é esta', novaSenha: 'Visitante com frase nova' }
			})
		);
		expect(errada.status).toBe(400);
		expect((await errada.json()).campo).toBe('senhaAtual');

		const semMaiuscula = await senhaRoute.POST(
			evento('POST', '/api/conta/senha', {
				token: tokenA,
				body: { senhaAtual: SENHA, novaSenha: 'abcdefgh' }
			})
		);
		expect(semMaiuscula.status).toBe(400);
		expect((await semMaiuscula.json()).erro).toBe(
			'A senha precisa ter pelo menos uma letra maiúscula.'
		);

		// Visitante não tem `person.view`, e mesmo assim troca a própria senha.
		const ok = await senhaRoute.POST(
			evento('POST', '/api/conta/senha', {
				token: tokenA,
				body: { senhaAtual: SENHA, novaSenha: 'Visitante com frase nova' }
			})
		);
		expect(ok.status).toBe(200);
		expect((await ok.json()).outrasDesconectadas).toBeGreaterThanOrEqual(1);
		expect((await meRoute.GET(evento('GET', '/api/auth/me', { token: tokenA }))).status).toBe(200);
		expect((await meRoute.GET(evento('GET', '/api/auth/me', { token: tokenB }))).status).toBe(401);
	});

	it('desbloqueia, desativa e reativa com efeito no login', async () => {
		await ctx.db
			.update(userAccountTable)
			.set({ failedAttempts: 5, lockedUntil: new Date(Date.now() + 60 * 60_000) })
			.where(eq(userAccountTable.personId, conselheiroId));

		const lista = await (
			await contasRoute.GET(evento('GET', '/api/admin/contas', { token: tokenLider }))
		).json();
		expect(lista.contas.find((c: any) => c.personId === conselheiroId).estado).toBe('bloqueado');

		expect((await acao(tokenLider, conselheiroId, { acao: 'desbloquear' })).corpo.estado).toBe(
			'ativo'
		);
		expect((await entrar('caio@eagles.test', SENHA)).status).toBe(200);

		const desativar = await acao(tokenLider, conselheiroId, { acao: 'desativar' });
		expect(desativar.corpo.estado).toBe('desativado');
		expect((await entrar('caio@eagles.test', SENHA)).status).toBe(401);
		// A sessão que ele tinha também caiu.
		expect(
			(await meRoute.GET(evento('GET', '/api/auth/me', { token: tokenConselheiro }))).status
		).toBe(401);

		const link = await acao(tokenLider, conselheiroId, { acao: 'link_senha' });
		expect(link.status).toBe(409);

		expect((await acao(tokenLider, conselheiroId, { acao: 'reativar' })).corpo.estado).toBe(
			'ativo'
		);
		expect((await entrar('caio@eagles.test', SENHA)).status).toBe(200);
		tokenConselheiro = (await emitirToken(ctx.db, conselheiroId)).token;
	});

	it('troca o contato de login sem deixar dois logins iguais', async () => {
		const emUso = await acao(tokenLider, conselheiroId, {
			acao: 'contato',
			email: 'ana@eagles.test'
		});
		expect(emUso.status).toBe(409);

		const ok = await acao(tokenLider, conselheiroId, {
			acao: 'contato',
			email: 'caio.novo@eagles.test',
			telefone: '(91) 98888-0001'
		});
		expect(ok.status).toBe(200);
		expect(ok.corpo.login).toEqual({ email: 'caio.novo@eagles.test', telefone: '(91) 98888-0001' });
		expect((await entrar('91988880001', SENHA)).status).toBe(200);
	});

	it('um líder ajuda outro líder (desbloquear/desconectar), mas não gera link nem toma a conta dele; ninguém age na própria conta por aqui', async () => {
		const desbloquear = await acao(tokenLider2, liderId, { acao: 'desbloquear' });
		expect(desbloquear.status).toBe(200);

		const link = await acao(tokenLider2, liderId, { acao: 'link_senha' });
		expect(link.status).toBe(403);
		expect(link.corpo.codigo).toBe('alvo_lideranca');

		const provisoria = await acao(tokenLider2, liderId, {
			acao: 'senha_provisoria',
			senha: 'Aguia-norte-4821'
		});
		expect(provisoria.status).toBe(403);
		expect(provisoria.corpo.codigo).toBe('alvo_lideranca');

		expect((await acao(tokenLider2, liderId, { acao: 'desativar' })).status).toBe(403);

		const propria = await acao(tokenLider, liderId, { acao: 'desconectar' });
		expect(propria.status).toBe(400);
		expect(propria.corpo.codigo).toBe('propria_conta');

		// Conselheiro não consegue emitir convite de acesso para um líder (mesmo sem senha).
		const liderSemSenhaId = await criarPessoa(
			'Líder Sem Senha',
			'lider.novo@eagles.test',
			'lider',
			'global'
		);
		await ctx.db
			.update(userAccountTable)
			.set({ passwordHash: null })
			.where(eq(userAccountTable.personId, liderSemSenhaId));
		const conviteIndevido = await convitePessoaRoute.POST(
			evento('POST', `/api/pessoas/${liderSemSenhaId}/convite`, {
				token: tokenConselheiro,
				params: { id: liderSemSenhaId },
				body: {}
			})
		);
		expect(conviteIndevido.status).toBe(403);
		expect((await conviteIndevido.json()).codigo).toBe('alvo_lideranca');
		await ctx.db.delete(personTable).where(eq(personTable.id, liderSemSenhaId));
	});

	it('remove a pessoa (sai das listas, do subgrupo e do acesso) e restaura', async () => {
		const naoPode = await removerRoute.POST(
			evento('POST', `/api/pessoas/${membroId}/remover`, {
				token: tokenConselheiro,
				params: { id: membroId }
			})
		);
		expect(naoPode.status).toBe(403);

		const lider = await removerRoute.POST(
			evento('POST', `/api/pessoas/${lider2Id}/remover`, {
				token: tokenLider,
				params: { id: lider2Id }
			})
		);
		expect(lider.status).toBe(409);

		const si = await removerRoute.POST(
			evento('POST', `/api/pessoas/${liderId}/remover`, {
				token: tokenLider,
				params: { id: liderId }
			})
		);
		expect(si.status).toBe(400);

		const { token: tokenMembro } = await emitirToken(ctx.db, membroId);
		const res = await removerRoute.POST(
			evento('POST', `/api/pessoas/${membroId}/remover`, {
				token: tokenLider,
				params: { id: membroId },
				body: { motivo: 'Mudou de cidade' }
			})
		);
		expect(res.status).toBe(200);
		expect((await res.json()).saiuDoGrupo).toBe('PG Azul');

		expect(
			await ctx.db.select().from(groupMemberTable).where(eq(groupMemberTable.personId, membroId))
		).toHaveLength(0);
		expect((await conta(membroId)).disabledAt).not.toBeNull();
		expect((await meRoute.GET(evento('GET', '/api/auth/me', { token: tokenMembro }))).status).toBe(
			401
		);

		const pessoas = await (
			await pessoasRoute.GET(evento('GET', '/api/pessoas', { token: tokenLider }))
		).json();
		expect(pessoas.pessoas.some((p: any) => p.id === membroId)).toBe(false);

		const removidas = await (
			await removidasRoute.GET(evento('GET', '/api/pessoas/removidas', { token: tokenLider }))
		).json();
		expect(removidas.removidas[0]).toMatchObject({
			id: membroId,
			removidaPor: 'Ana Líder',
			motivo: 'Mudou de cidade'
		});

		// Suporte de conta não acha quem foi removido.
		expect((await acao(tokenLider, membroId, { acao: 'reativar' })).status).toBe(404);

		const restaurar = await restaurarRoute.POST(
			evento('POST', `/api/pessoas/${membroId}/restaurar`, {
				token: tokenLider,
				params: { id: membroId },
				body: { reativarAcesso: true }
			})
		);
		expect(restaurar.status).toBe(200);
		expect((await restaurar.json()).acessoReativado).toBe(true);
		expect((await entrar('duda@eagles.test', 'Minha própria frase secreta')).status).toBe(200);

		const sessoesAtivas = await ctx.db
			.select()
			.from(sessionTable)
			.innerJoin(userAccountTable, eq(userAccountTable.id, sessionTable.accountId))
			.where(and(eq(userAccountTable.personId, membroId), isNull(sessionTable.revokedAt)));
		expect(sessoesAtivas.length).toBeGreaterThan(0);
	});

	it('remover o acesso apaga a conta e mantém a pessoa no cadastro', async () => {
		const r = await acao(tokenLider, visitanteId, { acao: 'remover_acesso' });
		expect(r.status).toBe(200);
		expect(r.corpo.estado).toBe('sem_acesso');
		expect(
			await ctx.db.select().from(userAccountTable).where(eq(userAccountTable.personId, visitanteId))
		).toHaveLength(0);

		const lista = await (
			await contasRoute.GET(evento('GET', '/api/admin/contas', { token: tokenLider }))
		).json();
		expect(lista.contas.find((c: any) => c.personId === visitanteId).estado).toBe('sem_acesso');

		const semConta = await acao(tokenLider, visitanteId, { acao: 'link_senha' });
		expect(semConta.status).toBe(409);
		expect(semConta.corpo.codigo).toBe('sem_conta');
	});
});
