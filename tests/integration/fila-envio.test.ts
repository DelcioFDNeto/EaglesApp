/**
 * Fila de envio (Web Push e WhatsApp): quem publica não espera os disparos, e
 * nenhuma mensagem se perde por silêncio, falha passageira ou público grande.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { esvaziarFila } from './helpers/fila';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	featureFlag,
	filaEnvio,
	notification,
	person as personTable,
	personProfile,
	personRole,
	userAccount
} from '../../src/lib/server/db/schema';
import {
	enfileirar,
	iniciarFila,
	pararFila,
	type NovoEnvio
} from '../../src/lib/server/notificacoes/fila';
import {
	gerarLembretesAniversario,
	notificarPessoa,
	type NotificarPessoaParams
} from '../../src/lib/server/notificacoes/motor';
import { fimDoSilencio } from '../../src/lib/server/notificacoes/silencio';
import { salvarConfigWhatsapp } from '../../src/lib/server/whatsapp/config';
import * as anunciosRoute from '../../src/routes/api/comunicacao/anuncios/+server';
import * as anuncioIdRoute from '../../src/routes/api/comunicacao/anuncios/[id]/+server';
import * as notificacoesRoute from '../../src/routes/api/notificacoes/+server';

const MEMBROS = 70;
const MEIO_DIA = new Date('2026-12-01T15:00:00Z'); // 12h em Brasília
const ONZE_DA_NOITE = new Date('2026-12-02T02:00:00Z'); // 23h de 01/12
const SETE_DA_MANHA = new Date('2026-12-02T10:00:00Z');
const minutosDepois = (base: Date, min: number) => new Date(base.getTime() + min * 60_000);

let ctx: BancoDeTeste;
let liderId: string;
let membroId: string;
let token: string;
let responder: () => Response | Promise<Response>;
let enviadas: string[];

const pedido = (metodo: string, caminho: string, corpo?: unknown, params = {}) =>
	({
		request: new Request(`https://app.eagles.test${caminho}`, {
			method: metodo,
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
			body: corpo === undefined ? undefined : JSON.stringify(corpo)
		}),
		params,
		locals: {}
	}) as any;

const publicar = (enviarWhatsapp: boolean) =>
	anunciosRoute.POST(
		pedido('POST', '/api/comunicacao/anuncios', {
			title: 'Acampamento',
			body: 'Saída sábado, às 6h.',
			audienceScope: 'all',
			publicarAgora: true,
			enviarWhatsapp
		})
	);

const naFila = (canal: string) => ctx.db.select().from(filaEnvio).where(eq(filaEnvio.canal, canal));

const lembrete = (): NovoEnvio => ({
	teamId: ctx.teamId,
	personId: membroId,
	canal: 'whatsapp',
	conteudo: { mensagem: 'Oi', tipo: 'lembrete' }
});

const avisar = (kind: NotificarPessoaParams['kind'], extras: Partial<NotificarPessoaParams> = {}) =>
	notificarPessoa(ctx.db, {
		teamId: ctx.teamId,
		personId: membroId,
		kind,
		title: 'Aviso',
		body: 'Corpo do aviso.',
		agora: MEIO_DIA,
		...extras
	});

describe('fila de envio', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();

		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled: true });

		const pessoas = await ctx.db
			.insert(personTable)
			.values(
				Array.from({ length: MEMBROS + 1 }, (_, i) => ({
					teamId: ctx.teamId,
					fullName: `Pessoa ${i}`,
					birthDate: '1995-05-05'
				}))
			)
			.returning({ id: personTable.id });
		liderId = pessoas[0]!.id;
		membroId = pessoas[1]!.id;
		await ctx.db.insert(userAccount).values({ personId: liderId, email: 'lider@eagles.test' });
		await ctx.db
			.insert(personRole)
			.values({ personId: liderId, roleId: ctx.papeis.lider!, scopeType: 'global' });
		// O líder fica sem telefone: só os membros recebem no WhatsApp.
		await ctx.db.insert(personProfile).values(
			pessoas.slice(1).map((p, i) => ({
				personId: p.id,
				status: 'membro',
				whatsapp: `919800${String(i).padStart(5, '0')}`
			}))
		);
		token = await tokenPara(ctx.db, liderId);

		// Sem grupo configurado: o aviso vai para cada pessoa.
		const salvo = await salvarConfigWhatsapp(ctx.db, {
			teamId: ctx.teamId,
			actorPersonId: liderId,
			entrada: {
				provedor: 'evolution',
				baseUrl: 'http://evolution:8080',
				instancia: 'eagles',
				apiKey: 'chave-de-teste',
				enviarLembretes: true,
				enviarAvisos: true,
				enviarConvitesESenha: true,
				enviarModelos: true
			}
		});
		expect(salvo.ok).toBe(true);
	}, 60_000);

	beforeEach(async () => {
		await ctx.db.delete(filaEnvio);
		await ctx.db.delete(notification);
		enviadas = [];
		responder = () => new Response('{}', { status: 201 });
		vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
			enviadas.push(JSON.parse(String(init?.body)).text);
			return responder();
		});
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.spyOn(console, 'warn').mockImplementation(() => {});
	});

	afterEach(() => {
		pararFila();
		vi.restoreAllMocks();
	});

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('publicar só enfileira; depois a mensagem sai para todos, mesmo acima de 60', async () => {
		const res = await publicar(true);
		expect(res.status).toBe(201);
		expect((await res.json()).whatsappResultado).toEqual({
			ok: true,
			modo: 'individual',
			mensagens: MEMBROS
		});
		expect(enviadas).toHaveLength(0);

		await esvaziarFila(ctx.db);
		expect(enviadas).toHaveLength(MEMBROS);
		expect(enviadas[0]).toBe('*Acampamento*\n\nSaída sábado, às 6h.');
		expect(await naFila('whatsapp')).toHaveLength(0);
	});

	it('com o WhatsApp desmarcado, o aviso não vai para o WhatsApp de ninguém', async () => {
		expect((await publicar(false)).status).toBe(201);
		expect(await naFila('push')).toHaveLength(MEMBROS);
		expect(await naFila('whatsapp')).toHaveLength(0);
	});

	it('apagar ou arquivar o aviso cancela o que ainda não saiu', async () => {
		for (const tirar of [
			(id: string) => anuncioIdRoute.DELETE(pedido('DELETE', '/api/x', undefined, { id })),
			(id: string) =>
				anuncioIdRoute.PATCH(pedido('PATCH', '/api/x', { status: 'archived' }, { id }))
		]) {
			const { anuncio } = await (await publicar(true)).json();
			expect(await naFila('whatsapp')).toHaveLength(MEMBROS);
			expect((await tirar(anuncio.id)).status).toBe(200);
			expect(await ctx.db.select().from(filaEnvio)).toHaveLength(0);
		}
	});

	it('no silêncio, o aviso entra no app e o celular só toca de manhã', async () => {
		const r = await notificarPessoa(ctx.db, {
			teamId: ctx.teamId,
			personId: membroId,
			kind: 'financeiro',
			title: 'Despesa aprovada',
			body: 'Compra de água.',
			agora: ONZE_DA_NOITE
		});
		expect(r.criada).toBe(true);

		await esvaziarFila(ctx.db, ONZE_DA_NOITE);
		expect(enviadas).toHaveLength(0);
		const [espera] = await naFila('whatsapp');
		expect(espera).toMatchObject({ enviarEm: SETE_DA_MANHA, tentativas: 0 });

		await esvaziarFila(ctx.db, SETE_DA_MANHA);
		expect(enviadas).toEqual(['*Eagles · Despesa aprovada*\nCompra de água.']);
	});

	it('do sexto aviso do dia em diante, entra no app sem tocar no celular', async () => {
		for (let i = 0; i < 7; i++) await avisar('anuncio');
		expect(await ctx.db.select().from(notification)).toHaveLength(7);
		expect(await naFila('push')).toHaveLength(5);
		expect(await naFila('whatsapp')).toHaveLength(5);
	});

	it('com o dia cheio, os avisos importantes ainda tocam, até 10 no total', async () => {
		for (let i = 0; i < 12; i++) await avisar('anuncio');
		for (let i = 0; i < 7; i++) await avisar('escala');
		expect(await ctx.db.select().from(notification)).toHaveLength(19);
		expect(await naFila('push')).toHaveLength(10);
	});

	it('com o dia cheio, o lembrete automático fica para a manhã seguinte, e aí toca', async () => {
		for (let i = 0; i < 5; i++) await avisar('anuncio');
		const lembrete = { recalculado: true, dedupeKey: 'lembrete:evento:1:24h' };
		expect((await avisar('evento', lembrete)).criada).toBe(false);

		expect((await avisar('evento', { ...lembrete, agora: SETE_DA_MANHA })).criada).toBe(true);
		expect(await naFila('push')).toHaveLength(6);
	});

	it('no aniversário, só o aniversariante recebe no WhatsApp', async () => {
		await ctx.db
			.update(personTable)
			.set({ birthDate: '1995-12-01' })
			.where(eq(personTable.id, membroId));

		await gerarLembretesAniversario(ctx.db, MEIO_DIA);
		expect((await naFila('whatsapp')).map((e) => e.personId)).toEqual([membroId]);
		// No app (e no alerta do celular), todos: os membros e o líder.
		expect(await naFila('push')).toHaveLength(MEMBROS + 1);
	});

	it('apagar a notificação não faz o lembrete voltar e tocar de novo', async () => {
		await ctx.db
			.update(personTable)
			.set({ birthDate: '1995-12-01' })
			.where(eq(personTable.id, membroId));
		const url = new URL('https://app.eagles.test/api/notificacoes');
		const listar = async () =>
			(await (await notificacoesRoute.GET({ ...pedido('GET', '/api/notificacoes'), url })).json())
				.notificacoes;
		const apagar = async (alvo: unknown) =>
			(
				await notificacoesRoute.DELETE({ ...pedido('DELETE', '/api/notificacoes', alvo), url })
			).json();

		await gerarLembretesAniversario(ctx.db, MEIO_DIA);
		const [aviso] = await listar();
		expect(await apagar({ id: aviso.id })).toMatchObject({ removidas: 1, naoLidas: 0 });

		expect(await gerarLembretesAniversario(ctx.db, minutosDepois(MEIO_DIA, 30))).toBe(0);
		expect(await listar()).toEqual([]);
		expect(await naFila('push')).toHaveLength(MEMBROS + 1);

		// O que foi apagado não conta como lida nem deixa o texto guardado.
		expect(await apagar({ lidas: true })).toMatchObject({ removidas: 0 });
		const guardado = await ctx.db
			.select()
			.from(notification)
			.where(eq(notification.personId, liderId));
		expect(JSON.stringify(guardado)).not.toContain(aviso.title);
	});

	it('calcula o fim do silêncio, inclusive em janela que não vira a noite', () => {
		expect(fimDoSilencio(MEIO_DIA)).toBeNull();
		expect(fimDoSilencio(minutosDepois(ONZE_DA_NOITE, 25))).toEqual(SETE_DA_MANHA);
		expect(fimDoSilencio(MEIO_DIA, 11, 14)).toEqual(minutosDepois(MEIO_DIA, 120));
	});

	it('servidor fora do ar: tenta de novo até conseguir, e desiste depois da quarta vez', async () => {
		responder = () => new Response('', { status: 503 });
		await enfileirar(ctx.db, [lembrete()], MEIO_DIA);
		await esvaziarFila(ctx.db, MEIO_DIA);
		await esvaziarFila(ctx.db, MEIO_DIA); // ainda não é hora
		expect(enviadas).toHaveLength(1);

		responder = () => new Response('{}', { status: 201 });
		await esvaziarFila(ctx.db, minutosDepois(MEIO_DIA, 1));
		expect(enviadas).toHaveLength(2);
		expect(await naFila('whatsapp')).toHaveLength(0);

		responder = () => Promise.reject(new TypeError('fetch failed'));
		await enfileirar(ctx.db, [lembrete()], MEIO_DIA);
		for (const min of [0, 1, 6, 36, 120]) await esvaziarFila(ctx.db, minutosDepois(MEIO_DIA, min));
		expect(enviadas).toHaveLength(2 + 4);
		expect(await naFila('whatsapp')).toHaveLength(0);
	});

	it('não repete quando repetir não resolve ou duplicaria a mensagem', async () => {
		for (const falha of [
			() => new Response('', { status: 401 }),
			() => Promise.reject(new DOMException('The operation was aborted due to timeout'))
		]) {
			responder = falha;
			await enfileirar(ctx.db, [lembrete()], MEIO_DIA);
			await esvaziarFila(ctx.db, MEIO_DIA);
			expect(await naFila('whatsapp')).toHaveLength(0);
		}
		expect(enviadas).toHaveLength(2);
	});

	it('com duas cópias da API no ar (deploy), ninguém recebe em dobro', async () => {
		await enfileirar(ctx.db, Array.from({ length: 5 }, lembrete), MEIO_DIA);
		await Promise.all([esvaziarFila(ctx.db, MEIO_DIA), esvaziarFila(ctx.db, MEIO_DIA)]);
		expect(enviadas).toHaveLength(5);
	});

	it('mensagem parada há mais de dois dias não é enviada', async () => {
		await enfileirar(ctx.db, [lembrete()], MEIO_DIA);
		await esvaziarFila(ctx.db, minutosDepois(MEIO_DIA, 49 * 60));
		expect(enviadas).toHaveLength(0);
		expect(await naFila('whatsapp')).toHaveLength(0);
	});

	it('com a API no ar, o envio sai sozinho logo depois de entrar na fila', async () => {
		iniciarFila(() => ctx.db);
		await enfileirar(ctx.db, [{ ...lembrete(), respeitarSilencio: false }]);
		await vi.waitFor(() => expect(enviadas).toEqual(['Oi']), { timeout: 10_000 });
		await vi.waitFor(async () => expect(await naFila('whatsapp')).toHaveLength(0), {
			timeout: 10_000
		});
	});
});
