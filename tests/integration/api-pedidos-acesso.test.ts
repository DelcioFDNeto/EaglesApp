/**
 * Pedidos de acesso: o "Solicitar acesso" da tela de entrada chega à liderança
 * (docs/superpowers/specs/2026-12-22-pedidos-de-acesso-design.md).
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	auditLog,
	cadastroPendente,
	cadastroRecebido,
	featureFlag,
	group,
	notification,
	person,
	personProfile,
	personRole,
	userAccount
} from '../../src/lib/server/db/schema';
import { resetEnvCache } from '../../src/lib/server/env';
import { errosDoPedido, type DadosDoPedido } from '../../src/lib/cadastro/pedidos';
import { issueInvite } from '../../src/lib/server/auth/invite';
import { resetRateLimits } from '../../src/lib/server/auth/ratelimit';

import * as conviteRoute from '../../src/routes/api/auth/convite/[token]/+server';
import * as solicitarRoute from '../../src/routes/api/auth/solicitar-cadastro/+server';
import * as linkRoute from '../../src/routes/api/cadastro/link/+server';
import * as pedidosRoute from '../../src/routes/api/cadastro/pedidos/+server';
import * as pedidoRoute from '../../src/routes/api/cadastro/pedidos/[id]/+server';
import * as inicioRoute from '../../src/routes/api/inicio/+server';

const DIA_MS = 86_400_000;

let ctx: BancoDeTeste;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};

function chamar(
	opts: { token?: string; body?: unknown; params?: Record<string, string>; method?: string } = {}
) {
	return {
		request: new Request('https://app.eagles.test/api', {
			method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
			headers: {
				'Content-Type': 'application/json',
				...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {})
			},
			body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
		}),
		params: opts.params ?? {},
		url: new URL('https://app.eagles.test/api'),
		locals: {},
		getClientAddress: () => '10.0.0.1'
	} as any;
}

/** `{ grupo }`: o papel vale só nesse subgrupo, como a liderança pode dar ao conselheiro. */
async function criar(
	nome: string,
	papel: string,
	escopo: 'global' | 'self' | { grupo: string } = 'self'
) {
	const [p] = await ctx.db
		.insert(person)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: person.id });
	await ctx.db.insert(userAccount).values({
		personId: p!.id,
		email: `${nome.toLowerCase().replace(/\s+/g, '.')}@eagles.test`
	});
	await ctx.db.insert(personRole).values({
		personId: p!.id,
		roleId: ctx.papeis[papel]!,
		...(typeof escopo === 'string'
			? { scopeType: escopo, scopeId: null }
			: { scopeType: 'group' as const, scopeId: escopo.grupo })
	});
	await ctx.db.insert(personProfile).values({ personId: p!.id, status: 'membro' });
	return p!.id;
}

const pedido = (extra: Record<string, unknown> = {}) => ({
	nome: 'Fulano de Tal',
	email: 'Fulano@Exemplo.com',
	telefone: '(91) 98888-0001',
	maior: true,
	...extra
});

const pedir = (corpo: unknown) => solicitarRoute.POST(chamar({ body: corpo }));
const guardados = () => ctx.db.select().from(cadastroPendente).orderBy(cadastroPendente.criadoEm);

/** Põe um pedido na lista direto no banco, como os que já estavam lá antes de alguém ver. */
async function naLista(nome: string, extra: Partial<typeof cadastroPendente.$inferInsert> = {}) {
	const [linha] = await ctx.db
		.insert(cadastroPendente)
		.values({ nome, email: `${nome.split(' ')[0]!.toLowerCase()}@exemplo.com`, ...extra })
		.returning({ id: cadastroPendente.id });
	return linha!.id;
}

async function listar(token = tk.lider) {
	const res = await pedidosRoute.GET(chamar({ token }));
	expect(res.status).toBe(200);
	return (await res.json()).pedidos as Array<{
		id: string;
		nome: string;
		email: string;
		telefone: string | null;
		criadoEm: string;
		cadastros: Array<{ id: string; nome: string; motivo: string; removida: boolean }>;
		fichaId: string | null;
	}>;
}

const tirar = (idPedido: string, token = tk.lider) =>
	pedidoRoute.DELETE(chamar({ token, method: 'DELETE', params: { id: idPedido } }));

