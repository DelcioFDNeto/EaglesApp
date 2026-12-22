/**
 * "Posso" e "Não posso" na escala, contra PGlite: a resposta da pessoa, a ligação com a presença
 * e o que quem cuida da escala vê e recebe.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { anonimizarPessoaDefinitivamente } from '../../src/lib/server/pessoas/remocao';
import {
	escala,
	escalaHistorico,
	event,
	eventType,
	person,
	responsabilidade
} from '../../src/lib/server/db/schema';

import * as respostaRoute from '../../src/routes/api/escalas/[id]/resposta/+server';
import * as escalaRoute from '../../src/routes/api/escalas/[id]/+server';
import * as escalasRoute from '../../src/routes/api/escalas/+server';
import * as confirmarRoute from '../../src/routes/api/escalas/confirmar/+server';
import * as inscricoesRoute from '../../src/routes/api/eventos/[id]/inscricoes/+server';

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
