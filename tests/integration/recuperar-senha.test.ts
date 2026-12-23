/**
 * "Esqueci minha senha": pede com o e-mail ou o telefone, recebe o link por onde der e, quando o
 * app não consegue enviar sozinho, o pedido fica com quem pode resolver.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const enviarEmailReset = vi.hoisted(() => vi.fn(async (_para: string, _link: string) => {}));
vi.mock('../../src/lib/server/auth/email', () => ({ enviarEmailReset }));

import { desc, eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { emitirToken } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	auditLog,
	cadastroPendente,
	featureFlag,
	notification,
	person as personTable,
	personRole as personRoleTable,
	senhaReset,
	setting,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { issueInvite, lookupInvite } from '../../src/lib/server/auth/invite';
import { resetRateLimits } from '../../src/lib/server/auth/ratelimit';
import { emitirLinkDeSenha } from '../../src/lib/server/contas/suporte';
import { resetEnvCache } from '../../src/lib/server/env';
import { salvarConfigWhatsapp } from '../../src/lib/server/whatsapp/config';

import * as esqueciRoute from '../../src/routes/api/auth/esqueci-senha/+server';
import * as resetarRoute from '../../src/routes/api/auth/resetar-senha/+server';
import * as loginRoute from '../../src/routes/api/auth/login/+server';
import * as meRoute from '../../src/routes/api/auth/me/+server';
import * as contasRoute from '../../src/routes/api/admin/contas/+server';
import * as contaIdRoute from '../../src/routes/api/admin/contas/[id]/+server';
import * as inicioRoute from '../../src/routes/api/inicio/+server';
import * as conviteRoute from '../../src/routes/api/pessoas/[id]/convite/+server';
import * as removerRoute from '../../src/routes/api/pessoas/[id]/remover/+server';
import * as anonimizarRoute from '../../src/routes/api/pessoas/[id]/anonimizar/+server';
import * as excluirRoute from '../../src/routes/api/pessoas/[id]/excluir-permanente/+server';

const SENHA = 'Uma frase longa e secreta';
const NOVA = 'Outra frase bem diferente';

let ctx: BancoDeTeste;
let hash: string;
let liderId: string;
let outroLiderId: string;
let masterId: string;
let whatsapps: { number: string; text: string }[];
let ip = 0;

function evento(method: string, path: string, body?: unknown, token?: string, params = {}) {
	return {
		request: new Request(`https://app.eagles.test${path}`, {
			method,
			headers: {
				'Content-Type': 'application/json',
				'User-Agent': 'Mozilla/5.0 (Linux; Android 14)',
				...(token ? { Authorization: `Bearer ${token}` } : {})
			},
			body: body !== undefined ? JSON.stringify(body) : undefined
		}),
		params,
		locals: {},
		url: new URL(`https://app.eagles.test${path}`),
		getClientAddress: () => `203.0.113.${ip}`
	} as any;
}

let contador = 0;
async function criarPessoa(
	contato: { email?: string; phone?: string },
	papel: 'membro' | 'conselheiro' | 'lider' | 'master' = 'membro',
	nome = 'Fulano de Tal'
) {
	contador += 1;
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: `${nome} ${contador}` })
		.returning({ id: personTable.id });
	await ctx.db.insert(userAccountTable).values({ personId: p!.id, passwordHash: hash, ...contato });
	await ctx.db.insert(personRoleTable).values({
		personId: p!.id,
		roleId: ctx.papeis[papel]!,
		scopeType: papel === 'membro' ? 'self' : 'global',
		scopeId: null
	});
	return p!.id;
}

/** Um telefone por teste: o limite de pedidos é por conta. */
const telefoneNovo = () => `9198888${String(1000 + contador)}`;

async function pedir(corpo: Record<string, unknown>) {
	const res = await esqueciRoute.POST(evento('POST', '/api/auth/esqueci-senha', corpo));
	return { status: res.status, corpo: await res.json() };
}

async function resetar(corpo: Record<string, unknown>) {
	const res = await resetarRoute.POST(evento('POST', '/api/auth/resetar-senha', corpo));
	return { status: res.status, corpo: await res.json() };
}

async function conta(personId: string) {
	const [c] = await ctx.db
		.select()
		.from(userAccountTable)
		.where(eq(userAccountTable.personId, personId));
	return c!;
}

const avisosDe = (personId: string) =>
	ctx.db.select().from(notification).where(eq(notification.personId, personId));

