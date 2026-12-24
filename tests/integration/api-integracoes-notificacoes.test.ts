/**
 * Testes de integração das integrações exclusivas do Master (IA multi-provedor,
 * WhatsApp direto, Web Push VAPID) e das melhorias nas notificações.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { esvaziarFila } from './helpers/fila';
import { fixarHoraEmBrasilia } from './helpers/relogio';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	auditLog,
	escala,
	event as eventTable,
	eventType,
	featureFlag,
	financeCategory,
	group as groupTable,
	groupMember,
	notification,
	notificationPreference,
	person as personTable,
	personProfile,
	personRole as personRoleTable,
	pushSubscription,
	responsabilidade,
	setting,
	userAccount as userAccountTable,
	whatsappDeliveryLog
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { tokenPara } from './helpers/token';
import { resetEnvCache } from '../../src/lib/server/env';

import * as integracoesRoute from '../../src/routes/api/admin/integracoes/+server';
import * as iaConfigRoute from '../../src/routes/api/admin/integracoes/ia/+server';
import * as iaModelosRoute from '../../src/routes/api/admin/integracoes/ia/modelos/+server';
import * as iaTestarRoute from '../../src/routes/api/admin/integracoes/ia/testar/+server';
import * as wppConfigRoute from '../../src/routes/api/admin/integracoes/whatsapp/+server';
import * as wppTestarRoute from '../../src/routes/api/admin/integracoes/whatsapp/testar/+server';
import * as pushAdminRoute from '../../src/routes/api/admin/integracoes/push/+server';
import * as iaStatusRoute from '../../src/routes/api/ia/status/+server';
import * as wppStatusRoute from '../../src/routes/api/comunicacao/whatsapp/status/+server';
import * as wppEnviarRoute from '../../src/routes/api/comunicacao/whatsapp/enviar/+server';
import * as anunciosRoute from '../../src/routes/api/comunicacao/anuncios/+server';
import * as anuncioIdRoute from '../../src/routes/api/comunicacao/anuncios/[id]/+server';
import * as preferenciasRoute from '../../src/routes/api/comunicacao/preferencias/+server';
import * as notificacoesRoute from '../../src/routes/api/notificacoes/+server';
import * as pushUserRoute from '../../src/routes/api/notificacoes/push/+server';
import * as escalaIdRoute from '../../src/routes/api/escalas/[id]/+server';
import * as conviteRoute from '../../src/routes/api/pessoas/[id]/convite/+server';
import {
	enviarWebPushParaPessoa,
	lerResumoPushMaster
} from '../../src/lib/server/notificacoes/push';
import { notificarAprovadoresDespesa } from '../../src/lib/server/notificacoes/motor';

/** O envio de verdade sairia para a internet: aqui só se anota para onde ele iria. */
const enviarPush = vi.hoisted(() => vi.fn(async (_aparelho: { endpoint: string }) => ({})));
vi.mock('web-push', async (carregar) => ({
	...(await carregar<object>()),
	default: undefined,
	sendNotification: enviarPush
}));

const hashDeTeste = hashPassword('senha12345');
let ctx: BancoDeTeste;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};

function req(
	path: string,
	token: string,
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
	body?: unknown,
	params: Record<string, string> = {}
) {
	const url = new URL(`https://app.eagles.test${path}`);
	return {
		request: new Request(url, {
			method,
			headers: {
				...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
				Authorization: `Bearer ${token}`
			},
			body: body !== undefined ? JSON.stringify(body) : undefined
		}),
		url,
		params,
		locals: {},
		getClientAddress: () => '127.0.0.1'
	} as any;
}

