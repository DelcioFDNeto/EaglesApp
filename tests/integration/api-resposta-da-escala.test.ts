/**
 * "Posso" e "Não posso" na escala, contra PGlite: a resposta da pessoa, a ligação com a presença
 * e o que quem cuida da escala vê e recebe.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, asc, eq, like } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { responderDireto } from '../../src/lib/server/ia/direto';
import { nomesConhecidos } from '../../src/lib/server/ia/nomes-conhecidos';
import { Pseudonimos } from '../../src/lib/server/ia/pseudonimos';
import { gerarLembretesAutomaticos } from '../../src/lib/server/notificacoes/motor';
import { anonimizarPessoaDefinitivamente } from '../../src/lib/server/pessoas/remocao';
import { loadActor } from '../../src/lib/server/policy/actor';
import type { MinhaFuncao } from '../../src/lib/shared/escala';
import type { MudancaDoEncontro } from '../../src/lib/shared/recados-do-encontro';
import {
	escala,
	escalaHistorico,
	event,
	eventAudience,
	eventType,
	featureFlag,
	filaEnvio,
	group,
	groupMember,
	notification,
	person,
	personRole,
	responsabilidade
} from '../../src/lib/server/db/schema';

import * as respostaRoute from '../../src/routes/api/escalas/[id]/resposta/+server';
import * as escalaRoute from '../../src/routes/api/escalas/[id]/+server';
import * as escalasRoute from '../../src/routes/api/escalas/+server';
import * as confirmarRoute from '../../src/routes/api/escalas/confirmar/+server';
import * as gerarRoute from '../../src/routes/api/escalas/gerar/+server';
import * as minhasRoute from '../../src/routes/api/escalas/minhas/+server';
import * as substitutosRoute from '../../src/routes/api/escalas/[id]/substitutos/+server';
import * as detalheRoute from '../../src/routes/api/eventos/[id]/+server';
import * as inscricoesRoute from '../../src/routes/api/eventos/[id]/inscricoes/+server';
import * as inicioRoute from '../../src/routes/api/inicio/+server';
import * as renderizarRoute from '../../src/routes/api/comunicacao/renderizar/+server';

let ctx: BancoDeTeste;
type Pessoa = { id: string; token: string };
let lider: Pessoa;
let fulano: Pessoa;
let ciclano: Pessoa;
let visitante: Pessoa;
let tipoId: string;
let louvorId: string;

const HORA = 3_600_000;
const DIA = 24 * HORA;
const daqui = (ms: number) => new Date(Date.now() + ms);

async function criarEvento(dados: Partial<typeof event.$inferInsert> = {}): Promise<string> {
	const [criado] = await ctx.db
		.insert(event)
		.values({
			teamId: ctx.teamId,
			eventTypeId: tipoId,
			title: 'Culto de teste',
			startsAt: daqui(5 * DIA),
			...dados
		})
		.returning({ id: event.id });
	return criado!.id;
}

async function escalar(
	eventId: string,
	quem: Pessoa,
	dados: Partial<typeof escala.$inferInsert> = {}
): Promise<string> {
	const [item] = await ctx.db
		.insert(escala)
		.values({
			eventId,
			responsabilidadeId: louvorId,
			personId: quem.id,
			confirmadoPorPersonId: lider.id,
			...dados
		})
		.returning({ id: escala.id });
	return item!.id;
}

const guardado = async (escalaId: string) => {
	const [linha] = await ctx.db.select().from(escala).where(eq(escala.id, escalaId));
	return linha!;
};
const historico = async (escalaId: string) =>
	(
		await ctx.db
			.select({ acao: escalaHistorico.acao, texto: escalaHistorico.observacoes })
			.from(escalaHistorico)
			.where(eq(escalaHistorico.escalaId, escalaId))
			.orderBy(asc(escalaHistorico.createdAt), asc(escalaHistorico.id))
	).map((h) => `${h.acao}: ${h.texto}`);

const responder = (escalaId: string, quem: Pick<Pessoa, 'token'>, corpo: unknown) =>
	respostaRoute.POST({
		request: req('POST', `/api/escalas/${escalaId}/resposta`, quem.token, corpo),
		params: { id: escalaId },
		locals: {}
	} as never);
const presenca = async (eventId: string, quem: Pessoa, option: string) => {
	const res = await inscricoesRoute.POST({
		request: req('POST', `/api/eventos/${eventId}/inscricoes`, quem.token, { option }),
		params: { id: eventId },
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return res.json();
};

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);

	lider = await criarPessoaComPapel(ctx, 'Beltrana Lima', 'lider@eagles.test', 'lider');
	fulano = await criarPessoaComPapel(ctx, 'Fulano de Tal', 'fulano@eagles.test', 'membro', 'self');
	ciclano = await criarPessoaComPapel(
		ctx,
		'Ciclano Souza',
		'ciclano@eagles.test',
		'membro',
		'self'
	);
	visitante = await criarPessoaComPapel(
		ctx,
		'Visitante de Teste',
		'visitante@eagles.test',
		'visitante',
		'self'
	);
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, name: 'Culto', slug: 'culto' })
		.returning({ id: eventType.id });
	tipoId = tipo!.id;
	const [funcao] = await ctx.db
		.insert(responsabilidade)
		.values({ teamId: ctx.teamId, nome: 'Louvor' })
		.returning({ id: responsabilidade.id });
	louvorId = funcao!.id;
});

afterAll(async () => {
	setTestDatabase(null);
	await ctx.fechar();
});

beforeEach(async () => {
	await ctx.db.delete(event);
});

describe('responder pela função', () => {
	it('"Posso" fica guardado com a hora e no histórico', async () => {
		const id = await escalar(await criarEvento(), fulano);
		const res = await responder(id, fulano, { resposta: 'posso' });
		expect(res.status).toBe(200);
		expect((await res.json()).funcao).toEqual({
			escalaId: id,
			funcao: 'Louvor',
			status: 'confirmada',
			resposta: 'posso',
			motivo: null,
			situacao: 'pode',
			podeResponder: true
		});

		const linha = await guardado(id);
		expect(linha).toMatchObject({ resposta: 'posso', motivoResposta: null, status: 'confirmada' });
		expect(linha.respondidoEm).toBeInstanceOf(Date);
		expect(await historico(id)).toEqual(['respondida: Disse que pode']);
	});

	it('"Não posso" não tira a pessoa da escala, e o motivo pode vir depois', async () => {
		const id = await escalar(await criarEvento(), fulano);
		await responder(id, fulano, { resposta: 'nao_posso' });
		expect(await guardado(id)).toMatchObject({
			personId: fulano.id,
			status: 'confirmada',
			resposta: 'nao_posso',
			motivoResposta: null
		});

		const res = await responder(id, fulano, { resposta: 'nao_posso', motivo: '  Vou viajar  ' });
		expect((await res.json()).funcao).toMatchObject({
			resposta: 'nao_posso',
			motivo: 'Vou viajar',
			situacao: 'nao_pode'
		});
		expect((await guardado(id)).motivoResposta).toBe('Vou viajar');

		// A mesma resposta de novo, sem falar do motivo, mantém o que havia.
		await responder(id, fulano, { resposta: 'nao_posso' });
		expect((await guardado(id)).motivoResposta).toBe('Vou viajar');
		// O histórico guarda a resposta uma vez só, e nunca o motivo.
		expect(await historico(id)).toEqual(['respondida: Disse que não pode']);
	});

	it('mudar para "Posso" apaga o motivo', async () => {
		const id = await escalar(await criarEvento(), fulano);
		await responder(id, fulano, { resposta: 'nao_posso', motivo: 'Vou viajar' });
		await responder(id, fulano, { resposta: 'posso' });
		expect(await guardado(id)).toMatchObject({ resposta: 'posso', motivoResposta: null });
		expect(await historico(id)).toEqual([
			'respondida: Disse que não pode',
			'respondida: Disse que pode'
		]);
	});

	it.each([[''], [null]])('mandar o motivo %j apaga o que havia', async (motivo) => {
		const id = await escalar(await criarEvento(), fulano);
		await responder(id, fulano, { resposta: 'nao_posso', motivo: 'Vou viajar' });
		await responder(id, fulano, { resposta: 'nao_posso', motivo });
		expect((await guardado(id)).motivoResposta).toBeNull();
	});

	it('só a própria pessoa responde, nem a liderança responde por ela', async () => {
		const id = await escalar(await criarEvento(), fulano);
		for (const quem of [ciclano, lider]) {
			expect((await responder(id, quem, { resposta: 'posso' })).status).toBe(403);
		}
		expect((await guardado(id)).resposta).toBeNull();
	});

	it('visitante na escala também responde', async () => {
		const id = await escalar(await criarEvento(), visitante);
		expect((await responder(id, visitante, { resposta: 'posso' })).status).toBe(200);
		expect((await guardado(id)).resposta).toBe('posso');
	});

	it('proposta, função trocada ou cumprida não recebe resposta', async () => {
		const eventId = await criarEvento();
		for (const status of ['proposta', 'trocada', 'cumprida']) {
			const id = await escalar(eventId, fulano, { status });
			const res = await responder(id, fulano, { resposta: 'nao_posso' });
			expect(res.status, status).toBe(400);
			expect((await guardado(id)).resposta).toBeNull();
			await ctx.db.delete(escala).where(eq(escala.id, id));
		}
	});

	it('encontro cancelado ou que já terminou não recebe resposta', async () => {
		const casos = [
			{ status: 'cancelled', cancelledAt: new Date() },
			{ startsAt: daqui(-DIA), endsAt: daqui(-22 * HORA) }
		];
		for (const dados of casos) {
			const id = await escalar(await criarEvento(dados), fulano);
			expect((await responder(id, fulano, { resposta: 'posso' })).status).toBe(400);
			expect((await guardado(id)).resposta).toBeNull();
		}
	});

	it('recusa pedido malfeito, sem login ou de escala que não existe', async () => {
		const id = await escalar(await criarEvento(), fulano);
		for (const corpo of [
			{},
			{ resposta: 'talvez' },
			{ resposta: 'nao_posso', motivo: 'x'.repeat(201) }
		]) {
			expect((await responder(id, fulano, corpo)).status).toBe(400);
		}
		expect((await responder('nao-e-uuid', fulano, { resposta: 'posso' })).status).toBe(400);
		expect((await responder(id, { token: 'invalido' }, { resposta: 'posso' })).status).toBe(401);
		const outra = '00000000-0000-7000-8000-000000000000';
		expect((await responder(outra, fulano, { resposta: 'posso' })).status).toBe(404);
	});
});

describe('presença e função', () => {
	it('"Não vou" desfaz o "Posso" que a pessoa tinha dado, e fica no histórico', async () => {
		const eventId = await criarEvento();
		const id = await escalar(eventId, fulano);
		const deOutro = await escalar(eventId, ciclano);
		await responder(id, fulano, { resposta: 'posso' });
		await responder(deOutro, ciclano, { resposta: 'posso' });

		await presenca(eventId, fulano, 'talvez');
		expect((await guardado(id)).resposta).toBe('posso');

		await presenca(eventId, fulano, 'nao_vou');
		expect(await guardado(id)).toMatchObject({ resposta: null, respondidoEm: null });
		expect(await historico(id)).toEqual([
			'respondida: Disse que pode',
			'respondida: Disse que não vai ao encontro'
		]);
		expect((await guardado(deOutro)).resposta).toBe('posso');
	});

	it('"Não vou" não mexe no "Não posso" nem no motivo dele', async () => {
		const eventId = await criarEvento();
		const id = await escalar(eventId, fulano);
		await responder(id, fulano, { resposta: 'nao_posso', motivo: 'Vou viajar' });
		await presenca(eventId, fulano, 'nao_vou');
		expect(await guardado(id)).toMatchObject({
			resposta: 'nao_posso',
			motivoResposta: 'Vou viajar'
		});
	});

	it('quem não vai e faz mesmo assim continua valendo ao repetir a presença', async () => {
		const eventId = await criarEvento();
		const id = await escalar(eventId, fulano);
		await presenca(eventId, fulano, 'nao_vou');
		const res = await responder(id, fulano, { resposta: 'posso' });
		expect((await res.json()).funcao).toMatchObject({ situacao: 'pode' });

		await presenca(eventId, fulano, 'nao_vou');
		expect((await guardado(id)).resposta).toBe('posso');
	});
});

describe('quem se coloca na escala já respondeu', () => {
	it('ao se escalar', async () => {
		const eventId = await criarEvento();
		const criar = async (personId: string) => {
			const res = await escalasRoute.POST({
				request: req('POST', '/api/escalas', lider.token, {
					eventoId: eventId,
					responsabilidadeId: louvorId,
					personId
				}),
				locals: {}
			} as never);
			expect(res.status).toBe(201);
			return guardado((await res.json()).escala.id);
		};
		expect(await criar(lider.id)).toMatchObject({ resposta: 'posso' });
		expect(await criar(fulano.id)).toMatchObject({ resposta: null, respondidoEm: null });
	});

	it('ao assumir a função de outra pessoa', async () => {
		const id = await escalar(await criarEvento(), fulano);
		const res = await escalaRoute.PATCH({
			request: req('PATCH', `/api/escalas/${id}`, lider.token, {
				acao: 'trocar',
				novoPersonId: lider.id
			}),
			params: { id },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		expect(await guardado((await res.json()).novaEscala.id)).toMatchObject({ resposta: 'posso' });
	});

	it('ao confirmar a proposta em que está, junto ou uma a uma', async () => {
		const eventId = await criarEvento();
		const propostaId = '00000000-0000-7000-8000-0000000000aa';
		const minha = await escalar(eventId, lider, { status: 'proposta', propostaId });
		const dele = await escalar(eventId, fulano, { status: 'proposta', propostaId });
		const todas = await confirmarRoute.POST({
			request: req('POST', '/api/escalas/confirmar', lider.token, { propostaId }),
			locals: {}
		} as never);
		expect(todas.status).toBe(200);
		expect(await guardado(minha)).toMatchObject({ status: 'confirmada', resposta: 'posso' });
		expect(await guardado(dele)).toMatchObject({ status: 'confirmada', resposta: null });

		const uma = await escalar(await criarEvento(), lider, { status: 'proposta' });
		const res = await escalaRoute.PATCH({
			request: req('PATCH', `/api/escalas/${uma}`, lider.token, { acao: 'confirmar' }),
			params: { id: uma },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		expect(await guardado(uma)).toMatchObject({ status: 'confirmada', resposta: 'posso' });
	});
});

describe('o que cada um vê da resposta', () => {
	const naEscala = async (eventId: string, quem: Pessoa) => {
		const url = `https://app.eagles.test/api/escalas?eventoId=${eventId}`;
		const res = await escalasRoute.GET({
			request: req('GET', url.slice('https://app.eagles.test'.length), quem.token),
			url: new URL(url),
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		const { escalas } = await res.json();
		return Object.fromEntries(
			escalas.map((e: { pessoaNome: string; situacao?: string; motivoResposta?: string }) => [
				e.pessoaNome,
				[e.situacao, e.motivoResposta]
			])
		);
	};

	it('quem cuida da escala vê a situação e o motivo; os demais, só os próprios', async () => {
		const eventId = await criarEvento();
		const dele = await escalar(eventId, fulano);
		await escalar(eventId, ciclano);
		await escalar(eventId, visitante);
		await presenca(eventId, ciclano, 'nao_vou');
		await responder(dele, fulano, { resposta: 'nao_posso', motivo: 'Vou viajar' });

		expect(await naEscala(eventId, lider)).toEqual({
			'Fulano de Tal': ['nao_pode', 'Vou viajar'],
			'Ciclano Souza': ['nao_vai', null],
			'Visitante de Teste': ['sem_resposta', null]
		});
		expect(await naEscala(eventId, ciclano)).toEqual({
			'Fulano de Tal': [undefined, undefined],
			'Ciclano Souza': ['nao_vai', null],
			'Visitante de Teste': [undefined, undefined]
		});
	});

	it('no encontro que já foi, ninguém está "sem resposta"', async () => {
		const eventId = await criarEvento({ startsAt: daqui(-2 * DIA) });
		await escalar(eventId, fulano);
		await escalar(eventId, ciclano, { resposta: 'nao_posso' });
		expect(await naEscala(eventId, lider)).toEqual({
			'Fulano de Tal': [null, null],
			'Ciclano Souza': ['nao_pode', null]
		});
	});

	it('quem cuida de um subgrupo vê só as respostas dos encontros dele', async () => {
		const [azul, verde] = await ctx.db
			.insert(group)
			.values([
				{ teamId: ctx.teamId, name: 'Subgrupo Azul', slug: 'azul' },
				{ teamId: ctx.teamId, name: 'Subgrupo Verde', slug: 'verde' }
			])
			.returning({ id: group.id });
		const doAzul = await criarPessoaComPapel(
			ctx,
			'Conselheiro Azul',
			'azul@eagles.test',
			'conselheiro',
			{ grupo: azul!.id }
		);
		await ctx.db
			.insert(personRole)
			.values({ personId: doAzul.id, roleId: ctx.papeis.membro!, scopeType: 'self' });
		for (const [groupId, esperado] of [
			[azul!.id, ['nao_pode', 'Vou viajar']],
			[verde!.id, [undefined, undefined]]
		] as const) {
			const eventId = await criarEvento({ groupId });
			const id = await escalar(eventId, fulano);
			await responder(id, fulano, { resposta: 'nao_posso', motivo: 'Vou viajar' });
			expect((await naEscala(eventId, doAzul))['Fulano de Tal']).toEqual(esperado);
		}

		// No Início dele, só a função do encontro que ele cuida.
		expect((await pendencias(doAzul))?.escalasParaTrocar).toMatchObject({ total: 1 });
	});

	it('nas categorias do encontro vale a mesma regra', async () => {
		await ctx.db
			.update(responsabilidade)
			.set({ tipoEventoId: tipoId })
			.where(eq(responsabilidade.id, louvorId));
		const eventId = await criarEvento();
		const id = await escalar(eventId, fulano);
		await responder(id, fulano, { resposta: 'nao_posso', motivo: 'Vou viajar' });

		const itens = async (quem: Pessoa) => {
			const res = await detalheRoute.GET({
				request: req('GET', `/api/eventos/${eventId}`, quem.token),
				params: { id: eventId },
				locals: {}
			} as never);
			return (await res.json()).categorias[0].itens;
		};
		const basico = { escalaId: id, personId: fulano.id, nome: 'Fulano de Tal' };
		const completo = { ...basico, situacao: 'nao_pode', motivoResposta: 'Vou viajar' };
		expect(await itens(lider)).toEqual([completo]);
		expect(await itens(fulano)).toEqual([completo]);
		expect(await itens(ciclano)).toEqual([basico]);
		await ctx.db
			.update(responsabilidade)
			.set({ tipoEventoId: null })
			.where(eq(responsabilidade.id, louvorId));
	});
});

const inicio = async (quem: Pessoa) => {
	const res = await inicioRoute.GET({
		request: req('GET', '/api/inicio', quem.token),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return res.json();
};
const pendencias = async (quem: Pessoa) => (await inicio(quem)).dashboard.pendencias;

describe('onde a pessoa vê a própria função', () => {
	const base = (escalaId: string, dados: Partial<MinhaFuncao> = {}): MinhaFuncao => ({
		escalaId,
		funcao: 'Louvor',
		status: 'confirmada',
		resposta: null,
		motivo: null,
		situacao: 'sem_resposta',
		podeResponder: true,
		...dados
	});
	const naPagina = async (eventId: string, quem: Pessoa) => {
		const res = await detalheRoute.GET({
			request: req('GET', `/api/eventos/${eventId}`, quem.token),
			params: { id: eventId },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		return (await res.json()).minhasFuncoes;
	};

	it('a página do encontro traz só as funções da própria pessoa, visitante também', async () => {
		const eventId = await criarEvento();
		const dele = await escalar(eventId, fulano);
		const doVisitante = await escalar(eventId, visitante);
		await escalar(eventId, ciclano, { status: 'trocada' });
		await responder(dele, fulano, { resposta: 'nao_posso', motivo: 'Vou viajar' });
		expect(await naPagina(eventId, fulano)).toEqual([
			base(dele, { resposta: 'nao_posso', motivo: 'Vou viajar', situacao: 'nao_pode' })
		]);
		expect(await naPagina(eventId, visitante)).toEqual([base(doVisitante)]);
		expect(await naPagina(eventId, ciclano)).toEqual([]);
		expect(await naPagina(eventId, lider)).toEqual([]);
	});

	it.each([
		['proposta', {}, { status: 'proposta' }],
		['função cumprida', {}, { status: 'cumprida' }],
		['encontro cancelado', { status: 'cancelled', cancelledAt: new Date() }, {}],
		['encontro que já foi', { startsAt: daqui(-2 * DIA) }, {}]
	])('%s aparece, mas não pede resposta', async (_caso, dadosDoEvento, dadosDoItem) => {
		const eventId = await criarEvento(dadosDoEvento);
		await escalar(eventId, fulano, dadosDoItem);
		expect((await naPagina(eventId, fulano))[0]).toMatchObject({
			situacao: null,
			podeResponder: false
		});
	});

	it('a resposta ao encontro já devolve como as funções ficaram', async () => {
		const eventId = await criarEvento();
		const id = await escalar(eventId, fulano, { resposta: 'posso' });
		expect((await presenca(eventId, fulano, 'confirmado')).minhasFuncoes).toEqual([
			base(id, { resposta: 'posso', situacao: 'pode' })
		]);
		expect((await presenca(eventId, fulano, 'nao_vou')).minhasFuncoes).toEqual([
			base(id, { situacao: 'nao_vai' })
		]);
		expect((await presenca(eventId, ciclano, 'nao_vou')).minhasFuncoes).toEqual([]);
	});

	it('o Início traz as funções do próximo encontro e a situação das próximas', async () => {
		const depois = await criarEvento({ startsAt: daqui(9 * DIA) });
		const proximo = await criarEvento({ startsAt: daqui(2 * DIA) });
		const doProximo = await escalar(proximo, fulano);
		const deDepois = await escalar(depois, fulano, { resposta: 'posso' });
		await escalar(proximo, ciclano);
		await presenca(proximo, fulano, 'nao_vou');

		const d = await inicio(fulano);
		expect(d.proximoEvento.funcoes).toEqual([base(doProximo, { situacao: 'nao_vai' })]);
		expect(
			d.proximasResponsabilidades.map((r: { id: string; situacao: string }) => [r.id, r.situacao])
		).toEqual([
			[doProximo, 'nao_vai'],
			[deDepois, 'pode']
		]);
		expect((await inicio(lider)).proximoEvento.funcoes).toEqual([]);
	});

	it('encontro cancelado sai de "Suas responsabilidades" e aparece como cancelado em Minhas', async () => {
		const cancelado = await escalar(
			await criarEvento({ status: 'cancelled', cancelledAt: new Date() }),
			fulano,
			{ resposta: 'posso' }
		);
		const marcado = await escalar(await criarEvento({ startsAt: daqui(6 * DIA) }), fulano);
		expect(
			(await inicio(fulano)).proximasResponsabilidades.map((r: { id: string }) => r.id)
		).toEqual([marcado]);

		const res = await minhasRoute.GET({
			request: req('GET', '/api/escalas/minhas', fulano.token),
			locals: {}
		} as never);
		const { escalas } = await res.json();
		expect(
			escalas.map((e: { cancelado: boolean; minha: MinhaFuncao }) => [e.cancelado, e.minha])
		).toEqual([
			[true, base(cancelado, { resposta: 'posso', situacao: null, podeResponder: false })],
			[false, base(marcado)]
		]);
	});
});

describe('pendência da liderança', () => {
	it('conta as funções que precisam de outra pessoa e leva ao encontro mais perto', async () => {
		expect((await pendencias(lider)).escalasParaTrocar).toBeUndefined();

		const longe = await criarEvento({ startsAt: daqui(9 * DIA) });
		const perto = await criarEvento({ startsAt: daqui(2 * DIA) });
		await escalar(longe, fulano, { resposta: 'nao_posso' });
		await escalar(perto, ciclano);
		await presenca(perto, ciclano, 'nao_vou');
		// Não contam: quem pode, quem não respondeu, proposta, troca feita, cancelado e passado.
		await escalar(perto, fulano, { resposta: 'posso' });
		await escalar(longe, visitante);
		await escalar(longe, ciclano, { status: 'proposta' });
		await presenca(longe, ciclano, 'nao_vou');
		await escalar(perto, visitante, { status: 'trocada', resposta: 'nao_posso' });
		for (const dados of [
			{ status: 'cancelled', cancelledAt: new Date() },
			{ startsAt: daqui(-DIA) }
		]) {
			await escalar(await criarEvento(dados), fulano, { resposta: 'nao_posso' });
		}

		const p = await pendencias(lider);
		expect(p.escalasParaTrocar).toEqual({ total: 2, eventoId: perto });
		// A proposta continua contada só onde já era.
		expect(p.escalasPropostas).toBe(1);
		expect(await pendencias(fulano)).toBeUndefined();
	});
});

describe('avisos', () => {
	const flag = eq(featureFlag.key, 'notificacoes_ativas');
	let conselheira: Pessoa;

	beforeAll(async () => {
		conselheira = await criarPessoaComPapel(
			ctx,
			'Conselheira de Teste',
			'conselheira@eagles.test',
			'conselheiro'
		);
	});
	beforeEach(async () => {
		await ctx.db.delete(notification);
		await ctx.db.delete(filaEnvio);
		await ctx.db.delete(featureFlag).where(flag);
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled: true });
	});
	afterAll(async () => {
		await ctx.db.delete(featureFlag).where(flag);
	});

	const recebidos = (chave: string) =>
		ctx.db
			.select({
				nome: person.fullName,
				kind: notification.kind,
				title: notification.title,
				body: notification.body,
				href: notification.href
			})
			.from(notification)
			.innerJoin(person, eq(person.id, notification.personId))
			.where(like(notification.dedupeKey, chave))
			.orderBy(asc(person.fullName));
	const nomes = async (chave: string) => (await recebidos(chave)).map((n) => n.nome);
	const FALTA = 'escala:nao-pode:%';

	describe('a quem cuida da escala', () => {
		it('"Não posso" avisa quem montou, sem dizer quem nem por quê', async () => {
			const eventId = await criarEvento({ title: 'Culto de sábado' });
			const id = await escalar(eventId, fulano);
			await responder(id, fulano, { resposta: 'nao_posso' });
			await responder(id, fulano, { resposta: 'nao_posso', motivo: 'Vou viajar' });

			const avisos = await recebidos(FALTA);
			expect(avisos).toHaveLength(1);
			expect(avisos[0]).toMatchObject({
				nome: 'Beltrana Lima',
				kind: 'escala',
				title: 'Louvor precisa de outra pessoa',
				href: `/responsabilidades?eventoId=${eventId}`
			});
			expect(avisos[0]!.body).toContain('Culto de sábado');
			expect(JSON.stringify(avisos)).not.toMatch(/Fulano|viajar/);
		});

		it('"Não vou" ao encontro avisa por cada função que a pessoa tinha', async () => {
			const eventId = await criarEvento();
			const [outra] = await ctx.db
				.insert(responsabilidade)
				.values({ teamId: ctx.teamId, nome: 'Recepção' })
				.returning({ id: responsabilidade.id });
			await escalar(eventId, fulano, { resposta: 'posso' });
			await escalar(eventId, fulano, { responsabilidadeId: outra!.id });
			await escalar(eventId, ciclano);
			await presenca(eventId, fulano, 'nao_vou');
			expect((await recebidos(FALTA)).map((n) => n.title).sort()).toEqual([
				'Louvor precisa de outra pessoa',
				'Recepção precisa de outra pessoa'
			]);
			await ctx.db.delete(event);
			await ctx.db.delete(responsabilidade).where(eq(responsabilidade.id, outra!.id));
		});

		it('quem muda de ideia a tempo tira o aviso que ninguém leu', async () => {
			const eventId = await criarEvento();
			const id = await escalar(eventId, fulano);
			await responder(id, fulano, { resposta: 'nao_posso' });
			await responder(id, fulano, { resposta: 'posso' });
			expect(await nomes(FALTA)).toEqual([]);
			expect(
				await ctx.db.select().from(filaEnvio).where(like(filaEnvio.referencia, FALTA))
			).toEqual([]);

			await presenca(eventId, fulano, 'nao_vou');
			expect(await nomes(FALTA)).toEqual(['Beltrana Lima']);
			await presenca(eventId, fulano, 'confirmado');
			expect(await nomes(FALTA)).toEqual([]);

			// Lido, fica: a liderança pode já ter começado a procurar outra pessoa.
			await responder(id, fulano, { resposta: 'nao_posso' });
			await ctx.db.update(notification).set({ readAt: new Date() });
			await responder(id, fulano, { resposta: 'posso' });
			expect(await nomes(FALTA)).toEqual(['Beltrana Lima']);
		});

		it('se quem montou é a própria pessoa ou não cuida mais, avisa quem cuida', async () => {
			const minha = await escalar(await criarEvento(), lider);
			await responder(minha, lider, { resposta: 'nao_posso' });
			expect(await nomes(FALTA)).toEqual(['Conselheira de Teste']);

			await ctx.db.delete(notification);
			const deQuemSaiu = await escalar(await criarEvento(), fulano, {
				confirmadoPorPersonId: ciclano.id
			});
			await responder(deQuemSaiu, fulano, { resposta: 'nao_posso' });
			expect(await nomes(FALTA)).toEqual(['Beltrana Lima', 'Conselheira de Teste']);
		});

		it('a resposta de uma pessoa não reavisa pela função de outra', async () => {
			const eventId = await criarEvento();
			await responder(await escalar(eventId, fulano), fulano, { resposta: 'nao_posso' });
			await responder(await escalar(eventId, lider), lider, { resposta: 'posso' });
			expect(await nomes(FALTA)).toEqual(['Beltrana Lima']);
		});

		it('trocar ou remover resolve: o aviso que ninguém leu sai para todos', async () => {
			const pedido = (metodo: string, id: string, corpo?: unknown) => ({
				request: req(metodo, `/api/escalas/${id}`, conselheira.token, corpo),
				params: { id },
				locals: {}
			});
			const minha = await escalar(await criarEvento(), lider);
			await responder(minha, lider, { resposta: 'nao_posso' });
			expect(await nomes(FALTA)).toHaveLength(1);
			await escalaRoute.PATCH(
				pedido('PATCH', minha, { acao: 'trocar', novoPersonId: ciclano.id }) as never
			);
			expect(await nomes(FALTA)).toEqual([]);

			const eventId = await criarEvento();
			const dele = await escalar(eventId, fulano);
			await presenca(eventId, fulano, 'nao_vou');
			expect(await nomes(FALTA)).toHaveLength(1);
			await escalaRoute.DELETE(pedido('DELETE', dele) as never);
			expect(await nomes(FALTA)).toEqual([]);
		});

		it('com as notificações desligadas não avisa ninguém', async () => {
			await ctx.db.delete(featureFlag).where(flag);
			const id = await escalar(await criarEvento(), fulano);
			expect((await responder(id, fulano, { resposta: 'nao_posso' })).status).toBe(200);
			expect(await nomes('%')).toEqual([]);
		});
	});

	describe('a quem é escalado', () => {
		const atribuir = async (personId: string) => {
			const res = await escalasRoute.POST({
				request: req('POST', '/api/escalas', lider.token, {
					eventoId: await criarEvento(),
					responsabilidadeId: louvorId,
					personId
				}),
				locals: {}
			} as never);
			expect(res.status).toBe(201);
		};

		it('a nova função já pede a resposta; quem se escala não recebe aviso', async () => {
			await atribuir(fulano.id);
			await atribuir(lider.id);
			const avisos = await recebidos('escala:atribuida:%');
			expect(avisos.map((a) => a.nome)).toEqual(['Fulano de Tal']);
			expect(avisos[0]!.body).toContain('Diga se você pode.');
		});

		it('a função confirmada e a assumida também pedem', async () => {
			const proposta = await escalar(await criarEvento(), fulano, { status: 'proposta' });
			const mudarItem = async (id: string, corpo: unknown) => {
				const res = await escalaRoute.PATCH({
					request: req('PATCH', `/api/escalas/${id}`, lider.token, corpo),
					params: { id },
					locals: {}
				} as never);
				expect(res.status).toBe(200);
			};
			await mudarItem(proposta, { acao: 'confirmar' });
			await mudarItem(proposta, { acao: 'trocar', novoPersonId: ciclano.id });
			for (const chave of ['escala:confirmada:%', 'escala:troca:novo:%']) {
				expect((await recebidos(chave))[0]!.body, chave).toContain('Diga se você pode.');
			}
			expect((await recebidos('escala:troca:anterior:%'))[0]!.body).toContain('foi substituída');
		});

		it('quem avisou que não podia recebe um obrigado na troca', async () => {
			const id = await escalar(await criarEvento(), fulano, { resposta: 'nao_posso' });
			await escalaRoute.PATCH({
				request: req('PATCH', `/api/escalas/${id}`, lider.token, {
					acao: 'trocar',
					novoPersonId: ciclano.id
				}),
				params: { id },
				locals: {}
			} as never);
			const [aviso] = await recebidos('escala:troca:anterior:%');
			expect(aviso).toMatchObject({ nome: 'Fulano de Tal' });
			expect(aviso!.body).toContain('Obrigado por avisar');
		});
	});

	describe('lembrete de 48 horas', () => {
		const lembrar = () =>
			gerarLembretesAutomaticos(ctx.db, new Date(), {
				teamId: ctx.teamId,
				ignorarSilencio: true
			});

		it('não vai para quem não pode, não vai ao encontro ou só está numa proposta', async () => {
			const eventId = await criarEvento({ startsAt: daqui(30 * HORA) });
			await escalar(eventId, fulano, { resposta: 'nao_posso' });
			await escalar(eventId, ciclano);
			await presenca(eventId, ciclano, 'nao_vou');
			await escalar(eventId, visitante, { status: 'proposta' });
			await escalar(eventId, conselheira, { status: 'cumprida' });
			expect((await lembrar()).escalas).toBe(0);
		});

		it('pede a resposta só a quem ainda não disse', async () => {
			const eventId = await criarEvento({ startsAt: daqui(30 * HORA) });
			await escalar(eventId, fulano);
			await escalar(eventId, ciclano, { resposta: 'posso' });
			expect((await lembrar()).escalas).toBe(2);
			const [deCiclano, deFulano] = await recebidos('lembrete:escala:%');
			expect(deFulano!.body).toContain('Diga se você pode.');
			expect(deCiclano!.body).not.toContain('Diga se você pode.');
		});
	});

	it('mudança do encontro não avisa quem só está numa proposta', async () => {
		const eventId = await criarEvento({ audienceScope: 'people' });
		await ctx.db.insert(eventAudience).values({ eventId, personId: lider.id });
		await escalar(eventId, fulano);
		await escalar(eventId, ciclano, { status: 'proposta' });
		const res = await detalheRoute.PATCH({
			request: req('PATCH', `/api/eventos/${eventId}`, lider.token, { location: 'Rua Nova, 20' }),
			params: { id: eventId },
			locals: {}
		} as never);
		expect(((await res.json()).mudanca as MudancaDoEncontro).avisados).toBe(1);
		expect(await nomes('mudanca:%')).toEqual(['Fulano de Tal']);
	});
});

describe('sugestões e gerador', () => {
	/** Só Fulano, Ciclano e o visitante: os nomes ficam previsíveis. */
	const candidatos = () => [fulano.id, ciclano.id, visitante.id];
	const sugeridos = async (escalaId: string) => {
		const res = await substitutosRoute.GET({
			request: req('GET', `/api/escalas/${escalaId}/substitutos`, lider.token),
			params: { id: escalaId },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		return ((await res.json()).substitutos as Array<{ personId: string }>).map((s) => s.personId);
	};
	const gerar = async (eventoId: string) => {
		const res = await gerarRoute.POST({
			request: req('POST', '/api/escalas/gerar', lider.token, {
				eventoId,
				responsabilidadeIds: [louvorId],
				candidatosIds: candidatos()
			}),
			locals: {}
		} as never);
		const corpo = await res.json();
		return { itens: (corpo.itens as Array<{ personId: string }>).map((i) => i.personId), corpo };
	};
	const remover = async (id: string) => {
		const res = await escalaRoute.DELETE({
			request: req('DELETE', `/api/escalas/${id}`, lider.token),
			params: { id },
			locals: {}
		} as never);
		expect(res.status).toBe(200);
	};

	it('quem disse que não pode não volta como sugestão naquela função', async () => {
		// Num subgrupo, os candidatos são só os membros dele.
		const [pg] = await ctx.db
			.insert(group)
			.values({ teamId: ctx.teamId, name: 'Subgrupo Branco', slug: 'branco' })
			.returning({ id: group.id });
		await ctx.db
			.insert(groupMember)
			.values(candidatos().map((personId) => ({ groupId: pg!.id, personId })));
		const eventId = await criarEvento({ groupId: pg!.id });
		// Fulano recusou e já foi trocado por Ciclano, que agora também não pode.
		await escalar(eventId, fulano, { status: 'trocada', resposta: 'nao_posso' });
		const atual = await escalar(eventId, ciclano, { resposta: 'nao_posso' });
		expect(await sugeridos(atual)).toEqual([visitante.id]);

		// Em outra função do mesmo encontro ele continua sendo opção.
		const [recepcao] = await ctx.db
			.insert(responsabilidade)
			.values({ teamId: ctx.teamId, nome: 'Recepção' })
			.returning({ id: responsabilidade.id });
		const outra = await escalar(eventId, lider, { responsabilidadeId: recepcao!.id });
		expect(await sugeridos(outra)).toContain(fulano.id);
		await ctx.db.delete(responsabilidade).where(eq(responsabilidade.id, recepcao!.id));
	});

	it('o gerador também não, nem depois de remover a pessoa da escala', async () => {
		const eventId = await criarEvento();
		for (const quem of [fulano, ciclano]) {
			const id = await escalar(eventId, quem);
			await responder(id, quem, { resposta: 'nao_posso' });
			await remover(id);
			expect(await guardado(id)).toMatchObject({ status: 'trocada', resposta: 'nao_posso' });
		}
		expect((await gerar(eventId)).itens).toEqual([visitante.id]);

		// Se todos recusaram, melhor nenhuma proposta do que insistir com quem disse não.
		await ctx.db.delete(escala);
		for (const quem of [fulano, ciclano, visitante]) {
			await escalar(eventId, quem, { status: 'trocada', resposta: 'nao_posso' });
		}
		expect((await gerar(eventId)).itens).toEqual([]);
	});

	it('remover quem não tinha recusado apaga a atribuição, como antes', async () => {
		const id = await escalar(await criarEvento(), fulano, { resposta: 'posso' });
		await remover(id);
		expect(await guardado(id)).toBeUndefined();
	});

	it('função ocupada por quem não pode: o gerador manda trocar', async () => {
		const eventId = await criarEvento();
		await escalar(eventId, fulano, { resposta: 'nao_posso' });
		const { itens, corpo } = await gerar(eventId);
		expect(itens).toEqual([]);
		expect(corpo.mensagem).toContain('Trocar');
	});

	it('a vez que a pessoa não pôde não conta como "serviu há pouco tempo"', async () => {
		await ctx.db
			.update(responsabilidade)
			.set({ intervaloMinimoDias: 14 })
			.where(eq(responsabilidade.id, louvorId));
		const passado = await criarEvento({ startsAt: daqui(-3 * DIA) });
		await escalar(passado, fulano, { resposta: 'nao_posso' });
		await escalar(passado, ciclano);
		await escalar(passado, visitante);
		const eventId = await criarEvento();
		expect((await gerar(eventId)).itens).toEqual([fulano.id]);

		// Se a liderança marcou como cumprida, a pessoa serviu, apesar do que tinha respondido.
		await ctx.db.delete(escala);
		await escalar(passado, fulano, { resposta: 'nao_posso', status: 'cumprida' });
		await escalar(await criarEvento({ startsAt: daqui(-9 * DIA) }), ciclano);
		await escalar(await criarEvento({ startsAt: daqui(-9 * DIA) }), visitante);
		expect((await gerar(eventId)).itens).not.toEqual([fulano.id]);
	});
});