const tokenDoTexto = (texto: string) => /token=([\w%-]+)/.exec(texto)![1]!;

const linkVale = async (token: string) =>
	(await resetar({ token, conferir: true })).corpo.valido as boolean;

async function ligarWhatsapp(enviarConvitesESenha = true) {
	const salvo = await salvarConfigWhatsapp(ctx.db, {
		teamId: ctx.teamId,
		actorPersonId: masterId,
		entrada: {
			provedor: 'evolution',
			baseUrl: 'http://evolution:8080',
			instancia: 'eagles',
			apiKey: 'chave-de-teste',
			enviarLembretes: false,
			enviarAvisos: false,
			enviarModelos: false,
			enviarConvitesESenha
		}
	});
	expect(salvo.ok).toBe(true);
}

describe('recuperar a senha', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
		hash = await hashPassword(SENHA);
		liderId = await criarPessoa({ email: 'lider@eagles.test' }, 'lider');
		outroLiderId = await criarPessoa({ email: 'outro@eagles.test' }, 'lider');
		masterId = await criarPessoa({ email: 'dev@eagles.test' }, 'master');
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled: true });
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	beforeEach(async () => {
		resetRateLimits();
		ip += 1;
		whatsapps = [];
		enviarEmailReset.mockReset();
		enviarEmailReset.mockResolvedValue(undefined);
		vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
			whatsapps.push(JSON.parse(String(init?.body)));
			return new Response('{}', { status: 201 });
		});
		vi.spyOn(console, 'error').mockImplementation(() => {});
		await ctx.db.delete(setting);
		await ctx.db.delete(notification);
		await ctx.db.update(userAccountTable).set({ passwordRequestedAt: null });
	});

	afterEach(() => vi.restoreAllMocks());

	describe('por onde o link vai', () => {
		it('pelo telefone digitado, com o envio direto do WhatsApp ligado', async () => {
			await ligarWhatsapp();
			const phone = telefoneNovo();
			const id = await criarPessoa({ phone, email: `reserva${contador}@eagles.test` });

			const r = await pedir({ identificador: `(91) ${phone.slice(2, 7)}-${phone.slice(7)}` });
			expect(r.status).toBe(200);

			await vi.waitFor(() => expect(whatsapps).toHaveLength(1));
			expect(whatsapps[0]!.number).toBe(`55${phone}`);
			expect(whatsapps[0]!.text).toContain('Oi, Fulano!');
			expect(whatsapps[0]!.text).toContain('15 minutos');
			expect(enviarEmailReset).not.toHaveBeenCalled();

			const token = tokenDoTexto(whatsapps[0]!.text);
			expect(await linkVale(token)).toBe(true);
			const [linha] = await ctx.db.select().from(senhaReset).where(eq(senhaReset.personId, id));
			expect(linha!.token).not.toBe(token);
			expect((linha!.expiresAt.getTime() - Date.now()) / 60_000).toBeCloseTo(15, 0);
			expect((await conta(id)).passwordRequestedAt).toBeNull();
		});

		it.each([
			['desligado', false],
			['ligado, mas não para senhas', true]
		])('com o WhatsApp %s, vai pelo e-mail da conta', async (_caso, configurado) => {
			if (configurado) await ligarWhatsapp(false);
			const phone = telefoneNovo();
			await criarPessoa({ phone, email: `fulano${contador}@eagles.test` });

			await pedir({ identificador: phone });

			await vi.waitFor(() => expect(enviarEmailReset).toHaveBeenCalledTimes(1));
			expect(whatsapps).toEqual([]);
		});

		it('pelo e-mail digitado; se ele falhar, pelo WhatsApp', async () => {
			await ligarWhatsapp();
			enviarEmailReset.mockRejectedValue(new Error('SMTP fora do ar'));
			const phone = telefoneNovo();
			const email = `ciclano${contador}@eagles.test`;
			await criarPessoa({ phone, email });

			await pedir({ identificador: email.toUpperCase() });

			await vi.waitFor(() => expect(whatsapps).toHaveLength(1));
			expect(enviarEmailReset).toHaveBeenCalledTimes(1);
			// É o mesmo link: o que não saiu por um caminho saiu pelo outro.
			expect(whatsapps[0]!.text).toContain(enviarEmailReset.mock.calls[0]![1]);
			expect(await linkVale(tokenDoTexto(whatsapps[0]!.text))).toBe(true);
		});

		it('o app anterior, que manda "email", continua funcionando', async () => {
			const email = `antigo${contador}@eagles.test`;
			await criarPessoa({ email });
			expect((await pedir({ email })).status).toBe(200);
			await vi.waitFor(() => expect(enviarEmailReset).toHaveBeenCalledTimes(1));
		});
	});

	describe('não conta a ninguém quem tem conta', () => {
		it('a mesma resposta com conta, sem conta e com conta desativada', async () => {
			const desativada = telefoneNovo();
			const id = await criarPessoa({ phone: desativada });
			await ctx.db
				.update(userAccountTable)
				.set({ disabledAt: new Date() })
				.where(eq(userAccountTable.personId, id));
			const ativa = telefoneNovo();
			await criarPessoa({ phone: ativa });

			const respostas = [
				await pedir({ identificador: ativa }),
				await pedir({ identificador: desativada }),
				await pedir({ identificador: '91977770000' })
			];
			expect(respostas[0]!.status).toBe(200);
			expect(respostas[1]).toEqual(respostas[0]);
			expect(respostas[2]).toEqual(respostas[0]);
			expect((await conta(id)).passwordRequestedAt).toBeNull();
		});

		it('responde sem esperar o envio, que demoraria só para quem tem conta', async () => {
			enviarEmailReset.mockReturnValue(new Promise(() => {}));
			const email = `lento${contador}@eagles.test`;
			await criarPessoa({ email });
			expect((await pedir({ identificador: email })).status).toBe(200);
			await vi.waitFor(() => expect(enviarEmailReset).toHaveBeenCalledTimes(1));
		});

		it.each([[''], ['   '], ['fulano'], ['fulano@'], ['98888-0001'], [undefined], [42]])(
			'%j não é e-mail nem telefone com DDD',
			async (identificador) => {
				const r = await pedir({ identificador });
				expect(r.status).toBe(400);
				expect(r.corpo.erro).toBe('Informe seu e-mail ou o telefone com DDD.');
			}
		);
	});

	describe('quando o app não consegue enviar', () => {
		it('o pedido fica com os líderes, em um aviso sem nome', async () => {
			const phone = telefoneNovo();
			const id = await criarPessoa({ phone }, 'membro', 'Beltrana');

			await pedir({ identificador: phone });

			await vi.waitFor(async () => expect((await conta(id)).passwordRequestedAt).not.toBeNull());
			for (const lider of [liderId, outroLiderId]) {
				await vi.waitFor(async () => expect(await avisosDe(lider)).toHaveLength(1));
				const [aviso] = await avisosDe(lider);
				expect(aviso!.href).toBe(`/admin?aba=contas&pessoa=${id}`);
				expect(`${aviso!.title} ${aviso!.body}`).not.toContain('Beltrana');
			}
			expect(await avisosDe(masterId)).toEqual([]);
		});

		it('um aviso por dia, mesmo se a pessoa pedir de novo', async () => {
			const phone = telefoneNovo();
			const id = await criarPessoa({ phone });
			await pedir({ identificador: phone });
			await vi.waitFor(async () => expect(await avisosDe(liderId)).toHaveLength(1));
			const primeiro = (await conta(id)).passwordRequestedAt!;

			await pedir({ identificador: phone });
			await vi.waitFor(async () =>
				expect((await conta(id)).passwordRequestedAt!.getTime()).toBeGreaterThan(primeiro.getTime())
			);
			expect(await avisosDe(liderId)).toHaveLength(1);
		});

		it('o de um líder vai para o Master, que é quem pode gerar o link dele', async () => {
			const phone = telefoneNovo();
			const id = await criarPessoa({ phone }, 'lider');

			await pedir({ identificador: phone });

			await vi.waitFor(async () => expect(await avisosDe(masterId)).toHaveLength(1));
			expect(await avisosDe(liderId)).toEqual([]);
			await ctx.db.delete(personRoleTable).where(eq(personRoleTable.personId, id));
		});

		it('o do Master não chega a ninguém: a liderança não sabe que ele existe', async () => {
			enviarEmailReset.mockRejectedValue(new Error('SMTP fora do ar'));
			const contaId = (await conta(masterId)).id;

			await pedir({ identificador: 'dev@eagles.test' });

			await vi.waitFor(async () =>
				expect(
					await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, contaId))
				).toHaveLength(1)
			);
			expect(await ctx.db.select().from(notification)).toEqual([]);
			expect((await conta(masterId)).passwordRequestedAt).toBeNull();
		});

		it('o link que a liderança já mandou continua valendo', async () => {
			const phone = telefoneNovo();
			const id = await criarPessoa({ phone });
			const { link } = await emitirLinkDeSenha(ctx.db, {
				personId: id,
				nome: 'Fulano de Tal',
				telefoneContato: phone
			});

			await pedir({ identificador: phone });
			await vi.waitFor(async () => expect((await conta(id)).passwordRequestedAt).not.toBeNull());

			expect(await linkVale(tokenDoTexto(link))).toBe(true);
		});
	});

	describe('o que a liderança vê e faz', () => {
		/** Pede a senha pelo telefone, sem ter como receber sozinha, e espera o pedido chegar. */
		async function pedidoParado(papel: 'membro' | 'lider' = 'membro') {
			const phone = telefoneNovo();
			const id = await criarPessoa({ phone }, papel);
			await pedir({ identificador: phone });
			const avisado = papel === 'lider' ? masterId : liderId;
			await vi.waitFor(async () => expect(await avisosDe(avisado)).toHaveLength(1));
			return id;
		}
		const tokenDe = async (id: string) => (await emitirToken(ctx.db, id)).token;
		/** Quem aparece em Contas como tendo pedido senha nova. */
		const pediram = async (quem: string): Promise<string[]> => {
			const res = await contasRoute.GET(
				evento('GET', '/api/admin/contas', undefined, await tokenDe(quem))
			);
			const { contas } = await res.json();
			return contas.filter((c: any) => c.pediuSenhaEm).map((c: any) => c.personId);
		};
		const agir = async (quem: string, id: string, corpo: Record<string, unknown>) => {
			const res = await contaIdRoute.POST(
				evento('POST', `/api/admin/contas/${id}`, corpo, await tokenDe(quem), { id })
			);
			return { status: res.status, corpo: await res.json() };
		};
		const pendenciasDe = async (quem: string) =>
			(
				await (
					await inicioRoute.GET(evento('GET', '/api/inicio', undefined, await tokenDe(quem)))
				).json()
			).dashboard.pendencias;

		it('cada um vê os pedidos que pode resolver: o de um líder, só o Master', async () => {
			const membro = await pedidoParado();
			const lider = await pedidoParado('lider');
			const conselheiro = await criarPessoa({ email: 'conselheira@eagles.test' }, 'conselheiro');

			expect(await pediram(liderId)).toEqual([membro]);
			expect((await pendenciasDe(liderId)).pedidosDeSenha).toBe(1);

			expect((await pediram(masterId)).sort()).toEqual([membro, lider].sort());
			expect((await pendenciasDe(masterId)).pedidosDeSenha).toBe(2);

			expect((await pendenciasDe(conselheiro)).pedidosDeSenha).toBeUndefined();

			const painel = async (quem: string, id: string) =>
				(
					await (
						await contaIdRoute.GET(
							evento('GET', `/api/admin/contas/${id}`, undefined, await tokenDe(quem), { id })
						)
					).json()
				).conta.pediuSenhaEm;
			expect(await painel(liderId, membro)).not.toBeNull();
			expect(await painel(liderId, lider)).toBeNull();
			expect(await painel(masterId, lider)).not.toBeNull();
			await ctx.db.delete(personRoleTable).where(eq(personRoleTable.personId, lider));
		});

		it.each([
			[{ acao: 'link_senha' }],
			[{ acao: 'senha_provisoria', senha: 'Aguia-norte-4821' }],
			[{ acao: 'dispensar_pedido' }],
			[{ acao: 'desativar' }],
			[{ acao: 'remover_acesso' }]
		])('%j encerra o pedido e tira o aviso que ninguém leu', async (corpo) => {
			const id = await pedidoParado();
			expect((await agir(outroLiderId, id, corpo)).status).toBe(200);
			expect(await pediram(outroLiderId)).toEqual([]);
			expect((await pendenciasDe(outroLiderId)).pedidosDeSenha).toBe(0);
			expect(await avisosDe(liderId)).toEqual([]);
		});

		it('dispensar fica no histórico da conta; a de outro líder só o Master dispensa', async () => {
			const id = await pedidoParado('lider');
			expect((await agir(liderId, id, { acao: 'dispensar_pedido' })).status).toBe(403);
			expect((await conta(id)).passwordRequestedAt).not.toBeNull();

			expect((await agir(masterId, id, { acao: 'dispensar_pedido' })).status).toBe(200);
			expect((await conta(id)).passwordRequestedAt).toBeNull();
			const linhas = await ctx.db
				.select({ acao: auditLog.action, por: auditLog.actorPersonId })
				.from(auditLog)
				.where(eq(auditLog.entityId, (await conta(id)).id));
			expect(linhas).toContainEqual({ acao: 'auth.pedido_senha_dispensado', por: masterId });
			await ctx.db.delete(personRoleTable).where(eq(personRoleTable.personId, id));
		});

		it('quem nunca criou a senha: reenviar o convite resolve', async () => {
			const id = await pedidoParado();
			await ctx.db
				.update(userAccountTable)
				.set({ passwordHash: null })
				.where(eq(userAccountTable.personId, id));
			expect((await agir(liderId, id, { acao: 'link_senha' })).corpo.codigo).toBe('sem_senha');
			expect(await pediram(liderId)).toEqual([id]);

			const res = await conviteRoute.POST(
				evento('POST', `/api/pessoas/${id}/convite`, {}, await tokenDe(liderId), { id })
			);
			expect(res.status).toBe(201);
			expect(await pediram(liderId)).toEqual([]);
		});

		it.each([
			['removida', removerRoute, () => liderId],
			['anonimizada', anonimizarRoute, () => masterId],
			['excluída de vez', excluirRoute, () => masterId]
		])('pessoa %s não deixa pedido para trás', async (_caso, rota, quem) => {
			const id = await pedidoParado();
			const res = await rota.POST(
				evento('POST', `/api/pessoas/${id}`, {}, await tokenDe(quem()), { id })
			);
			expect(res.status).toBe(200);
			expect((await pendenciasDe(liderId)).pedidosDeSenha).toBe(0);
			expect(await avisosDe(outroLiderId)).toEqual([]);
		});
	});

	it('pedir de novo: só o link mais novo vale', async () => {
		const email = `repete${contador}@eagles.test`;
		await criarPessoa({ email });
		await pedir({ identificador: email });
		await vi.waitFor(() => expect(enviarEmailReset).toHaveBeenCalledTimes(1));
		await pedir({ identificador: email });
		await vi.waitFor(() => expect(enviarEmailReset).toHaveBeenCalledTimes(2));

		const [velho, novo] = enviarEmailReset.mock.calls.map(([, link]) => tokenDoTexto(link));
		await vi.waitFor(async () => expect(await linkVale(velho!)).toBe(false));
		expect(await linkVale(novo!)).toBe(true);
	});

	it('no máximo 3 links por hora para a mesma conta, por qualquer contato', async () => {
		const phone = telefoneNovo();
		const email = `insiste${contador}@eagles.test`;
		await criarPessoa({ phone, email });
		for (const identificador of [email, phone, email]) await pedir({ identificador });
		await vi.waitFor(() => expect(enviarEmailReset).toHaveBeenCalledTimes(3));

		expect((await pedir({ identificador: phone })).status).toBe(200);
		await new Promise((r) => setTimeout(r, 100));
		expect(enviarEmailReset).toHaveBeenCalledTimes(3);
	});

	describe('criar a senha nova', () => {
		async function pedidoPorEmail() {
			const phone = telefoneNovo();
			const email = `nova${contador}@eagles.test`;
			const id = await criarPessoa({ phone, email });
			await pedir({ identificador: email });
			await vi.waitFor(() => expect(enviarEmailReset).toHaveBeenCalledTimes(1));
			return { id, email, phone, token: tokenDoTexto(enviarEmailReset.mock.calls[0]![1]) };
		}

		it('o link diz ao abrir se vale, de quem é e com que contato entrar', async () => {
			const { token, phone } = await pedidoPorEmail();

			expect((await resetar({ token, conferir: true })).corpo).toEqual({
				valido: true,
				nome: expect.stringContaining('Fulano de Tal'),
				login: { tipo: 'telefone', valor: `(91) ${phone.slice(2, 7)}-${phone.slice(7)}` }
			});
			// Conferir não gasta o link.
			expect(await linkVale(token)).toBe(true);

			await ctx.db.update(senhaReset).set({ expiresAt: new Date(Date.now() - 1000) });
			expect((await resetar({ token, conferir: true })).corpo).toEqual({ valido: false });
			expect((await resetar({ token: 'inventado', conferir: true })).corpo).toEqual({
				valido: false
			});
			// Venceu com a tela aberta: a resposta de trocar a senha também diz.
			expect(await resetar({ token, novaSenha: NOVA })).toMatchObject({
				status: 400,
				corpo: { valido: false }
			});
		});

		it('a pessoa já entra, o pedido some e os outros aparelhos saem', async () => {
			const { id, token } = await pedidoPorEmail();
			const antiga = (await emitirToken(ctx.db, id)).token;
			await ctx.db
				.update(userAccountTable)
				.set({ passwordRequestedAt: new Date() })
				.where(eq(userAccountTable.personId, id));

			const r = await resetar({ token, novaSenha: NOVA });
			expect(r.status).toBe(200);

			const me = (t: string) => meRoute.GET(evento('GET', '/api/auth/me', undefined, t));
			expect((await (await me(r.corpo.token)).json()).pessoa.id).toBe(id);
			expect((await me(antiga)).status).toBe(401);

			const depois = await conta(id);
			expect(depois.passwordRequestedAt).toBeNull();
			expect(Date.now() - depois.lastLoginAt!.getTime()).toBeLessThan(10_000);
		});

		it('quem nunca usou o convite cria a primeira senha por aqui, e o convite sai dos abertos', async () => {
			const { id, token } = await pedidoPorEmail();
			await ctx.db
				.update(userAccountTable)
				.set({ passwordHash: null })
				.where(eq(userAccountTable.personId, id));
			const convite = await issueInvite(ctx.db, {
				teamId: ctx.teamId,
				personId: id,
				createdByPersonId: liderId
			});

			expect((await resetar({ token, novaSenha: NOVA })).status).toBe(200);

			expect(await lookupInvite(ctx.db, convite.token)).toEqual({ ok: false, reason: 'usado' });
		});

		it('quem também tinha pedido acesso sai da lista de pedidos', async () => {
			const { email, token } = await pedidoPorEmail();
			await ctx.db.insert(cadastroPendente).values([
				{ nome: 'Fulano de Tal', email },
				{ nome: 'Beltrana', email: 'beltrana@eagles.test' }
			]);

			await resetar({ token, novaSenha: NOVA });

			const pedidos = await ctx.db.select().from(cadastroPendente);
			expect(pedidos.map((p) => p.nome)).toEqual(['Beltrana']);
		});

		it('quem errou a senha demais entra na hora com a nova, em qualquer aparelho', async () => {
			const { email, token } = await pedidoPorEmail();
			const entrar = async (senha: string) =>
				(await loginRoute.POST(evento('POST', '/api/auth/login', { identificador: email, senha })))
					.status;
			let status = 0;
			for (let i = 0; i < 6; i++) status = await entrar('errada');
			expect(status).toBe(429);

			await resetar({ token, novaSenha: NOVA });
			expect(await entrar(NOVA)).toBe(200);
		});
	});

	it('entrar normalmente também encerra o pedido e tira o aviso que ninguém leu', async () => {
		const phone = telefoneNovo();
		const id = await criarPessoa({ phone });
		await pedir({ identificador: phone });
		await vi.waitFor(async () => expect(await avisosDe(outroLiderId)).toHaveLength(1));
		await ctx.db
			.update(notification)
			.set({ readAt: new Date() })
			.where(eq(notification.personId, liderId));

		const res = await loginRoute.POST(
			evento('POST', '/api/auth/login', { identificador: phone, senha: SENHA })
		);
		expect(res.status).toBe(200);

		expect((await conta(id)).passwordRequestedAt).toBeNull();
		expect(await avisosDe(liderId)).toHaveLength(1);
		expect(await avisosDe(outroLiderId)).toEqual([]);
	});

	it('a conta guarda o que aconteceu, sem o contato', async () => {
		const phone = telefoneNovo();
		const email = `trilha${contador}@eagles.test`;
		const id = await criarPessoa({ phone, email });
		const contaId = (await conta(id)).id;
		const ultima = async () => {
			const [linha] = await ctx.db
				.select()
				.from(auditLog)
				.where(eq(auditLog.entityId, contaId))
				.orderBy(desc(auditLog.at))
				.limit(1);
			return linha;
		};

		await pedir({ identificador: email });
		await vi.waitFor(async () =>
			expect(await ultima()).toMatchObject({
				action: 'auth.link_senha_enviado',
				actorPersonId: null
			})
		);
		enviarEmailReset.mockRejectedValue(new Error('SMTP fora do ar'));
		await pedir({ identificador: email });
		await vi.waitFor(async () =>
			expect(await ultima()).toMatchObject({ action: 'auth.senha_pedida', actorPersonId: null })
		);
		expect(JSON.stringify(await ultima())).not.toContain(phone);
		expect(JSON.stringify(await ultima())).not.toContain(email);
	});
});