describe('pedidos de acesso', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		id.lider = await criar('Lider Ana', 'lider', 'global');
		id.conselheiro = await criar('Conselheiro Pedro', 'conselheiro', 'global');
		id.membro = await criar('Membro Joao', 'membro');
		const [grupo] = await ctx.db
			.insert(group)
			.values({ teamId: ctx.teamId, name: 'PG Azul', slug: 'pg-azul' })
			.returning({ id: group.id });
		id.doSubgrupo = await criar('Conselheira Marta', 'conselheiro', { grupo: grupo!.id });
		await ctx.db.insert(personRole).values({
			personId: id.doSubgrupo,
			roleId: ctx.papeis.membro!,
			scopeType: 'self',
			scopeId: null
		});
		for (const k of ['lider', 'conselheiro', 'membro', 'doSubgrupo']) {
			tk[k] = await tokenPara(ctx.db, id[k]!);
		}
	});

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	beforeEach(async () => {
		resetRateLimits();
		await ctx.db.delete(cadastroPendente);
	});

	describe('o formulário da tela de entrada', () => {
		it('guarda o pedido, com o telefone só em dígitos', async () => {
			const res = await pedir(pedido());
			expect(res.status).toBe(200);
			// Sem número de ninguém da equipe: a rota é pública.
			expect(await res.json()).toEqual({
				ok: true,
				mensagem: 'Pedido enviado. A liderança vai falar com você.'
			});

			const [linha, ...resto] = await guardados();
			expect(resto).toHaveLength(0);
			expect(linha).toMatchObject({
				nome: 'Fulano de Tal',
				email: 'fulano@exemplo.com',
				telefone: '91988880001'
			});
		});

		it.each([[''], [undefined], [null]])(
			'aceita sem telefone, porque ele é opcional (%s)',
			async (telefone) => {
				expect((await pedir(pedido({ telefone }))).status).toBe(200);
				expect((await guardados())[0]?.telefone).toBeNull();
			}
		);

		it.each([
			['telefone', { telefone: '98888-0001' }, /DDD/],
			['maior', { maior: undefined }, /18 anos/],
			['maior', { maior: false }, /18 anos/],
			['nome', { nome: ' ' }, /nome/],
			['email', { email: 'fulano' }, /e-mail/]
		])('recusa e aponta o campo %s em %j', async (campo, extra, mensagem) => {
			const res = await pedir(pedido(extra));
			expect(res.status).toBe(400);
			const corpo = await res.json();
			expect(corpo.campo).toBe(campo);
			expect(corpo.erro).toMatch(mensagem);
			expect(await guardados()).toHaveLength(0);
			// A tela confere antes de enviar e diz o mesmo.
			expect(errosDoPedido({ ...pedido(), ...extra } as DadosDoPedido)).toEqual({
				[campo]: corpo.erro
			});
		});

		it('recusa um corpo que não é um pedido', async () => {
			expect((await pedir(null)).status).toBe(400);
		});

		it('quem pede de novo atualiza o próprio pedido, sem perder o telefone que já deu', async () => {
			await ctx.db.insert(cadastroPendente).values({
				nome: 'Fulano',
				email: 'fulano@exemplo.com',
				telefone: '91988880001',
				criadoEm: new Date(Date.now() - 80 * DIA_MS)
			});

			expect((await pedir(pedido({ telefone: '' }))).status).toBe(200);
			let [linha, ...resto] = await guardados();
			expect(resto).toHaveLength(0);
			expect(linha).toMatchObject({ nome: 'Fulano de Tal', telefone: '91988880001' });
			// A data é a do último pedido: a limpeza de 90 dias conta a partir dela.
			expect(Date.now() - +linha!.criadoEm).toBeLessThan(DIA_MS);

			await pedir(pedido({ telefone: '91 97777-0002' }));
			[linha, ...resto] = await guardados();
			expect(resto).toHaveLength(0);
			expect(linha?.telefone).toBe('91977770002');
		});

		it('robô que preenche o campo escondido ouve que deu certo, e nada é gravado', async () => {
			const res = await pedir(pedido({ site: 'https://spam.exemplo' }));
			expect(res.status).toBe(200);
			expect((await res.json()).ok).toBe(true);
			expect(await guardados()).toHaveLength(0);
		});

		it('com 300 pedidos na lista, recusa gente nova, mas não quem já está nela', async () => {
			await ctx.db.insert(cadastroPendente).values(
				Array.from({ length: 300 }, (_, i) => ({
					nome: `Pedido ${i}`,
					email: `pedido${i}@exemplo.com`
				}))
			);
			const nova = await pedir(pedido());
			expect(nova.status).toBe(429);
			expect((await nova.json()).erro).toMatch(/lista/i);
			expect(await guardados()).toHaveLength(300);

			expect((await pedir(pedido({ email: 'pedido7@exemplo.com' }))).status).toBe(200);
			expect(await guardados()).toHaveLength(300);
		});
	});

	describe('o aviso à liderança', () => {
		beforeAll(async () => {
			await ctx.db
				.insert(featureFlag)
				.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled: true });
		});

		it('um por dia para líderes e conselheiros, sem o nome de quem pediu', async () => {
			await pedir(pedido());
			await pedir(pedido({ nome: 'Ciclano Souza', email: 'ciclano@exemplo.com' }));

			const avisos = await ctx.db
				.select()
				.from(notification)
				.where(inArray(notification.personId, Object.values(id)));
			expect(avisos.map((a) => a.personId).sort()).toEqual(
				[id.lider, id.conselheiro, id.doSubgrupo].sort()
			);
			for (const a of avisos) {
				expect(a.href).toBe('/pessoas/cadastros');
				expect(a.title).toBe('Pedidos de acesso ao app');
				// Pode aparecer na tela bloqueada do celular.
				expect(`${a.title} ${a.body}`).not.toMatch(/Fulano|Ciclano|exemplo\.com|98888/);
			}
		});
	});

	describe('a lista da liderança', () => {
		beforeEach(async () => {
			await ctx.db.delete(cadastroRecebido);
		});

		it('líder e conselheiro veem os pedidos, os mais antigos primeiro', async () => {
			await naLista('Ciclano Souza', { criadoEm: new Date(Date.now() - 2 * DIA_MS) });
			await naLista('Beltrana Lima', {
				telefone: '91988880001',
				criadoEm: new Date(Date.now() - 60 * DIA_MS)
			});

			for (const token of [tk.lider, tk.conselheiro, tk.doSubgrupo]) {
				const pedidos = await listar(token);
				expect(pedidos.map((p) => p.nome)).toEqual(['Beltrana Lima', 'Ciclano Souza']);
				expect(pedidos[0]).toMatchObject({
					email: 'beltrana@exemplo.com',
					telefone: '91988880001',
					cadastros: [],
					fichaId: null
				});
			}
		});

		it('membro não vê os pedidos nem tira da lista, e quem não entrou também não', async () => {
			const pedidoId = await naLista('Ciclano Souza');
			expect((await pedidosRoute.GET(chamar({ token: tk.membro }))).status).toBe(403);
			expect((await pedidosRoute.GET(chamar())).status).toBe(401);
			expect((await tirar(pedidoId, tk.membro)).status).toBe(403);
			expect(
				(await pedidoRoute.DELETE(chamar({ method: 'DELETE', params: { id: pedidoId } }))).status
			).toBe(401);
			expect(await guardados()).toHaveLength(1);
		});

		it('mostra quem já está no cadastro, pelo telefone, pelo e-mail ou pelo nome', async () => {
			const [comTelefone] = await ctx.db
				.insert(person)
				.values({ teamId: ctx.teamId, fullName: 'Beltrano Dias' })
				.returning({ id: person.id });
			await ctx.db
				.insert(personProfile)
				.values({ personId: comTelefone!.id, status: 'membro', phone: '91977770003' });
			const [removida] = await ctx.db
				.insert(person)
				.values({ teamId: ctx.teamId, fullName: 'Ciclana Reis', deletedAt: new Date() })
				.returning({ id: person.id });

			// Pedidos antigos guardam o telefone como a pessoa digitou.
			await naLista('Beto', { telefone: '+55 (91) 97777-0003' });
			await naLista('Joao', { email: 'membro.joao@eagles.test' });
			await naLista('CICLANA  réis');
			await naLista('Gente Nova');

			const porNome = Object.fromEntries((await listar()).map((p) => [p.nome, p.cadastros]));
			expect(porNome).toEqual({
				Beto: [{ id: comTelefone!.id, nome: 'Beltrano Dias', motivo: 'telefone', removida: false }],
				Joao: [{ id: id.membro, nome: 'Membro Joao', motivo: 'email', removida: false }],
				'CICLANA  réis': [
					{ id: removida!.id, nome: 'Ciclana Reis', motivo: 'nome', removida: true }
				],
				'Gente Nova': []
			});
		});

		it('aponta a ficha que a pessoa já mandou, se ela ainda espera revisão', async () => {
			const [doAdulto, , doMenor] = await ctx.db
				.insert(cadastroRecebido)
				.values([
					{ teamId: ctx.teamId, nome: 'Fulano', telefone: '91988880001', email: null },
					{
						teamId: ctx.teamId,
						nome: 'Descartada',
						email: 'ciclano@exemplo.com',
						status: 'descartado',
						decididoEm: new Date()
					},
					{
						teamId: ctx.teamId,
						nome: 'Lucas Teen',
						menor: true,
						respostas: { responsavel: { nome: 'Marta Teen', telefone: '91955550003' } }
					}
				])
				.returning({ id: cadastroRecebido.id });
			await naLista('Fulano de Tal', { telefone: '(91) 98888-0001' });
			await naLista('Ciclano Souza');
			// Na ficha de 16 ou 17 anos, quem pede acesso é o responsável.
			await naLista('Marta Teen', { telefone: '91955550003' });

			const fichas = Object.fromEntries((await listar()).map((p) => [p.nome, p.fichaId]));
			expect(fichas).toEqual({
				'Fulano de Tal': doAdulto!.id,
				'Ciclano Souza': null,
				'Marta Teen': doMenor!.id
			});
		});

		it('tirar da lista apaga os dados, e a auditoria não guarda de quem era', async () => {
			const pedidoId = await naLista('Ciclano Souza', { telefone: '91988880001' });
			await naLista('Beltrana Lima');

			const res = await tirar(pedidoId, tk.conselheiro);
			expect(res.status).toBe(200);
			expect((await guardados()).map((p) => p.nome)).toEqual(['Beltrana Lima']);

			const registros = await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, pedidoId));
			expect(registros).toHaveLength(1);
			expect(registros[0]).toMatchObject({
				action: 'cadastro.pedido_removido',
				actorPersonId: id.conselheiro
			});
			expect(JSON.stringify(registros)).not.toMatch(/Ciclano|ciclano|98888/);

			// Outra pessoa da liderança já tirou: não é erro do app, e a tela precisa saber.
			expect((await tirar(pedidoId)).status).toBe(404);
			expect((await tirar('nao-e-um-id')).status).toBe(400);
		});

		it('conta no atalho de Pessoas e nas Pendências do Início, só para quem responde', async () => {
			await naLista('Ciclano Souza');
			await ctx.db.insert(cadastroRecebido).values([
				{ teamId: ctx.teamId, nome: 'Ficha 1' },
				{ teamId: ctx.teamId, nome: 'Ficha 2' },
				{ teamId: ctx.teamId, nome: 'Ficha decidida', status: 'aprovado', decididoEm: new Date() }
			]);

			for (const token of [tk.lider, tk.conselheiro, tk.doSubgrupo]) {
				const atalho = await (await linkRoute.GET(chamar({ token }))).json();
				expect(atalho).toMatchObject({ pedidos: 1, pendentes: 2 });
				const inicio = await (await inicioRoute.GET(chamar({ token }))).json();
				expect(inicio.dashboard.pendencias).toMatchObject({
					pedidosDeAcesso: 1,
					fichasParaRevisar: 2
				});
			}
			// A conselheira de um subgrupo só tem o painel de membro, com o que ela responde e mais nada.
			const dela = await (await inicioRoute.GET(chamar({ token: tk.doSubgrupo }))).json();
			expect(dela.dashboard.perfil).toBe('membro');
			expect(Object.keys(dela.dashboard.pendencias)).toEqual([
				'pedidosDeAcesso',
				'fichasParaRevisar',
				'escalasPropostas'
			]);
			const doMembro = await (await inicioRoute.GET(chamar({ token: tk.membro }))).json();
			expect(doMembro.dashboard.pendencias).toBeUndefined();
		});
	});

	it('quando a pessoa aceita o convite, o pedido dela sai da lista', async () => {
		const [p] = await ctx.db
			.insert(person)
			.values({ teamId: ctx.teamId, fullName: 'Beltrana Lima' })
			.returning({ id: person.id });
		await ctx.db.insert(personProfile).values({ personId: p!.id, whatsapp: '91966660004' });
		await ctx.db.insert(userAccount).values({ personId: p!.id, email: 'beltrana@exemplo.com' });
		await naLista('Beltrana', { email: 'Outro@exemplo.com', telefone: '91 96666-0004' });
		await naLista('Bel', { email: 'beltrana@exemplo.com' });
		await naLista('Ciclano Souza', { telefone: '91988880001' });

		const { token } = await issueInvite(ctx.db, {
			teamId: ctx.teamId,
			personId: p!.id,
			createdByPersonId: id.lider!
		});
		const res = await conviteRoute.POST(
			chamar({ body: { senha: 'Aguia2026', confirmacao: 'Aguia2026' }, params: { token } })
		);
		expect(res.status).toBe(201);
		expect((await guardados()).map((g) => g.nome)).toEqual(['Ciclano Souza']);
	});
});
