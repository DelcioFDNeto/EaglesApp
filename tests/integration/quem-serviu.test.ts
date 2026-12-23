/**
 * Obrigado a quem serviu, contra PGlite: quem conta como tendo servido, o agradecimento do Início, o
 * histórico do perfil e o aviso do dia seguinte.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	escala,
	event,
	eventRegistration,
	eventType,
	featureFlag,
	filaEnvio,
	notification,
	notificationPreference,
	person,
	presence,
	responsabilidade
} from '../../src/lib/server/db/schema';
import { iniciarManutencao, pararManutencao } from '../../src/lib/server/manutencao';
import { agradecerQuemServiu } from '../../src/lib/server/responsabilidades/servico';
import * as inicioRoute from '../../src/routes/api/inicio/+server';
import * as perfilRoute from '../../src/routes/api/pessoas/me/+server';

type Pessoa = { id: string; token: string };

let ctx: BancoDeTeste;
let tipoId: string;
let louvorId: string;
let recepcaoId: string;
let fulano: Pessoa;
let ciclano: Pessoa;

const HORA = 3_600_000;
const DIA = 24 * HORA;
const ha = (ms: number) => new Date(Date.now() - ms);

async function criarEncontro(dados: Partial<typeof event.$inferInsert> = {}): Promise<string> {
	const [criado] = await ctx.db
		.insert(event)
		.values({
			teamId: ctx.teamId,
			eventTypeId: tipoId,
			title: 'PG de teste',
			startsAt: ha(2 * DIA),
			...dados
		})
		.returning({ id: event.id });
	return criado!.id;
}

const escalar = (eventId: string, quem: Pessoa, dados: Partial<typeof escala.$inferInsert> = {}) =>
	ctx.db.insert(escala).values({
		eventId,
		responsabilidadeId: louvorId,
		personId: quem.id,
		...dados
	});

const chamada = (eventId: string, quem: Pessoa, status: string) =>
	ctx.db.insert(presence).values({ eventId, personId: quem.id, status });

async function obrigado(quem: Pessoa) {
	const res = await inicioRoute.GET({
		request: req('GET', '/api/inicio', quem.token),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return (await res.json()).obrigado;
}

async function ondeServiu(quem: Pessoa) {
	const res = await perfilRoute.GET({
		request: req('GET', '/api/pessoas/me', quem.token),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return (await res.json()).ondeServiu;
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, name: 'PG', slug: 'pg' })
		.returning({ id: eventType.id });
	tipoId = tipo!.id;
	const funcoes = await ctx.db
		.insert(responsabilidade)
		.values([
			{ teamId: ctx.teamId, nome: 'Louvor' },
			{ teamId: ctx.teamId, nome: 'Recepção' }
		])
		.returning({ id: responsabilidade.id });
	[louvorId, recepcaoId] = [funcoes[0]!.id, funcoes[1]!.id];
	fulano = await criarPessoaComPapel(ctx, 'Fulano de Tal', 'fulano@eagles.test', 'membro', 'self');
	ciclano = await criarPessoaComPapel(ctx, 'Ciclano', 'ciclano@eagles.test', 'membro', 'self');
});

afterAll(async () => {
	setTestDatabase(null);
	await ctx.fechar();
});

beforeEach(async () => {
	await ctx.db.delete(event);
	await ctx.db.delete(notification);
	await ctx.db.delete(filaEnvio);
	await ctx.db.delete(notificationPreference);
});

describe('quem serviu', () => {
	type Caso = {
		escala?: Partial<typeof escala.$inferInsert>;
		presenca?: string;
		chamada?: string;
		/** Só outra pessoa foi marcada. */
		chamadaSemEla?: boolean;
	};
	it.each<[string, Caso]>([
		['estava confirmada, sem ter respondido', {}],
		['disse que podia', { escala: { resposta: 'posso' } }],
		['veio, pela chamada', { chamada: 'present' }],
		['chegou atrasada', { chamada: 'late' }],
		['a liderança marcou como cumprida', { escala: { status: 'cumprida' }, chamadaSemEla: true }]
	])('conta quem %s', async (_caso, caso) => {
		await preparar(caso);
		expect(await obrigado(fulano)).toMatchObject({ funcoes: ['Louvor'] });
		expect(await ondeServiu(fulano)).toHaveLength(1);
	});

	it.each<[string, Caso]>([
		['disse que não podia', { escala: { resposta: 'nao_posso' } }],
		['disse que não ia ao encontro', { presenca: 'nao_vou' }],
		['foi marcada como ausente', { chamada: 'absent' }],
		['não foi marcada numa chamada feita', { chamadaSemEla: true }],
		['estava só numa proposta', { escala: { status: 'proposta' } }],
		['foi trocada', { escala: { status: 'trocada' } }]
	])('não conta quem %s', async (_caso, caso) => {
		await preparar(caso);
		expect(await obrigado(fulano)).toBeNull();
		expect(await ondeServiu(fulano)).toEqual([]);
	});

	async function preparar(caso: Caso) {
		const encontro = await criarEncontro();
		await escalar(encontro, fulano, caso.escala);
		if (caso.presenca) {
			await ctx.db
				.insert(eventRegistration)
				.values({ eventId: encontro, personId: fulano.id, option: caso.presenca });
		}
		if (caso.chamada) await chamada(encontro, fulano, caso.chamada);
		if (caso.chamadaSemEla) await chamada(encontro, ciclano, 'present');
	}
});

