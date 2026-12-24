/**
 * Onda 4 — recorrência de agenda, tarefas de ata, aprovação de despesas em
 * etapas, perguntas abertas à IA (motor determinístico) e chamada rápida.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, asc, eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	auditLog,
	event as eventTable,
	eventRegistration,
	eventSeries,
	eventType,
	featureFlag,
	financeApproval,
	financeCategory,
	financeTransaction,
	group as groupTable,
	groupMember,
	notification,
	person as personTable,
	personProfile,
	personRole as personRoleTable,
	tarefa,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { tokenPara } from './helpers/token';
import { fixarHoraEmBrasilia } from './helpers/relogio';
import { resetEnvCache } from '../../src/lib/server/env';
import { estenderSerie, estenderSeriesAtivas } from '../../src/lib/server/eventos/recorrencia';
import { gerarLembretesAutomaticos } from '../../src/lib/server/notificacoes/motor';

import * as eventosRoute from '../../src/routes/api/eventos/+server';
import * as eventoRoute from '../../src/routes/api/eventos/[id]/+server';
import * as presencaRoute from '../../src/routes/api/eventos/[id]/presenca/+server';
import * as tarefasRoute from '../../src/routes/api/tarefas/+server';
import * as tarefaRoute from '../../src/routes/api/tarefas/[id]/+server';
import * as movRoute from '../../src/routes/api/financeiro/movimentacoes/+server';
import * as aprovarRoute from '../../src/routes/api/financeiro/movimentacoes/[id]/aprovar/+server';
import * as aprovacoesRoute from '../../src/routes/api/financeiro/aprovacoes/+server';
import * as conversaRoute from '../../src/routes/api/ia/conversa/+server';

const hashDeTeste = hashPassword('senha12345');

let ctx: BancoDeTeste;
let pgA: string;
let pgB: string;
let tipoPg: string;
let catSaida: string;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};

function chamar(
	token: string | null,
	body?: unknown,
	params: Record<string, string> = {},
	method = body === undefined ? 'GET' : 'POST',
	query = ''
) {
	const url = `https://app.eagles.test/api/x${query}`;
	return {
		request: new Request(url, {
			method,
			headers: {
				'Content-Type': 'application/json',
				...(token ? { Authorization: `Bearer ${token}` } : {})
			},
			body: body === undefined ? undefined : JSON.stringify(body)
		}),
		params,
		url: new URL(url),
		locals: {},
		getClientAddress: () => '127.0.0.1'
	} as any;
}

async function criar(
	nome: string,
	papel: string,
	opts: { escopo?: 'global' | 'group' | 'self'; grupo?: string; estagio?: string } = {}
) {
	const escopo = opts.escopo ?? 'self';
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: personTable.id });
	await ctx.db.insert(userAccountTable).values({
		personId: p!.id,
		email: `${nome.toLowerCase().replace(/\s+/g, '.')}@eagles.test`,
		passwordHash: await hashDeTeste
	});
	await ctx.db.insert(personRoleTable).values({
		personId: p!.id,
		roleId: ctx.papeis[papel]!,
		scopeType: escopo,
		scopeId: escopo === 'group' ? opts.grupo! : null
	});
	// Todo mundo tem o papel base próprio (como na vida real).
	if (escopo !== 'self') {
		await ctx.db.insert(personRoleTable).values({
			personId: p!.id,
			roleId: ctx.papeis.membro!,
			scopeType: 'self',
			scopeId: null
		});
	}
	if (opts.grupo) {
		await ctx.db.insert(groupMember).values({ groupId: opts.grupo, personId: p!.id });
	}
	await ctx.db
		.insert(personProfile)
		.values({ personId: p!.id, status: opts.estagio ?? 'membro', groupId: opts.grupo ?? null });
	return p!.id;
}

async function ligar(key: string, enabled = true) {
	await ctx.db
		.insert(featureFlag)
		.values({ teamId: ctx.teamId, key, enabled })
		.onConflictDoUpdate({ target: [featureFlag.teamId, featureFlag.key], set: { enabled } });
}

const DIA = 86_400_000;

describe('Onda 4', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		delete process.env.IA_PROVEDOR;
		resetEnvCache();

		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const grupos = await ctx.db
			.insert(groupTable)
			.values([
				{ teamId: ctx.teamId, name: 'PG A', slug: 'pg-a' },
				{ teamId: ctx.teamId, name: 'PG B', slug: 'pg-b' }
			])
			.returning({ id: groupTable.id });
		pgA = grupos[0]!.id;
		pgB = grupos[1]!.id;

		const [tipo] = await ctx.db
			.insert(eventType)
			.values({ teamId: ctx.teamId, name: 'PG', slug: 'pg' })
			.returning({ id: eventType.id });
		tipoPg = tipo!.id;

		const [cat] = await ctx.db
			.insert(financeCategory)
			.values({ teamId: ctx.teamId, name: 'Lanche', slug: 'lanche', kind: 'saida' })
			.returning({ id: financeCategory.id });
		catSaida = cat!.id;

		id.lider = await criar('Lider Ana', 'lider', { escopo: 'global' });
		id.conselheiro = await criar('Conselheiro Pedro', 'conselheiro', {
			escopo: 'group',
			grupo: pgA
		});
		id.conselheiroB = await criar('Conselheira Bia', 'conselheiro', {
			escopo: 'group',
			grupo: pgB
		});
		id.membro = await criar('Membro Joao', 'membro', { grupo: pgA });
		id.membro2 = await criar('Membro Lucas', 'membro', { grupo: pgA });
		id.visitanteB = await criar('Visitante Davi', 'visitante', {
			grupo: pgB,
			estagio: 'visitante'
		});

		for (const k of ['lider', 'conselheiro', 'conselheiroB', 'membro', 'membro2']) {
			tk[k] = await tokenPara(ctx.db, id[k]!);
		}
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	// -------------------------------------------------------------------------
	describe('eventos recorrentes (§8)', () => {
		let serieId: string;
		let ocorrencias: Array<typeof eventTable.$inferSelect>;

		it('cria uma série semanal com data final e materializa as ocorrências', async () => {
			const inicio = new Date(Date.now() - 14 * DIA); // começou há duas semanas
			inicio.setUTCHours(22, 30, 0, 0);
			const ate = new Date(inicio.getTime() + 7 * 7 * DIA).toISOString().slice(0, 10);

			const res = await eventosRoute.POST(
				chamar(tk.conselheiro!, {
					eventTypeId: tipoPg,
					title: 'PG A semanal',
					startsAt: inicio.toISOString(),
					endsAt: new Date(inicio.getTime() + 2 * 3_600_000).toISOString(),
					groupId: pgA,
					recorrencia: { frequencia: 'semanal', ate }
				})
			);
			expect(res.status).toBe(201);
			const d = await res.json();
			expect(d.serie.ocorrencias).toBe(8);
			serieId = d.serie.id;

			ocorrencias = await ctx.db
				.select()
				.from(eventTable)
				.where(eq(eventTable.seriesId, serieId))
				.orderBy(asc(eventTable.seriesIndex));
			expect(ocorrencias.map((o) => o.seriesIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
			// Mesmo horário e duração, uma semana de distância.
			for (let i = 1; i < ocorrencias.length; i++) {
				expect(+ocorrencias[i]!.startsAt - +ocorrencias[i - 1]!.startsAt).toBe(7 * DIA);
				expect(+ocorrencias[i]!.endsAt! - +ocorrencias[i]!.startsAt).toBe(2 * 3_600_000);
			}
			// Rodar a extensão de novo não duplica (série com fim já completa).
			expect(await estenderSerie(ctx.db, serieId)).toBe(0);
		});

		it('recusa série mais longa que 2 anos ou que termina antes de começar', async () => {
			const inicio = new Date(Date.now() + DIA);
			const corpo = (ate: string) => ({
				eventTypeId: tipoPg,
				title: 'X',
				startsAt: inicio.toISOString(),
				groupId: pgA,
				recorrencia: { frequencia: 'semanal', ate }
			});
			expect((await eventosRoute.POST(chamar(tk.conselheiro!, corpo('2000-01-01')))).status).toBe(
				400
			);
			expect((await eventosRoute.POST(chamar(tk.conselheiro!, corpo('2099-01-01')))).status).toBe(
				400
			);
		});

		it('"esta e as próximas" muda horário e título só daqui em diante; o passado e seus RSVPs ficam', async () => {
			const passada = ocorrencias[0]!;
			await ctx.db
				.insert(eventRegistration)
				.values({ eventId: passada.id, personId: id.membro!, option: 'confirmado' });

			const alvo = ocorrencias[3]!;
			const novoInicio = new Date(alvo.startsAt.getTime() + 30 * 60_000); // meia hora depois
			const res = await eventoRoute.PATCH(
				chamar(
					tk.conselheiro!,
					{ title: 'PG A (novo horário)', startsAt: novoInicio.toISOString(), escopo: 'futuras' },
					{ id: alvo.id },
					'PATCH'
				)
			);
			expect(res.status).toBe(200);
			const d = await res.json();
			expect(d.ocorrenciasAlteradas).toBe(5);

			const depois = await ctx.db
				.select()
				.from(eventTable)
				.where(eq(eventTable.seriesId, serieId))
				.orderBy(asc(eventTable.seriesIndex));
			expect(depois.slice(0, 3).every((o) => o.title === 'PG A semanal')).toBe(true);
			expect(depois.slice(3).every((o) => o.title === 'PG A (novo horário)')).toBe(true);
			for (let i = 3; i < depois.length; i++) {
				expect(+depois[i]!.startsAt - +ocorrencias[i]!.startsAt).toBe(30 * 60_000);
			}
			const rsvp = await ctx.db
				.select()
				.from(eventRegistration)
				.where(eq(eventRegistration.eventId, passada.id));
			expect(rsvp).toHaveLength(1);
		});

		it('"só esta" muda uma ocorrência', async () => {
			const alvo = ocorrencias[1]!;
			const res = await eventoRoute.PATCH(
				chamar(tk.conselheiro!, { location: 'Casa do João' }, { id: alvo.id }, 'PATCH')
			);
			expect((await res.json()).ocorrenciasAlteradas).toBe(1);
			const [outra] = await ctx.db
				.select()
				.from(eventTable)
				.where(eq(eventTable.id, ocorrencias[2]!.id));
			expect(outra!.location).toBeNull();
		});

		it('o detalhe mostra a série e quantas ocorrências vêm depois', async () => {
			const d = await (
				await eventoRoute.GET(chamar(tk.membro!, undefined, { id: ocorrencias[5]!.id }))
			).json();
			expect(d.evento.serie).toMatchObject({
				frequencia: 'semanal',
				proximas: 2,
				encerrada: false
			});
		});

		it('cancelar "desta em diante" cancela as próximas e encerra a série', async () => {
			const alvo = ocorrencias[6]!;
			const res = await eventoRoute.PATCH(
				chamar(
					tk.conselheiro!,
					{ status: 'cancelled', motivoCancelamento: 'Fim do semestre', escopo: 'futuras' },
					{ id: alvo.id },
					'PATCH'
				)
			);
			expect(res.status).toBe(200);
			const todas = await ctx.db
				.select()
				.from(eventTable)
				.where(eq(eventTable.seriesId, serieId))
				.orderBy(asc(eventTable.seriesIndex));
			expect(todas.slice(6).every((o) => o.status === 'cancelled')).toBe(true);
			expect(todas.slice(0, 6).some((o) => o.status === 'cancelled')).toBe(false);
			const [serie] = await ctx.db.select().from(eventSeries).where(eq(eventSeries.id, serieId));
			expect(serie!.endedAt).not.toBeNull();
		});

		it('conselheiro de outro PG não mexe na série', async () => {
			const res = await eventoRoute.PATCH(
				chamar(
					tk.conselheiroB!,
					{ title: 'invasão', escopo: 'futuras' },
					{ id: ocorrencias[4]!.id },
					'PATCH'
				)
			);
			expect(res.status).toBe(403);
		});

		it('série sem fim fica numa janela de 90 dias e a extensão não duplica', async () => {
			// Dia 31 de um mês, às 19h de Brasília.
			const base = new Date('2026-12-31T22:00:00.000Z');
			const res = await eventosRoute.POST(
				chamar(tk.lider!, {
					eventTypeId: tipoPg,
					title: 'Culto mensal',
					startsAt: base.toISOString(),
					recorrencia: { frequencia: 'mensal' }
				})
			);
			expect(res.status).toBe(201);
			const { serie } = await res.json();
			const lista = await ctx.db
				.select({ inicio: eventTable.startsAt })
				.from(eventTable)
				.where(eq(eventTable.seriesId, serie.id))
				.orderBy(asc(eventTable.seriesIndex));
			const datas = lista.map((l) => l.inicio.toISOString().slice(0, 10));
			expect(datas[0]).toBe('2026-12-31');
			expect(datas[1]).toBe('2027-01-31');
			// (o "último dia do mês curto" é conferido no teste de unidade, sem depender de hoje)
			// Janela: nada além de 90 dias à frente.
			expect(lista.every((l) => +l.inicio <= Date.now() + 91 * DIA)).toBe(true);
			// A extensão periódica não duplica nada.
			const r = await estenderSeriesAtivas(ctx.db);
			expect(r.ocorrencias).toBe(0);
			// A data é fixa: perto dela, este culto seria "o próximo encontro" dos testes seguintes.
			await ctx.db.delete(eventTable).where(eq(eventTable.seriesId, serie.id));
		});
	});

	// -------------------------------------------------------------------------
	describe('tarefas de ata (§20)', () => {
		let tarefaMembro: string;

		it('conselheiro cria tarefas da ata no próprio PG; fora dele, não', async () => {
			const res = await tarefasRoute.POST(
				chamar(tk.conselheiro!, {
					origem: 'ata',
					tarefas: [
						{
							titulo: 'Comprar lanche do PG',
							responsavelId: id.membro,
							prazo: '2099-01-10',
							grupoId: pgA
						},
						{ titulo: 'Avisar sobre o retiro', grupoId: pgA }
					]
				})
			);
			expect(res.status).toBe(201);
			const d = await res.json();
			expect(d.tarefas).toHaveLength(2);
			tarefaMembro = d.tarefas[0].id;

			expect(
				(
					await tarefasRoute.POST(
						chamar(tk.conselheiro!, { titulo: 'Tarefa do PG B', grupoId: pgB })
					)
				).status
			).toBe(403);
			expect(
				(await tarefasRoute.POST(chamar(tk.conselheiro!, { titulo: 'Sem grupo' }))).status
			).toBe(403);
			expect(
				(await tarefasRoute.POST(chamar(tk.membro!, { titulo: 'Membro cria', grupoId: pgA })))
					.status
			).toBe(403);

			const [t] = await ctx.db.select().from(tarefa).where(eq(tarefa.id, tarefaMembro));
			expect(t!.origem).toBe('ata');
		});

		it('o responsável vê e conclui a própria tarefa, mas não edita o resto', async () => {
			const lista = await (await tarefasRoute.GET(chamar(tk.membro!))).json();
			expect(lista.tarefas.map((t: any) => t.id)).toEqual([tarefaMembro]);
			expect(lista.podeCriar).toBe(false);

			expect(
				(
					await tarefaRoute.PATCH(
						chamar(tk.membro!, { titulo: 'mudei' }, { id: tarefaMembro }, 'PATCH')
					)
				).status
			).toBe(403);
			const ok = await tarefaRoute.PATCH(
				chamar(tk.membro!, { status: 'concluida' }, { id: tarefaMembro }, 'PATCH')
			);
			expect(ok.status).toBe(200);
			const [t] = await ctx.db.select().from(tarefa).where(eq(tarefa.id, tarefaMembro));
			expect(t!.concluidaPorPersonId).toBe(id.membro);
		});

		it('quem não é responsável nem gerencia não enxerga a tarefa', async () => {
			expect(
				(
					await tarefaRoute.PATCH(
						chamar(tk.membro2!, { status: 'concluida' }, { id: tarefaMembro }, 'PATCH')
					)
				).status
			).toBe(404);
			expect(
				(
					await (
						await tarefasRoute.GET(chamar(tk.conselheiroB!, undefined, {}, 'GET', '?status=todas'))
					).json()
				).tarefas
			).toEqual([]);
		});

		it('lembra o responsável quando o prazo chega', async () => {
			await ligar('notificacoes_ativas');
			const amanha = new Date(Date.now() + DIA).toLocaleDateString('en-CA', {
				timeZone: 'America/Sao_Paulo'
			});
			await tarefasRoute.POST(
				chamar(tk.lider!, {
					titulo: 'Fechar o relatório',
					responsavelId: id.membro2,
					prazo: amanha
				})
			);
			const r = await gerarLembretesAutomaticos(ctx.db, new Date(), { ignorarSilencio: true });
			expect(r.tarefas).toBe(1);
			const avisos = await ctx.db
				.select()
				.from(notification)
				.where(eq(notification.personId, id.membro2!));
			expect(avisos.some((a) => a.title === 'Tarefa vence amanhã')).toBe(true);
			// Uma vez só por prazo.
			const r2 = await gerarLembretesAutomaticos(ctx.db, new Date(), { ignorarSilencio: true });
			expect(r2.tarefas).toBe(0);
		});
	});

	// -------------------------------------------------------------------------
	describe('aprovação de despesas em etapas (§16)', () => {
		const pedir = (token: string, valor: number, extra: Record<string, unknown> = {}) =>
			movRoute.POST(
				chamar(token, {
					kind: 'saida',
					categoryId: catSaida,
					amountCents: valor,
					description: `Despesa de ${valor}`,
					...extra
				})
			);
		const decidir = (
			token: string,
			txId: string,
			decisao: 'aprovar' | 'rejeitar',
			motivo?: string
		) => aprovarRoute.POST(chamar(token, { decisao, motivo }, { id: txId }));

		it('pedido de membro depende do fluxo ligado e é sempre despesa', async () => {
			expect((await pedir(tk.membro!, 5000)).status).toBe(409);
			await ligar('aprovacao_despesas');
			expect(
				(
					await movRoute.POST(
						chamar(tk.membro!, {
							kind: 'entrada',
							categoryId: catSaida,
							amountCents: 100,
							description: 'x'
						})
					)
				).status
			).toBe(400);
		});

		it('só a liderança configura as etapas', async () => {
			const config = {
				conselheiro: { ativa: true, acimaDeCentavos: 0 },
				lider: { acimaDeCentavos: 10_000 }
			};
			expect((await aprovacoesRoute.PUT(chamar(tk.conselheiro!, config, {}, 'PUT'))).status).toBe(
				403
			);
			expect((await aprovacoesRoute.PUT(chamar(tk.lider!, config, {}, 'PUT'))).status).toBe(200);
		});

		it('abaixo do limite da liderança: membro → conselheiro → confirmada', async () => {
			const res = await pedir(tk.membro!, 5_000, { groupId: pgA });
			expect(res.status).toBe(201);
			const tx = (await res.json()).movimentacao;
			expect(tx.status).toBe('pendente_aprovacao');
			expect(tx.approvalLevels).toEqual(['conselheiro']);
			expect(tx.personId).toBe(id.membro);

			// O conselheiro de outro PG não vê nem decide.
			const filaB = await (await aprovacoesRoute.GET(chamar(tk.conselheiroB!))).json();
			expect(filaB.fila.map((f: any) => f.id)).not.toContain(tx.id);
			expect((await decidir(tk.conselheiroB!, tx.id, 'aprovar')).status).toBe(403);

			const fila = await (await aprovacoesRoute.GET(chamar(tk.conselheiro!))).json();
			expect(fila.fila.find((f: any) => f.id === tx.id)).toMatchObject({
				etapaAtual: 'conselheiro',
				pedidoDeReembolso: true
			});

			const ok = await decidir(tk.conselheiro!, tx.id, 'aprovar');
			expect(ok.status).toBe(200);
			const [salva] = await ctx.db
				.select()
				.from(financeTransaction)
				.where(eq(financeTransaction.id, tx.id));
			expect(salva!.status).toBe('confirmada');
		});

		it('acima do limite: o conselheiro revisa, a liderança aprova', async () => {
			// O aviso de "Despesa aprovada" respeita a janela de silêncio (22h–7h BRT):
			// com a hora real, este teste falhava à noite.
			fixarHoraEmBrasilia(12);
			try {
				const tx = (await (await pedir(tk.membro!, 20_000, { groupId: pgA })).json()).movimentacao;
				expect(tx.approvalLevels).toEqual(['conselheiro', 'lider']);

				const r1 = await decidir(tk.conselheiro!, tx.id, 'aprovar');
				expect((await r1.json()).proximaEtapa).toBe('lider');
				let [salva] = await ctx.db
					.select()
					.from(financeTransaction)
					.where(eq(financeTransaction.id, tx.id));
				expect(salva!.status).toBe('pendente_aprovacao');

				// O conselheiro não decide a etapa da liderança.
				expect((await decidir(tk.conselheiro!, tx.id, 'aprovar')).status).toBe(403);

				expect((await decidir(tk.lider!, tx.id, 'aprovar')).status).toBe(200);
				[salva] = await ctx.db
					.select()
					.from(financeTransaction)
					.where(eq(financeTransaction.id, tx.id));
				expect(salva!.status).toBe('confirmada');

				const etapas = await ctx.db
					.select()
					.from(financeApproval)
					.where(eq(financeApproval.transactionId, tx.id));
				expect(etapas.map((e) => e.level).sort()).toEqual(['conselheiro', 'lider']);

				// Quem pediu é avisado, desta despesa (outro teste do arquivo também gera
				// "Despesa aprovada" para a mesma pessoa).
				const avisos = await ctx.db
					.select()
					.from(notification)
					.where(
						and(
							eq(notification.personId, id.membro!),
							eq(notification.dedupeKey, `financeiro:decisao:${tx.id}`)
						)
					);
				expect(avisos.map((a) => a.title)).toEqual(['Despesa aprovada']);
			} finally {
				vi.useRealTimers();
			}
		});

		it('a liderança pode concluir tudo de uma vez; rejeição encerra', async () => {
			const tx = (await (await pedir(tk.membro!, 20_000, { groupId: pgA })).json()).movimentacao;
			const r = await decidir(tk.lider!, tx.id, 'aprovar');
			expect((await r.json()).etapasDecididas).toEqual(['conselheiro', 'lider']);

			const tx2 = (await (await pedir(tk.membro!, 3_000, { groupId: pgA })).json()).movimentacao;
			expect((await decidir(tk.conselheiro!, tx2.id, 'rejeitar')).status).toBe(400); // sem motivo
			expect((await decidir(tk.conselheiro!, tx2.id, 'rejeitar', 'Sem comprovante')).status).toBe(
				200
			);
			const [salva] = await ctx.db
				.select()
				.from(financeTransaction)
				.where(eq(financeTransaction.id, tx2.id));
			expect(salva!.status).toBe('rejeitada');
		});

		it('ninguém decide a própria despesa; o conselheiro que lança pula a própria etapa', async () => {
			const res = await pedir(tk.conselheiro!, 20_000, { groupId: pgA });
			const tx = (await res.json()).movimentacao;
			expect(tx.approvalLevels).toEqual(['lider']);
			const nega = await decidir(tk.conselheiro!, tx.id, 'aprovar');
			expect(nega.status).toBe(403);

			// Abaixo do limite da liderança, o lançamento do conselheiro entra direto.
			const direto = (await (await pedir(tk.conselheiro!, 2_000, { groupId: pgA })).json())
				.movimentacao;
			expect(direto.status).toBe('confirmada');
		});

		it('membro só pede no próprio nome e no próprio PG', async () => {
			expect((await pedir(tk.membro!, 1_000, { groupId: pgB })).status).toBe(403);
			expect((await pedir(tk.membro!, 1_000, { personId: id.membro2 })).status).toBe(403);
		});

		it('as decisões de etapa são append-only no banco', async () => {
			const [linha] = await ctx.db.select().from(financeApproval).limit(1);
			await expect(
				ctx.db.update(financeApproval).set({ reason: 'x' }).where(eq(financeApproval.id, linha!.id))
			).rejects.toThrow();
			const logs = await ctx.db
				.select()
				.from(auditLog)
				.where(eq(auditLog.action, 'finance.etapa_decidida'));
			expect(logs.length).toBeGreaterThan(0);
		});
	});

	// -------------------------------------------------------------------------
	describe('perguntas abertas ao assistente (determinístico)', () => {
		const perguntar = (token: string, pergunta: string) =>
			conversaRoute.POST(
				chamar(token, {
					conversa: '0b5c4c1e-7a51-4f43-9a40-3f7d3c2f9a10',
					mensagens: [{ papel: 'pessoa', texto: pergunta }]
				})
			);

		it('desligado por padrão (RN-29)', async () => {
			expect((await perguntar(tk.membro!, 'Quais são minhas tarefas?')).status).toBe(403);
			await ligar('ia_assistente');
		});

		it('responde no escopo: membro vê as próprias tarefas, não o financeiro', async () => {
			const d = await (await perguntar(tk.membro2!, 'Quais são minhas tarefas pendentes?')).json();
			expect(d.provedor).toBe('deterministico');
			expect(d.resposta).toContain('Fechar o relatório');
			expect(d.resposta).toContain('Você tem 1 tarefa aberta');
			expect(d.resposta).not.toContain('[P');
			const todas = await (await perguntar(tk.lider!, 'Quais tarefas estão abertas?')).json();
			expect(todas.resposta).toContain('Membro Lucas');
			expect(todas.resposta).not.toContain('[P');

			const f = await (await perguntar(tk.membro!, 'Qual o saldo do caixa?')).json();
			expect(f.semPermissao).toEqual(['financeiro']);
			expect(f.resposta).toContain('não tem permissão');
			expect(f.resposta).not.toMatch(/R\$/);
		});

		it('liderança recebe o resumo financeiro; pergunta fora dos tópicos recebe ajuda', async () => {
			const f = await (await perguntar(tk.lider!, 'Quanto gastamos?')).json();
			expect(f.resposta).toMatch(/^Neste mês saíram R\$/);
			const ajuda = await (await perguntar(tk.lider!, 'Me dá uma ideia de dinâmica')).json();
			expect(ajuda.resposta).toContain('Quando é o próximo PG?');
		});

		it('agenda e escopo de pessoas por subgrupo', async () => {
			const a = await (await perguntar(tk.membro!, 'Quando é o próximo encontro?')).json();
			// O de hoje, às 19h30, ou o da semana que vem, que mudou de nome, se o de hoje já começou.
			expect(a.resposta).toMatch(/^PG A (semanal|\(novo horário\)): /);
			const p = await (await perguntar(tk.conselheiroB!, 'Quantos visitantes temos?')).json();
			expect(p.resposta).toBe('Visitante: 1 pessoa nos seus subgrupos.'); // Davi
			const n = await (await perguntar(tk.conselheiroB!, 'Quantas pessoas temos?')).json();
			expect(n.resposta).toMatch(/^São 2 pessoas nos seus subgrupos:/); // Bia e Davi no PG B
		});
	});

	// -------------------------------------------------------------------------
	describe('chamada rápida (§9)', () => {
		it('traz o subgrupo de cada um e o resto da equipe para busca', async () => {
			const [ev] = await ctx.db
				.insert(eventTable)
				.values({
					teamId: ctx.teamId,
					eventTypeId: tipoPg,
					title: 'Retiro',
					startsAt: new Date(),
					groupId: pgA
				})
				.returning({ id: eventTable.id });
			const d = await (
				await presencaRoute.GET(chamar(tk.conselheiro!, undefined, { id: ev!.id }))
			).json();
			const joao = d.paraChamada.find((p: any) => p.id === id.membro);
			expect(joao.grupo.nome).toBe('PG A');
			// Davi é do PG B: não está na lista do PG A, mas aparece na busca da equipe.
			expect(d.paraChamada.some((p: any) => p.id === id.visitanteB)).toBe(false);
			const davi = d.outrosDaEquipe.find((p: any) => p.id === id.visitanteB);
			expect(davi).toEqual({
				id: id.visitanteB,
				nome: 'Visitante Davi',
				grupo: { id: pgB, nome: 'PG B' }
			});
			expect(Object.keys(davi)).not.toContain('telefone');

			const marcar = await presencaRoute.POST(
				chamar(tk.conselheiro!, { personId: id.visitanteB, status: 'present' }, { id: ev!.id })
			);
			expect(marcar.status).toBe(200);
		});
	});
});
