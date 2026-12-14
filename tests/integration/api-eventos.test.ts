/**
 * Testes de integração reais dos handlers de M05 (Eventos) e M06 (Presença/Check-in)
 * contra PGlite (PostgreSQL real em WASM).
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	escala as escalaTable,
	event as eventTable,
	eventType,
	featureFlag,
	group as groupTable,
	groupMember,
	person as personTable,
	personRole as personRoleTable,
	responsabilidade as responsabilidadeTable,
	team as teamTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { tokenPara } from './helpers/token';
import { resetEnvCache } from '../../src/lib/server/env';

import * as eventosRoute from '../../src/routes/api/eventos/+server';
import * as eventoDetalheRoute from '../../src/routes/api/eventos/[id]/+server';
import * as inscricoesRoute from '../../src/routes/api/eventos/[id]/inscricoes/+server';
import * as presencaRoute from '../../src/routes/api/eventos/[id]/presenca/+server';
import * as relatorioRoute from '../../src/routes/api/eventos/[id]/relatorio-presenca/+server';
import * as checkinRoute from '../../src/routes/api/eventos/[id]/checkin/+server';
import * as checkinScanRoute from '../../src/routes/api/eventos/[id]/checkin-scan/+server';

let ctx: BancoDeTeste;
let liderId: string;
let membroId: string;
let outroTimeMembroId: string;
let tokenLider: string;
let tokenMembro: string;
let tokenOutroTime: string;
let grupoId: string;
let tipoEventoId: string;

function req(method: string, path: string, token: string, body?: unknown): Request {
	return new Request(`https://app.eagles.test${path}`, {
		method,
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${token}`
		},
		body: body !== undefined ? JSON.stringify(body) : undefined
	});
}

async function criarPessoa(
	teamId: string,
	nome: string,
	email: string,
	roleId: string,
	scopeType: 'global' | 'group' | 'self',
	scopeId: string | null = null
) {
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId, fullName: nome })
		.returning({ id: personTable.id });
	if (!p) throw new Error('falha ao criar pessoa');

	await ctx.db.insert(userAccountTable).values({
		personId: p.id,
		email,
		passwordHash: await hashPassword('senha12345')
	});

	await ctx.db.insert(personRoleTable).values({
		personId: p.id,
		roleId,
		scopeType,
		scopeId
	});

	return p.id;
}

describe('M05 e M06 — Handlers reais de Eventos, RSVP, Presença e Check-in', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();

		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const [g] = await ctx.db
			.insert(groupTable)
			.values({
				teamId: ctx.teamId,
				name: 'PG Alpha',
				slug: 'pg-alpha',
				description: 'Grupo de teste'
			})
			.returning({ id: groupTable.id });
		grupoId = g!.id;

		liderId = await criarPessoa(
			ctx.teamId,
			'Líder Ana',
			'ana@eagles.test',
			ctx.papeis.lider!,
			'global'
		);
		membroId = await criarPessoa(
			ctx.teamId,
			'Membro João',
			'joao@eagles.test',
			ctx.papeis.membro!,
			'self'
		);

		await ctx.db.insert(groupMember).values({
			groupId: grupoId,
			personId: membroId,
			roleKey: 'membro'
		});

		// Outra equipe para validar isolamento multi-equipe (anti-IDOR)
		const [outraEquipe] = await ctx.db
			.insert(teamTable)
			.values({ slug: 'bears', name: 'Bears' })
			.returning({ id: teamTable.id });
		outroTimeMembroId = await criarPessoa(
			outraEquipe!.id,
			'Visitante Bears',
			'bears@test.local',
			ctx.papeis.lider!,
			'global'
		);

		tokenLider = await tokenPara(ctx.db, liderId);
		tokenMembro = await tokenPara(ctx.db, membroId);
		tokenOutroTime = await tokenPara(ctx.db, outroTimeMembroId);

		const [te] = await ctx.db
			.insert(eventType)
			.values({
				teamId: ctx.teamId,
				name: 'Encontro',
				slug: 'encontro',
				color: '#A91825'
			})
			.returning({ id: eventType.id });
		tipoEventoId = te!.id;
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	let eventoId: string;

	beforeEach(async () => {
		const res = await eventosRoute.POST({
			request: req('POST', '/api/eventos', tokenLider, {
				eventTypeId: tipoEventoId,
				title: 'PG Quinta-feira',
				startsAt: new Date(Date.now() + 86_400_000).toISOString(),
				endsAt: new Date(Date.now() + 93_600_000).toISOString(),
				location: 'Casa da Ana',
				groupId: grupoId,
				rsvpEnabled: true
			}),
			locals: {}
		} as any);
		expect(res.status).toBe(201);
		const body = await res.json();
		eventoId = body.evento.id;
	});

	it('bloqueia criação de evento por membro comum (403) e retorna rsvpOptions no detalhe', async () => {
		const resNegado = await eventosRoute.POST({
			request: req('POST', '/api/eventos', tokenMembro, {
				eventTypeId: tipoEventoId,
				title: 'Tentativa membro',
				startsAt: new Date(Date.now() + 86_400_000).toISOString()
			}),
			locals: {}
		} as any);
		expect(resNegado.status).toBe(403);

		const resDetalhe = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}`, tokenMembro),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resDetalhe.status).toBe(200);
		const detalhe = await resDetalhe.json();
		expect(Array.isArray(detalhe.evento.rsvpOptions)).toBe(true);
		expect(detalhe.evento.rsvpOptions.length).toBeGreaterThan(0);

		// Isolamento entre equipes (IDOR)
		const resOutroTime = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}`, tokenOutroTime),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resOutroTime.status).toBe(404);
	});

	it('valida opção de RSVP, impede membro de marcar presença e respeita RN-15 no relatório', async () => {
		// Opção inválida é recusada
		const resInvalido = await inscricoesRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/inscricoes`, tokenMembro, {
				option: 'opcao_inexistente'
			}),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resInvalido.status).toBe(400);

		// Membro responde "nao_vou" (não deve contar como falta!) e líder responde "confirmado"
		const resNaoVou = await inscricoesRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/inscricoes`, tokenMembro, {
				option: 'nao_vou'
			}),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resNaoVou.status).toBe(200);

		const resConfirma = await inscricoesRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/inscricoes`, tokenLider, {
				option: 'confirmado'
			}),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resConfirma.status).toBe(200);

		// Membro não pode marcar presença (403)
		const resPresencaMembro = await presencaRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/presenca`, tokenMembro, {
				personId: membroId,
				status: 'present'
			}),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resPresencaMembro.status).toBe(403);

		// Líder registra presença do próprio líder
		const resPresencaLider = await presencaRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/presenca`, tokenLider, {
				personId: liderId,
				status: 'present'
			}),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resPresencaLider.status).toBe(200);

		// GET /presenca com notExists real não dá erro 500 e devolve resumo real para líder
		const resListaLider = await presencaRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}/presenca`, tokenLider),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resListaLider.status).toBe(200);
		const listaLider = await resListaLider.json();
		expect(listaLider.resumo.totalInscritos).toBe(1); // apenas quem confirmou positivo (RN-15)
		expect(listaLider.resumo.totalPresencas).toBe(1);
		expect(listaLider.resumo.totalAusentes).toBe(0);
		expect(listaLider.inscritosSemPresenca.map((p: any) => p.id)).toContain(membroId);

		// Membro comum consulta a presença e vê só a própria
		const resListaMembro = await presencaRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}/presenca`, tokenMembro),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resListaMembro.status).toBe(200);
		expect(await resListaMembro.json()).toMatchObject({ escopo: 'self', presencas: [] });

		// Membro não acessa relatório geral (anti-vigilância)
		const resRelatorioMembro = await relatorioRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}/relatorio-presenca`, tokenMembro),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resRelatorioMembro.status).toBe(403);

		// Líder obtém relatório com contadores reais (não zerados)
		const resRelatorioLider = await relatorioRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}/relatorio-presenca`, tokenLider),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resRelatorioLider.status).toBe(200);
		const relatorio = await resRelatorioLider.json();
		expect(relatorio.resumo.totalInscritos).toBe(1);
		expect(relatorio.resumo.totalPresencas).toBe(1);
		expect(relatorio.resumo.taxaPresenca).toBe(100);
	});

	it('depois que o encontro termina ninguém mais responde, e ele vai para o fim da agenda', async () => {
		const HORA = 3_600_000;
		const criar = async (title: string, inicio: number, fim: number | null) => {
			const [e] = await ctx.db
				.insert(eventTable)
				.values({
					teamId: ctx.teamId,
					eventTypeId: tipoEventoId,
					title,
					startsAt: new Date(Date.now() + inicio * HORA),
					endsAt: fim === null ? null : new Date(Date.now() + fim * HORA)
				})
				.returning({ id: eventTable.id });
			return e!.id;
		};
		const semanaPassada = await criar('Semana passada', -170, -168);
		const ontem = await criar('Ontem, sem término', -24, null);
		const agora = await criar('Acontecendo agora, sem término', -2, null);

		const responder = (id: string) =>
			inscricoesRoute.POST({
				request: req('POST', `/api/eventos/${id}/inscricoes`, tokenMembro, { option: 'nao_vou' }),
				params: { id },
				locals: {}
			} as any);
		expect((await responder(agora)).status).toBe(200);
		for (const passado of [semanaPassada, ontem]) {
			const res = await responder(passado);
			expect(res.status).toBe(400);
			expect((await res.json()).erro).toMatch(/já aconteceu/);
		}

		const { eventos } = await (
			await eventosRoute.GET({
				request: req('GET', '/api/eventos', tokenMembro),
				url: new URL('https://app.eagles.test/api/eventos'),
				locals: {}
			} as any)
		).json();
		const meus = [semanaPassada, ontem, agora, eventoId];
		expect(
			eventos.filter((e: any) => meus.includes(e.id)).map((e: any) => [e.id, e.encerrado])
		).toEqual([
			[agora, false],
			[eventoId, false],
			[ontem, true],
			[semanaPassada, true]
		]);
	});

	it('bloqueia check-in QR quando feature flag está desligada (RN-14/RN-29) e impede forjar personId quando ligada', async () => {
		// Por padrão (RN-29), checkin_qrcode nasce desligada → 403
		const resDesligado = await checkinRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/checkin`, tokenLider, {
				expiresInMinutes: 60
			}),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resDesligado.status).toBe(403);

		// Habilita explicitamente a flag checkin_qrcode
		await ctx.db.insert(featureFlag).values({
			teamId: ctx.teamId,
			key: 'checkin_qrcode',
			enabled: true,
			description: 'Check-in por QR Code'
		});

		const resGerar = await checkinRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/checkin`, tokenLider, {
				expiresInMinutes: 60
			}),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resGerar.status).toBe(201);
		const { qrCode } = await resGerar.json();

		// Membro não pode ler o QR Code pelo GET (403)
		const resGetMembro = await checkinRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}/checkin`, tokenMembro),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resGetMembro.status).toBe(403);

		// Membro escaneia QR Code tentando passar personId de outro — grava para o PRÓPRIO membro
		const resScan = await checkinScanRoute.POST({
			request: req('POST', `/api/eventos/${eventoId}/checkin-scan`, tokenMembro, {
				qrCode,
				personId: liderId
			}),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(resScan.status).toBe(200);
		const scanBody = await resScan.json();
		expect(scanBody.personId).toBe(membroId);
	});

	it('público-alvo limita lista, detalhe e RSVP sem esconder da liderança (RF-05.5)', async () => {
		const [gBeta] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG Beta', slug: 'pg-beta' })
			.returning({ id: groupTable.id });
		const grupoBetaId = gBeta!.id;
		const membroBetaId = await criarPessoa(
			ctx.teamId,
			'Membro Bia',
			'bia@eagles.test',
			ctx.papeis.membro!,
			'self'
		);
		await ctx.db
			.insert(groupMember)
			.values({ groupId: grupoBetaId, personId: membroBetaId, roleKey: 'membro' });
		const tokenBeta = await tokenPara(ctx.db, membroBetaId);

		const inicio = new Date(Date.now() + 2 * 86_400_000).toISOString();

		// Evento criado sem público explícito herda o PG anfitrião (comportamento antigo).
		const resPadrao = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}`, tokenLider),
			params: { id: eventoId },
			locals: {}
		} as any);
		const padrao = await resPadrao.json();
		expect(padrao.evento.publico.escopo).toBe('groups');
		expect(padrao.evento.publico.grupos.map((g: any) => g.id)).toContain(grupoId);

		// Evento só para o PG Beta.
		const resBeta = await eventosRoute.POST({
			request: req('POST', '/api/eventos', tokenLider, {
				eventTypeId: tipoEventoId,
				title: 'Encontro do PG Beta',
				startsAt: inicio,
				groupId: grupoId,
				audience: { scope: 'groups', groupIds: [grupoBetaId] }
			}),
			locals: {}
		} as any);
		expect(resBeta.status).toBe(201);
		const eventoBetaId = (await resBeta.json()).evento.id;

		const listaAlpha = await (
			await eventosRoute.GET({
				request: req('GET', '/api/eventos', tokenMembro),
				url: new URL('https://app.eagles.test/api/eventos'),
				locals: {}
			} as any)
		).json();
		expect(listaAlpha.eventos.map((e: any) => e.id)).not.toContain(eventoBetaId);

		const detalheAlpha = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoBetaId}`, tokenMembro),
			params: { id: eventoBetaId },
			locals: {}
		} as any);
		expect(detalheAlpha.status).toBe(403);

		const rsvpAlpha = await inscricoesRoute.POST({
			request: req('POST', `/api/eventos/${eventoBetaId}/inscricoes`, tokenMembro, {
				option: 'confirmado'
			}),
			params: { id: eventoBetaId },
			locals: {}
		} as any);
		expect(rsvpAlpha.status).toBe(403);

		const listaBeta = await (
			await eventosRoute.GET({
				request: req('GET', '/api/eventos', tokenBeta),
				url: new URL('https://app.eagles.test/api/eventos'),
				locals: {}
			} as any)
		).json();
		expect(listaBeta.eventos.map((e: any) => e.id)).toContain(eventoBetaId);

		const detalheBeta = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoBetaId}`, tokenBeta),
			params: { id: eventoBetaId },
			locals: {}
		} as any);
		expect(detalheBeta.status).toBe(200);
		const corpoBeta = await detalheBeta.json();
		expect(corpoBeta.evento.publico.escopo).toBe('groups');
		expect(corpoBeta.evento.publico.grupos.map((g: any) => g.id)).toContain(grupoBetaId);

		const rsvpBeta = await inscricoesRoute.POST({
			request: req('POST', `/api/eventos/${eventoBetaId}/inscricoes`, tokenBeta, {
				option: 'confirmado'
			}),
			params: { id: eventoBetaId },
			locals: {}
		} as any);
		expect(rsvpBeta.status).toBe(200);

		// Evento por pessoas: só o convidado vê, e a liderança continua vendo.
		const resPessoas = await eventosRoute.POST({
			request: req('POST', '/api/eventos', tokenLider, {
				eventTypeId: tipoEventoId,
				title: 'Conversa individual',
				startsAt: inicio,
				audience: { scope: 'people', personIds: [membroId] }
			}),
			locals: {}
		} as any);
		expect(resPessoas.status).toBe(201);
		const eventoPessoasId = (await resPessoas.json()).evento.id;

		const listaBetaDepois = await (
			await eventosRoute.GET({
				request: req('GET', '/api/eventos', tokenBeta),
				url: new URL('https://app.eagles.test/api/eventos'),
				locals: {}
			} as any)
		).json();
		expect(listaBetaDepois.eventos.map((e: any) => e.id)).not.toContain(eventoPessoasId);

		const detalheConvidado = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoPessoasId}`, tokenMembro),
			params: { id: eventoPessoasId },
			locals: {}
		} as any);
		expect(detalheConvidado.status).toBe(200);
		const corpoConvidado = await detalheConvidado.json();
		expect(corpoConvidado.evento.publico.escopo).toBe('people');

		const detalheLider = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoPessoasId}`, tokenLider),
			params: { id: eventoPessoasId },
			locals: {}
		} as any);
		expect(detalheLider.status).toBe(200);

		// Trocar o público pela edição vale para quem entra e para quem sai.
		const resEdicao = await eventoDetalheRoute.PATCH({
			request: req('PATCH', `/api/eventos/${eventoPessoasId}`, tokenLider, {
				audience: { scope: 'people', personIds: [membroBetaId] }
			}),
			params: { id: eventoPessoasId },
			locals: {}
		} as any);
		expect(resEdicao.status).toBe(200);

		const detalheAlphaDepois = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoPessoasId}`, tokenMembro),
			params: { id: eventoPessoasId },
			locals: {}
		} as any);
		expect(detalheAlphaDepois.status).toBe(403);

		const detalheBetaDepois = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoPessoasId}`, tokenBeta),
			params: { id: eventoPessoasId },
			locals: {}
		} as any);
		expect(detalheBetaDepois.status).toBe(200);
	});

	it('quem está na escala abre o evento fora do público, mas não confirma presença', async () => {
		// O PG Gama recebe o encontro só para ele; o João (PG Alpha) cuida de uma categoria.
		const [gGama] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG Gama', slug: 'pg-gama' })
			.returning({ id: groupTable.id });
		const criado = await eventosRoute.POST({
			request: req('POST', '/api/eventos', tokenLider, {
				eventTypeId: tipoEventoId,
				title: 'PG do Gama',
				startsAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
				groupId: gGama!.id,
				audience: { scope: 'groups', groupIds: [gGama!.id] }
			}),
			locals: {}
		} as any);
		expect(criado.status).toBe(201);
		const eventoGamaId = (await criado.json()).evento.id;
		const [louvor] = await ctx.db
			.insert(responsabilidadeTable)
			.values({ teamId: ctx.teamId, nome: 'Louvor do Gama' })
			.returning({ id: responsabilidadeTable.id });
		const [item] = await ctx.db
			.insert(escalaTable)
			.values({ eventId: eventoGamaId, responsabilidadeId: louvor!.id, personId: membroId })
			.returning({ id: escalaTable.id });

		const detalhe = (token: string) =>
			eventoDetalheRoute.GET({
				request: req('GET', `/api/eventos/${eventoGamaId}`, token),
				params: { id: eventoGamaId },
				locals: {}
			} as any);
		const naLista = async (token: string) =>
			(
				await (
					await eventosRoute.GET({
						request: req('GET', '/api/eventos', token),
						url: new URL('https://app.eagles.test/api/eventos'),
						locals: {}
					} as any)
				).json()
			).eventos.some((e: any) => e.id === eventoGamaId);

		const doJoao = await detalhe(tokenMembro);
		expect(doJoao.status).toBe(200);
		expect((await doJoao.json()).permissoesEvento.podeResponderPresenca).toBe(false);
		expect(await naLista(tokenMembro)).toBe(true);

		const rsvp = await inscricoesRoute.POST({
			request: req('POST', `/api/eventos/${eventoGamaId}/inscricoes`, tokenMembro, {
				option: 'confirmado'
			}),
			params: { id: eventoGamaId },
			locals: {}
		} as any);
		expect(rsvp.status).toBe(403);
		expect((await rsvp.json()).erro).toBe('Este evento é só para o público escolhido.');

		// No encontro do próprio PG, o João é do público e continua respondendo.
		const doProprioPg = await eventoDetalheRoute.GET({
			request: req('GET', `/api/eventos/${eventoId}`, tokenMembro),
			params: { id: eventoId },
			locals: {}
		} as any);
		expect(doProprioPg.status).toBe(200);
		expect((await doProprioPg.json()).permissoesEvento.podeResponderPresenca).toBe(true);

		// Quem administra o evento continua podendo responder.
		expect((await (await detalhe(tokenLider)).json()).permissoesEvento.podeResponderPresenca).toBe(
			true
		);

		// Trocado com outra pessoa, o item não abre mais o evento.
		await ctx.db.update(escalaTable).set({ status: 'trocada' }).where(eq(escalaTable.id, item!.id));
		expect((await detalhe(tokenMembro)).status).toBe(403);
		expect(await naLista(tokenMembro)).toBe(false);
	});
});