describe('obrigado no Início', () => {
	it('é do último encontro, com as funções na ordem da escala', async () => {
		await escalar(await criarEncontro({ startsAt: ha(5 * DIA) }), fulano);
		const ultimo = await criarEncontro({ title: 'PG na casa de Ciclano', startsAt: ha(DIA) });
		await escalar(ultimo, fulano, { ordem: 2 });
		await escalar(ultimo, fulano, { ordem: 1, responsabilidadeId: recepcaoId });
		await escalar(ultimo, ciclano);
		expect(await obrigado(fulano)).toEqual({
			eventoId: ultimo,
			titulo: 'PG na casa de Ciclano',
			inicio: expect.any(String),
			funcoes: ['Recepção', 'Louvor']
		});
	});

	it('vem quando o encontro termina e vale por 7 dias', async () => {
		const quando = async (dados: Partial<typeof event.$inferInsert>) => {
			await ctx.db.delete(event);
			await escalar(await criarEncontro(dados), fulano);
			return (await obrigado(fulano)) !== null;
		};
		// Sem hora para terminar, o encontro dura 3 horas.
		expect(await quando({ startsAt: ha(2.9 * HORA) })).toBe(false);
		expect(await quando({ startsAt: ha(3.1 * HORA) })).toBe(true);
		// Um retiro conta do último dia.
		const retiro = { startsAt: ha(9 * DIA) };
		expect(await quando({ ...retiro, endsAt: ha(-HORA) })).toBe(false);
		expect(await quando({ ...retiro, endsAt: ha(6.9 * DIA) })).toBe(true);
		expect(await quando({ ...retiro, endsAt: ha(7.1 * DIA) })).toBe(false);
	});

	it('encontro cancelado não aconteceu', async () => {
		await escalar(await criarEncontro({ status: 'cancelled', cancelledAt: ha(DIA) }), fulano);
		expect(await obrigado(fulano)).toBeNull();
		expect(await ondeServiu(fulano)).toEqual([]);
	});

	it('quem não vê a própria escala não recebe', async () => {
		const visita = await criarPessoaComPapel(
			ctx,
			'Beltrano',
			'visita@eagles.test',
			'visitante',
			'self'
		);
		await escalar(await criarEncontro(), visita);
		expect(await obrigado(visita)).toBeNull();
	});
});

describe('onde você serviu, no perfil', () => {
	it('todos os encontros da pessoa, do mais recente ao mais antigo', async () => {
		const antigo = await criarEncontro({ title: 'Antigo', startsAt: ha(300 * DIA) });
		const recente = await criarEncontro({ title: 'Recente', startsAt: ha(DIA) });
		const futuro = await criarEncontro({ title: 'Ainda vem', startsAt: ha(-DIA) });
		const deOutro = await criarEncontro({ title: 'De outra pessoa' });
		await escalar(antigo, fulano);
		await escalar(recente, fulano, { ordem: 1 });
		await escalar(recente, fulano, { ordem: 2, responsabilidadeId: recepcaoId });
		await escalar(futuro, fulano);
		await escalar(deOutro, ciclano);
		expect(await ondeServiu(fulano)).toMatchObject([
			{ eventoId: recente, titulo: 'Recente', funcoes: ['Louvor', 'Recepção'] },
			{ eventoId: antigo, titulo: 'Antigo', funcoes: ['Louvor'] }
		]);
	});

	it('até os 50 últimos', async () => {
		for (let dias = 1; dias <= 52; dias++) {
			await escalar(await criarEncontro({ title: `${dias}`, startsAt: ha(dias * DIA) }), fulano);
		}
		const titulos = (await ondeServiu(fulano)).map((s: { titulo: string }) => s.titulo);
		expect(titulos).toHaveLength(50);
		expect([titulos[0], titulos[49]]).toEqual(['1', '50']);
	});
});

