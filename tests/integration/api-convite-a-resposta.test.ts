/**
 * Do convite à resposta, contra PGlite: responder pelo Início, quem falta responder e o aviso de
 * mudança do encontro.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	escala,
	event,
	eventAudience,
	eventRegistration,
	eventType,
	responsabilidade
} from '../../src/lib/server/db/schema';

import * as inicioRoute from '../../src/routes/api/inicio/+server';
import * as inscricoesRoute from '../../src/routes/api/eventos/[id]/inscricoes/+server';

let ctx: BancoDeTeste;
type Pessoa = { id: string; token: string };
let lider: Pessoa;
let fulano: Pessoa;
let ciclano: Pessoa;
let tipoId: string;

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

async function soPara(eventId: string, pessoas: Pessoa[]): Promise<void> {
	await ctx.db.update(event).set({ audienceScope: 'people' }).where(eq(event.id, eventId));
	await ctx.db.insert(eventAudience).values(pessoas.map((p) => ({ eventId, personId: p.id })));
}

const responder = (eventId: string, quem: Pessoa, corpo: unknown) =>
	inscricoesRoute.POST({
		request: req('POST', `/api/eventos/${eventId}/inscricoes`, quem.token, corpo),
		params: { id: eventId },
		locals: {}
	} as never);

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
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, name: 'Culto', slug: 'culto' })
		.returning({ id: eventType.id });
	tipoId = tipo!.id;
});

afterAll(async () => {
	setTestDatabase(null);
	await ctx.fechar();
});

beforeEach(async () => {
	await ctx.db.delete(event);
});

describe('responder pelo Início', () => {
	const proximo = async (quem: Pessoa) => {
		const res = await inicioRoute.GET({
			request: req('GET', '/api/inicio', quem.token),
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		return (await res.json()).proximoEvento;
	};

	it('o próximo encontro traz as opções e a resposta de quem pergunta', async () => {
		const id = await criarEvento();
		await responder(id, ciclano, { option: 'talvez' });

		const antes = await proximo(fulano);
		expect(antes.id).toBe(id);
		expect(antes.resposta.opcoes).toContainEqual({ key: 'confirmado', label: 'Confirmado' });
		expect(antes.resposta.minha).toBeNull();

		await responder(id, fulano, { option: 'confirmado' });
		expect((await proximo(fulano)).resposta.minha).toEqual({ option: 'confirmado', guests: 0 });
	});

	it('encontro sem confirmação não pede resposta', async () => {
		await criarEvento({ rsvpEnabled: false });
		expect((await proximo(fulano)).resposta).toBeNull();
	});

	it('quem só está na escala vê o encontro, mas não responde', async () => {
		const id = await criarEvento();
		await soPara(id, [ciclano]);
		const [funcao] = await ctx.db
			.insert(responsabilidade)
			.values({ teamId: ctx.teamId, nome: 'Recepção' })
			.returning({ id: responsabilidade.id });
		await ctx.db
			.insert(escala)
			.values({ eventId: id, responsabilidadeId: funcao!.id, personId: fulano.id });

		const visto = await proximo(fulano);
		expect(visto.id).toBe(id);
		expect(visto.resposta).toBeNull();
		expect((await proximo(ciclano)).resposta).not.toBeNull();
	});
});

describe('observações da resposta', () => {
	const guardada = async (eventId: string) => {
		const [linha] = await ctx.db
			.select({ option: eventRegistration.option, notes: eventRegistration.notes })
			.from(eventRegistration)
			.where(eq(eventRegistration.eventId, eventId));
		return linha;
	};

	it('responder sem falar da observação mantém a que havia', async () => {
		const id = await criarEvento();
		await responder(id, fulano, { option: 'talvez', notes: 'Alergia a camarão' });
		await responder(id, fulano, { option: 'confirmado' });
		expect(await guardada(id)).toEqual({ option: 'confirmado', notes: 'Alergia a camarão' });
	});

	it.each([[''], [null]])('mandar %j apaga a observação', async (vazia) => {
		const id = await criarEvento();
		await responder(id, fulano, { option: 'confirmado', notes: 'Chego depois' });
		expect((await responder(id, fulano, { option: 'confirmado', notes: vazia })).status).toBe(200);
		expect(await guardada(id)).toEqual({ option: 'confirmado', notes: null });
	});
});