it('o texto da escala para o grupo deixa de fora quem não pode', async () => {
	const eventId = await criarEvento();
	await escalar(eventId, fulano, { resposta: 'nao_posso', motivoResposta: 'Vou viajar' });
	const texto = async () => {
		const res = await renderizarRoute.POST({
			request: req('POST', '/api/comunicacao/renderizar', lider.token, {
				conteudo: '{{escala}}',
				eventoId: eventId
			}),
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		return (await res.json()).texto;
	};
	expect(await texto()).toBe('*Escala:*\n• Louvor: a definir');
	await escalar(eventId, ciclano);
	await escalar(eventId, visitante, { status: 'proposta' });
	expect(await texto()).toBe(
		'*Escala:*\n• Louvor: Ciclano Souza\n• Louvor: Visitante de Teste (proposta)'
	);
});

describe('o assistente', () => {
	const sobreAEscala = async (quem: Pessoa) => {
		const actor = (await loadActor(ctx.db, quem.id))!;
		const equipe = await nomesConhecidos(ctx.db, ctx.teamId);
		const p = new Pseudonimos();
		p.conhecer(equipe);
		const opcoes = { agora: new Date(), p, equipe };
		return (await responderDireto(ctx.db, actor, ['Quem está na escala?'], opcoes))!.texto;
	};

	it('sabe quem não pode, sem levar o motivo, e esquece o encontro cancelado', async () => {
		const eventId = await criarEvento({ title: 'Culto de sábado' });
		await escalar(eventId, fulano, { resposta: 'nao_posso', motivoResposta: 'Vou viajar' });
		await escalar(eventId, ciclano, { resposta: 'posso' });
		await escalar(
			await criarEvento({ title: 'Cancelado', status: 'cancelled', cancelledAt: new Date() }),
			fulano
		);

		const texto = await sobreAEscala(lider);
		expect(texto).toContain('• Louvor: Fulano de Tal (não pode)');
		expect(texto).toMatch(/• Louvor: Ciclano Souza$/m);
		expect(texto).not.toContain('viajar');
		expect(texto).not.toContain('Cancelado');
	});
});

it('o motivo sai quando o cadastro é anonimizado', async () => {
	const [p] = await ctx.db
		.insert(person)
		.values({ teamId: ctx.teamId, fullName: 'Beltrano Dias' })
		.returning({ id: person.id });
	const id = await escalar(
		await criarEvento(),
		{ id: p!.id, token: '' },
		{ resposta: 'nao_posso', motivoResposta: 'Vou viajar' }
	);
	await anonimizarPessoaDefinitivamente(ctx.db, {
		personId: p!.id,
		teamId: ctx.teamId,
		atorId: lider.id,
		motivo: null
	});
	expect(await guardado(id)).toMatchObject({ resposta: 'nao_posso', motivoResposta: null });
});