describe('o aviso do dia seguinte', () => {
	/** Hora de Brasília. */
	const em = (dia: number, hora: string) => new Date(`2026-11-${dia}T${hora}:00-03:00`);
	const agradecer = (agora: Date) => agradecerQuemServiu(ctx.db, agora);
	const avisos = (quem: Pessoa) =>
		ctx.db.select().from(notification).where(eq(notification.personId, quem.id));

	const ligar = (enabled: boolean) =>
		ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled })
			.onConflictDoUpdate({
				target: [featureFlag.teamId, featureFlag.key],
				set: { enabled }
			});

	beforeEach(() => ligar(true));

	it('um por encontro, com as funções juntas, no app e nos alertas do aparelho', async () => {
		const encontro = await criarEncontro({
			title: 'PG na casa de Ciclano',
			startsAt: em(10, '19:30'),
			endsAt: em(10, '21:30')
		});
		await escalar(encontro, fulano, { ordem: 1 });
		await escalar(encontro, fulano, { ordem: 2, responsabilidadeId: recepcaoId });

		expect(await agradecer(em(10, '23:50'))).toBe(0);
		expect(await agradecer(em(11, '08:10'))).toBe(1);
		expect(await agradecer(em(11, '08:40'))).toBe(0);
		expect(await agradecer(em(12, '08:10'))).toBe(0);

		expect(await avisos(fulano)).toMatchObject([
			{
				kind: 'escala',
				title: 'Obrigado por servir',
				body: 'PG na casa de Ciclano: Louvor e Recepção.',
				href: `/eventos/${encontro}`
			}
		]);
		const canais = await ctx.db.select({ canal: filaEnvio.canal }).from(filaEnvio);
		expect(canais).toEqual([{ canal: 'push' }]);
	});

	it('o encontro que passou da meia-noite conta do dia em que terminou', async () => {
		await escalar(
			await criarEncontro({ startsAt: em(10, '22:00'), endsAt: em(11, '00:30') }),
			fulano
		);
		expect(await agradecer(em(11, '09:00'))).toBe(0);
		expect(await agradecer(em(12, '09:00'))).toBe(1);
	});

	it('com o servidor parado por um dia, ainda agradece; depois, não', async () => {
		await escalar(await criarEncontro({ startsAt: em(10, '19:30') }), fulano);
		await escalar(await criarEncontro({ startsAt: em(11, '19:30') }), ciclano);
		expect(await agradecer(em(13, '09:00'))).toBe(1);
		expect(await avisos(fulano)).toEqual([]);
		expect(await avisos(ciclano)).toHaveLength(1);
	});

	it('nada com as notificações desligadas, na equipe ou nas preferências da pessoa', async () => {
		await escalar(await criarEncontro({ startsAt: em(10, '19:30') }), fulano);
		await ligar(false);
		expect(await agradecer(em(11, '09:00'))).toBe(0);
		await ligar(true);
		await ctx.db
			.insert(notificationPreference)
			.values({ personId: fulano.id, responsibilityRemindersEnabled: false });
		expect(await agradecer(em(11, '09:00'))).toBe(0);
	});

	it('quem saiu da equipe não recebe', async () => {
		const saiu = await criarPessoaComPapel(
			ctx,
			'Beltrana',
			'beltrana@eagles.test',
			'membro',
			'self'
		);
		await escalar(await criarEncontro({ startsAt: em(10, '19:30') }), saiu);
		await ctx.db.update(person).set({ deletedAt: new Date() }).where(eq(person.id, saiu.id));
		expect(await agradecer(em(11, '09:00'))).toBe(0);
	});

	it('a rotina do servidor agradece a partir das 8h', async () => {
		await escalar(await criarEncontro({ startsAt: em(10, '19:30') }), fulano);
		/** Liga a rotina meia hora antes e deixa a vez das `hora` acontecer. */
		const rotinaDas = async (hora: string) => {
			const ligada = em(11, hora).getTime() - HORA / 2;
			vi.useFakeTimers({ now: ligada, toFake: ['Date', 'setInterval', 'clearInterval'] });
			try {
				iniciarManutencao(() => ctx.db);
				vi.advanceTimersByTime(HORA / 2);
				await new Promise((pronto) => setTimeout(pronto, 500));
			} finally {
				pararManutencao();
				vi.useRealTimers();
			}
			return (await avisos(fulano)).length;
		};
		expect(await rotinaDas('07:50')).toBe(0);
		expect(await rotinaDas('08:10')).toBe(1);
	});
});