async function criarPessoa(
	nome: string,
	papel: string,
	escopo: 'global' | 'self',
	opts: { nascimento?: string; telefone?: string; grupoId?: string; semConta?: boolean } = {}
) {
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome, birthDate: opts.nascimento ?? '1995-05-05' })
		.returning({ id: personTable.id });
	if (!opts.semConta) {
		await ctx.db.insert(userAccountTable).values({
			personId: p!.id,
			email: `${nome.toLowerCase().replace(/[^a-z]+/g, '.')}@eagles.test`,
			phone: opts.telefone ?? null,
			passwordHash: await hashDeTeste
		});
	}
	await ctx.db
		.insert(personRoleTable)
		.values({ personId: p!.id, roleId: ctx.papeis[papel]!, scopeType: escopo, scopeId: null });
	await ctx.db.insert(personProfile).values({
		personId: p!.id,
		status: 'membro',
		phone: opts.telefone ?? null,
		whatsapp: opts.telefone ?? null
	});
	if (opts.grupoId) {
		await ctx.db.insert(groupMember).values({ groupId: opts.grupoId, personId: p!.id });
	}
	return p!.id;
}

describe('integrações (exclusivo Master), WhatsApp direto e notificações', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();

		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		await ctx.db.insert(featureFlag).values([
			{ teamId: ctx.teamId, key: 'ia_assistente', enabled: true },
			{ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled: true }
		]);

		const [g] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG Águias', slug: 'pg-aguias' })
			.returning({ id: groupTable.id });
		id.grupo = g!.id;

		id.master = await criarPessoa('Master Dev', 'master', 'global', {
			telefone: '91980000001'
		});
		id.lider = await criarPessoa('Lider Ana', 'lider', 'global', {
			telefone: '91980000002'
		});
		id.membro = await criarPessoa('Membro Lucas', 'membro', 'self', {
			telefone: '91980000003',
			grupoId: id.grupo
		});
		id.membro2 = await criarPessoa('Membro Pedro', 'membro', 'self', {
			telefone: '91980000004',
			grupoId: id.grupo
		});
		id.menor = await criarPessoa('Menor Gabriel', 'membro', 'self', {
			nascimento: '2010-03-10',
			telefone: '91980000005',
			grupoId: id.grupo
		});
		id.semConta = await criarPessoa('Novo Visitante', 'visitante', 'self', {
			telefone: '91984928535',
			semConta: true
		});

		tk.master = await tokenPara(ctx.db, id.master!);
		tk.lider = await tokenPara(ctx.db, id.lider!);
		tk.membro = await tokenPara(ctx.db, id.membro!);
		tk.membro2 = await tokenPara(ctx.db, id.membro2!);
	}, 60_000);

	afterAll(async () => {
		vi.restoreAllMocks();
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('bloqueia Líder e Membro (403) em todas as rotas de configuração de integrações', async () => {
		for (const token of [tk.lider!, tk.membro!]) {
			expect((await integracoesRoute.GET(req('/api/admin/integracoes', token))).status).toBe(403);
			expect(
				(
					await iaConfigRoute.PUT(
						req('/api/admin/integracoes/ia', token, 'PUT', { provedor: 'gemini', apiKey: 'x' })
					)
				).status
			).toBe(403);
			expect(
				(
					await iaTestarRoute.POST(
						req('/api/admin/integracoes/ia/testar', token, 'POST', { provedor: 'deterministico' })
					)
				).status
			).toBe(403);
			expect(
				(
					await iaModelosRoute.POST(
						req('/api/admin/integracoes/ia/modelos', token, 'POST', { provedor: 'deterministico' })
					)
				).status
			).toBe(403);
			expect(
				(
					await wppConfigRoute.PUT(
						req('/api/admin/integracoes/whatsapp', token, 'PUT', { provedor: 'desativado' })
					)
				).status
			).toBe(403);
			expect(
				(
					await wppTestarRoute.POST(
						req('/api/admin/integracoes/whatsapp/testar', token, 'POST', { acao: 'status' })
					)
				).status
			).toBe(403);
			expect(
				(
					await pushAdminRoute.POST(
						req('/api/admin/integracoes/push', token, 'POST', { acao: 'gerar' })
					)
				).status
			).toBe(403);
		}
	});

	it('Master configura Gemini com chave cifrada em repouso, sem vazar na resposta nem na auditoria', async () => {
		const chaveSecreta = 'AIzaSySEGREDO_INTEGRACAO_7744';
		const resPut = await iaConfigRoute.PUT(
			req('/api/admin/integracoes/ia', tk.master!, 'PUT', {
				provedor: 'gemini',
				modelo: 'gemini-2.5-flash',
				apiKey: chaveSecreta,
				timeoutMs: 25000
			})
		);
		expect(resPut.status).toBe(200);
		const dPut = await resPut.json();
		expect(dPut.ia.provedor).toBe('gemini');
		expect(dPut.ia.temChave).toBe(true);
		expect(dPut.ia.chaveMascarada).toBe('••••7744');
		expect(JSON.stringify(dPut)).not.toContain(chaveSecreta);

		// Verifica criptografia no banco
		const [linhaSetting] = await ctx.db.select().from(setting).where(eq(setting.key, 'ia_config'));
		expect(JSON.stringify(linhaSetting?.value)).not.toContain(chaveSecreta);
		expect((linhaSetting?.value as { apiKeyEnc?: string }).apiKeyEnc?.startsWith('enc:v1:')).toBe(
			true
		);

		// Verifica auditoria sem segredo
		const logsAudit = await ctx.db
			.select()
			.from(auditLog)
			.where(eq(auditLog.action, 'integracao.ia_alterada'));
		expect(logsAudit.length).toBe(1);
		expect(JSON.stringify(logsAudit[0])).not.toContain(chaveSecreta);

		// Status público do Assistente mostra provedor/modelo, nunca chave nem URL
		const resStatus = await iaStatusRoute.GET(req('/api/ia/status', tk.lider!));
		const dStatus = await resStatus.json();
		expect(dStatus.provedorIa.provedor).toBe('gemini');
		expect(dStatus.provedorIa.modelo).toBe('gemini-2.5-flash');
		expect(JSON.stringify(dStatus)).not.toContain(chaveSecreta);

		// Atualizar modelo sem reenviar chave preserva a chave salva
		const resPut2 = await iaConfigRoute.PUT(
			req('/api/admin/integracoes/ia', tk.master!, 'PUT', {
				provedor: 'gemini',
				modelo: 'gemini-2.5-pro',
				timeoutMs: 30000
			})
		);
		expect(resPut2.status).toBe(200);
		const dPut2 = await resPut2.json();
		expect(dPut2.ia.temChave).toBe(true);
		expect(dPut2.ia.chaveMascarada).toBe('••••7744');
	});

	it('Master configura WhatsApp (Evolution API), envia aviso/convite e bloqueia menor sem LGPD', async () => {
		const tokenWpp = 'evo-secret-token-8822';
		const resWpp = await wppConfigRoute.PUT(
			req('/api/admin/integracoes/whatsapp', tk.master!, 'PUT', {
				provedor: 'evolution',
				baseUrl: 'http://evolution:8080',
				instancia: 'eagles',
				apiKey: tokenWpp,
				grupoGeralJid: '120363099999999@g.us',
				gruposPorSubgrupo: { [id.grupo!]: '120363088888888@g.us' },
				enviarLembretes: true,
				enviarAvisos: true,
				enviarConvitesESenha: true,
				enviarModelos: true
			})
		);
		expect(resWpp.status).toBe(200);
		const dWpp = await resWpp.json();
		expect(dWpp.whatsapp.ativo).toBe(true);
		expect(dWpp.whatsapp.chaveMascarada).toBe('••••8822');
		expect(JSON.stringify(dWpp)).not.toContain(tokenWpp);

		// Status público não expõe credencial nem URL
		const resPub = await wppStatusRoute.GET(req('/api/comunicacao/whatsapp/status', tk.membro!));
		const dPub = await resPub.json();
		expect(dPub.whatsapp.ativo).toBe(true);
		expect(dPub.whatsapp.temGrupoGeral).toBe(true);
		expect(JSON.stringify(dPub)).not.toContain(tokenWpp);
		expect(JSON.stringify(dPub)).not.toContain('evolution:8080');

		// Intercepta chamadas HTTP para a Evolution API
		const chamadasWpp: Array<{ url: string; body: Record<string, unknown> }> = [];
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
			const url = typeof input === 'string' ? input : input.toString();
			chamadasWpp.push({
				url,
				body: init?.body ? JSON.parse(String(init.body)) : {}
			});
			return new Response(JSON.stringify({ key: { id: 'msg-1' } }), { status: 201 });
		});

		try {
			// 1. Envio direto de mensagem de modelo para grupo geral
			const resEnvGrupo = await wppEnviarRoute.POST(
				req('/api/comunicacao/whatsapp/enviar', tk.lider!, 'POST', {
					modo: 'grupo_geral',
					mensagem: 'Encontro sexta às 19h30!'
				})
			);
			expect(resEnvGrupo.status).toBe(200);
			expect(chamadasWpp.at(-1)?.url).toBe('http://evolution:8080/message/sendText/eagles');
			expect(chamadasWpp.at(-1)?.body.number).toBe('120363099999999@g.us');

			// 2. LGPD: tentativa de envio individual para menor sem consentimento é bloqueada (403)
			const resMenor = await wppEnviarRoute.POST(
				req('/api/comunicacao/whatsapp/enviar', tk.lider!, 'POST', {
					modo: 'pessoa',
					personId: id.menor,
					mensagem: 'Oi!'
				})
			);
			expect(resMenor.status).toBe(403);

			// 3. Convite com envio direto no WhatsApp + log sanitizado (sem URL de convite)
			const resConvite = await conviteRoute.POST(
				req(
					`/api/pessoas/${id.semConta}/convite`,
					tk.lider!,
					'POST',
					{ enviarWhatsappDireto: true },
					{ id: id.semConta! }
				)
			);
			expect(resConvite.status).toBe(201);
			const dConvite = await resConvite.json();
			expect(dConvite.whatsappEnviado).toBe(true);
			expect(dConvite.whatsapp).toContain('https://wa.me/');

			// 4. Anúncio publicado com enviarWhatsapp=true dispara no grupo geral
			const resAnuncio = await anunciosRoute.POST(
				req('/api/comunicacao/anuncios', tk.lider!, 'POST', {
					title: 'Culto Especial',
					body: 'Sábado às 19h na igreja!',
					audienceScope: 'all',
					publicarAgora: true,
					enviarWhatsapp: true
				})
			);
			expect(resAnuncio.status).toBe(201);
			const dAnuncio = await resAnuncio.json();
			expect(dAnuncio.whatsappResultado?.ok).toBe(true);
			expect(dAnuncio.whatsappResultado?.modo).toBe('grupo');
			await esvaziarFila(ctx.db);
			expect(chamadasWpp.at(-1)?.body).toMatchObject({
				number: '120363099999999@g.us',
				text: '*Culto Especial*\n\nSábado às 19h na igreja!'
			});

			const logs = await ctx.db.select().from(whatsappDeliveryLog);
			expect(logs.length).toBeGreaterThanOrEqual(3);
			// Nunca grava link de convite nem número completo no log
			expect(JSON.stringify(logs)).not.toContain('984928535');
			expect(JSON.stringify(logs)).not.toContain('/convite/');
		} finally {
			fetchSpy.mockRestore();
			// Desliga WhatsApp para não interferir nos testes de notificação seguintes
			await wppConfigRoute.PUT(
				req('/api/admin/integracoes/whatsapp', tk.master!, 'PUT', { provedor: 'desativado' })
			);
		}
	});

	it('sem chaves de alerta, variável vazia do compose vale como não configurada', async () => {
		vi.stubEnv('VAPID_PUBLIC_KEY', '');
		vi.stubEnv('VAPID_SUBJECT', '');
		try {
			expect(await lerResumoPushMaster(ctx.db, ctx.teamId)).toMatchObject({
				configurado: false,
				publicKey: null,
				subject: 'mailto:suporte@eagles.local'
			});
		} finally {
			vi.unstubAllEnvs();
		}
	});

	it('Master gera chaves VAPID, entrega Web Push real e remove assinaturas 410 expiradas', async () => {
		const resGen = await pushAdminRoute.POST(
			req('/api/admin/integracoes/push', tk.master!, 'POST', {
				acao: 'gerar',
				subject: 'mailto:admin@eagles.test'
			})
		);
		expect(resGen.status).toBe(200);
		const dGen = await resGen.json();
		expect(dGen.push.configurado).toBe(true);
		expect(dGen.push.publicKey).toBeTruthy();

		// Usuário consulta GET /api/notificacoes/push e recebe a chave pública gerada no banco
		const resUser = await pushUserRoute.GET(req('/api/notificacoes/push', tk.membro!));
		const dUser = await resUser.json();
		expect(dUser.vapidPublicKey).toBe(dGen.push.publicKey);

		// Registra 2 assinaturas: 1 válida e 1 expirada (retornará 410)
		await ctx.db.insert(pushSubscription).values([
			{
				personId: id.membro!,
				endpoint: 'https://push.test/ok',
				p256dh: 'B'.repeat(40),
				auth: 'A'.repeat(20)
			},
			{
				personId: id.membro!,
				endpoint: 'https://push.test/expired',
				p256dh: 'C'.repeat(40),
				auth: 'D'.repeat(20)
			}
		]);

		const fakeSender = vi.fn(async (sub: { endpoint: string }) => {
			if (sub.endpoint.endsWith('/expired')) {
				const err = new Error('Gone') as Error & { statusCode: number };
				err.statusCode = 410;
				throw err;
			}
			return { statusCode: 201, body: '', headers: {} };
		});

		const resultado = await enviarWebPushParaPessoa(ctx.db, {
			teamId: ctx.teamId,
			personId: id.membro!,
			payload: { title: 'Teste', body: 'Corpo', href: '/eventos' },
			sender: fakeSender as never
		});

		expect(resultado).toEqual({ enviados: 1, removidas: 1, falhas: 0 });
		const restantes = await ctx.db
			.select()
			.from(pushSubscription)
			.where(eq(pushSubscription.personId, id.membro!));
		expect(restantes.map((r) => r.endpoint)).toEqual(['https://push.test/ok']);

		// Limpa assinatura fictícia antes dos próximos testes
		await ctx.db.delete(pushSubscription).where(eq(pushSubscription.personId, id.membro!));
	});

	it('alertas por aparelho: testar e desativar um não mexe nos outros', async () => {
		const aparelho = (personId: string, nome: string) => ({
			personId,
			endpoint: `https://push.test/${nome}`,
			p256dh: 'B'.repeat(40),
			auth: 'A'.repeat(20)
		});
		await ctx.db
			.insert(pushSubscription)
			.values([
				aparelho(id.membro!, 'celular'),
				aparelho(id.membro!, 'computador'),
				aparelho(id.membro2!, 'celular-do-pedro')
			]);
		const testar = async (corpo: unknown) => {
			enviarPush.mockClear();
			const res = await pushUserRoute.PUT(req('/api/notificacoes/push', tk.membro!, 'PUT', corpo));
			return {
				status: res.status,
				corpo: await res.json(),
				destinos: enviarPush.mock.calls.map(([aparelho]) => aparelho.endpoint).sort()
			};
		};
		const desativar = async (consulta = '') =>
			(
				await pushUserRoute.DELETE(req(`/api/notificacoes/push${consulta}`, tk.membro!, 'DELETE'))
			).json();
		const registrados = async () =>
			(await ctx.db.select().from(pushSubscription)).map((a) => a.endpoint).sort();
		const consultar = async () =>
			(await pushUserRoute.GET(req('/api/notificacoes/push', tk.membro!))).json();

		// Quem desligou os alertas em Preferências não recebe em aparelho nenhum: a tela precisa saber.
		expect(await consultar()).toMatchObject({
			totalAssinaturas: 2,
			desligadosNasPreferencias: false
		});
		await ctx.db
			.insert(notificationPreference)
			.values({ personId: id.membro!, pushEnabled: false })
			.onConflictDoUpdate({
				target: notificationPreference.personId,
				set: { pushEnabled: false }
			});
		expect(await consultar()).toMatchObject({ desligadosNasPreferencias: true });
		await ctx.db
			.delete(notificationPreference)
			.where(eq(notificationPreference.personId, id.membro!));

		// O teste sai só para o aparelho que pediu, e nunca para o de outra pessoa.
		expect(await testar({ endpoint: 'https://push.test/celular' })).toMatchObject({
			status: 200,
			corpo: { mensagem: 'Alerta de teste enviado para este aparelho.' },
			destinos: ['https://push.test/celular']
		});
		expect(await testar({ endpoint: 'https://push.test/celular-do-pedro' })).toMatchObject({
			status: 400,
			destinos: []
		});
		// O app de antes não diz qual aparelho é: continua valendo para todos os da pessoa.
		expect((await testar({})).destinos).toEqual([
			'https://push.test/celular',
			'https://push.test/computador'
		]);

		const daqui = encodeURIComponent('https://push.test/celular');
		expect(await desativar(`?endpoint=${daqui}`)).toMatchObject({
			removidas: 1,
			mensagem: 'Alertas desativados neste aparelho.'
		});
		expect(await registrados()).toEqual([
			'https://push.test/celular-do-pedro',
			'https://push.test/computador'
		]);
		expect(await desativar()).toMatchObject({
			removidas: 1,
			mensagem: 'Alertas desativados em todos os seus aparelhos.'
		});
		expect(await registrados()).toEqual(['https://push.test/celular-do-pedro']);

		await ctx.db.delete(pushSubscription);
	});

	it('notificações: preferências por canal, DELETE individual/limpar lidas e novos gatilhos', async () => {
		// 1. Preferências por canal
		const resPref = await preferenciasRoute.PUT(
			req('/api/comunicacao/preferencias', tk.membro!, 'PUT', {
				announcementsEnabled: true,
				eventRemindersEnabled: true,
				rsvpRemindersEnabled: true,
				responsibilityRemindersEnabled: true,
				quietStartHour: 23,
				quietEndHour: 6,
				pushEnabled: true,
				whatsappEnabled: false
			})
		);
		expect(resPref.status).toBe(200);
		const dPref = await resPref.json();
		expect(dPref.preferencias.whatsappEnabled).toBe(false);
		expect(dPref.preferencias.pushEnabled).toBe(true);

		// 2. Gatilho: publicar rascunho de aviso notifica membros
		const resRascunho = await anunciosRoute.POST(
			req('/api/comunicacao/anuncios', tk.lider!, 'POST', {
				title: 'Aviso em Rascunho',
				body: 'Detalhes importantes da semana.',
				audienceScope: 'all',
				publicarAgora: false
			})
		);
		const { anuncio } = await resRascunho.json();

		const resPubRascunho = await anuncioIdRoute.PATCH(
			req(
				`/api/comunicacao/anuncios/${anuncio.id}`,
				tk.lider!,
				'PATCH',
				{ status: 'published' },
				{ id: anuncio.id }
			)
		);
		expect(resPubRascunho.status).toBe(200);

		// 3. Gatilho: troca de escala notifica substituto e pessoa anterior
		const [et] = await ctx.db
			.insert(eventType)
			.values({ teamId: ctx.teamId, name: 'PG', slug: 'pg' })
			.returning({ id: eventType.id });
		const [ev] = await ctx.db
			.insert(eventTable)
			.values({
				teamId: ctx.teamId,
				eventTypeId: et!.id,
				title: 'PG de Sexta',
				startsAt: new Date(Date.now() + 86_400_000)
			})
			.returning({ id: eventTable.id });
		const [resp] = await ctx.db
			.insert(responsabilidade)
			.values({ teamId: ctx.teamId, nome: 'Louvor' })
			.returning({ id: responsabilidade.id });
		const [esc] = await ctx.db
			.insert(escala)
			.values({
				eventId: ev!.id,
				responsabilidadeId: resp!.id,
				personId: id.membro!,
				status: 'confirmada'
			})
			.returning({ id: escala.id });

		const resTroca = await escalaIdRoute.PATCH(
			req(
				`/api/escalas/${esc!.id}`,
				tk.lider!,
				'PATCH',
				{ acao: 'trocar', novoPersonId: id.membro2! },
				{ id: esc!.id }
			)
		);
		expect(resTroca.status).toBe(200);

		// 4. Gatilho: despesa pendente notifica aprovadores (excluindo solicitante e Master)
		const [cat] = await ctx.db
			.insert(financeCategory)
			.values({ teamId: ctx.teamId, name: 'Lanche', slug: 'lanche', kind: 'saida' })
			.returning({ id: financeCategory.id });
		expect(cat?.id).toBeTruthy();

		// Fora da janela de silêncio (22h–7h BRT): com a hora real, falhava à noite.
		fixarHoraEmBrasilia(12);
		let notifAprov: number;
		try {
			notifAprov = await notificarAprovadoresDespesa(ctx.db, {
				teamId: ctx.teamId,
				transactionId: '01950000-0000-7000-8000-000000000111',
				descricao: 'Compra de água',
				valorFormatado: 'R$ 50,00',
				groupId: id.grupo!,
				solicitantePersonId: id.membro!,
				primeiraEtapa: 'lider'
			});
		} finally {
			vi.useRealTimers();
		}
		expect(notifAprov).toBeGreaterThanOrEqual(1);

		// 5. DELETE individual e limpeza de lidas (cria 2 notificações explícitas para testar sem depender de horário BRT)
		const [n1, n2] = await ctx.db
			.insert(notification)
			.values([
				{
					teamId: ctx.teamId,
					personId: id.membro!,
					kind: 'sistema',
					title: 'Lida para limpar',
					body: 'Corpo 1',
					readAt: new Date()
				},
				{
					teamId: ctx.teamId,
					personId: id.membro!,
					kind: 'escala',
					title: 'Não lida para manter',
					body: 'Corpo 2',
					readAt: null
				}
			])
			.returning({ id: notification.id });

		const resLimpar = await notificacoesRoute.DELETE(
			req('/api/notificacoes?lidas=1', tk.membro!, 'DELETE')
		);
		expect(resLimpar.status).toBe(200);
		const dLimpar = await resLimpar.json();
		expect(dLimpar.removidas).toBeGreaterThanOrEqual(1);

		// Não lida continua existindo, depois removemos por id
		const [aindaExiste] = await ctx.db
			.select()
			.from(notification)
			.where(eq(notification.id, n2!.id));
		expect(aindaExiste?.id).toBe(n2!.id);
		expect(n1?.id).toBeTruthy();

		const resDelUma = await notificacoesRoute.DELETE(
			req(`/api/notificacoes?id=${n2!.id}`, tk.membro!, 'DELETE')
		);
		expect(resDelUma.status).toBe(200);
		expect((await resDelUma.json()).removidas).toBe(1);
	});
});
