/**
 * O encontro que está acontecendo e o último aviso no Início, contra PGlite.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel, req } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	announcement,
	escala,
	event,
	eventType,
	group,
	groupMember,
	responsabilidade
} from '../../src/lib/server/db/schema';

import * as inicioRoute from '../../src/routes/api/inicio/+server';
import * as avisosRoute from '../../src/routes/api/comunicacao/anuncios/+server';

let ctx: BancoDeTeste;
type Pessoa = { id: string; token: string };
let lider: Pessoa;
let membro: Pessoa;
let tipoId: string;
let meuGrupoId: string;
let outroGrupoId: string;

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const daqui = (ms: number) => new Date(Date.now() + ms);

async function criarEncontro(
	title: string,
	startsAt: Date,
	dados: Partial<typeof event.$inferInsert> = {}
): Promise<string> {
	const [criado] = await ctx.db
		.insert(event)
		.values({ teamId: ctx.teamId, eventTypeId: tipoId, title, startsAt, ...dados })
		.returning({ id: event.id });
	return criado!.id;
}

async function abrirInicio(quem: Pessoa = membro) {
	const res = await inicioRoute.GET({
		request: req('GET', '/api/inicio', quem.token),
		locals: {}
	} as never);
	expect(res.status).toBe(200);
	return res.json();
}

const noInicio = async () => (await abrirInicio()).proximoEvento;

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);

	lider = await criarPessoaComPapel(ctx, 'Beltrana Moura', 'lider@eagles.test', 'lider');
	membro = await criarPessoaComPapel(ctx, 'Fulano de Tal', 'fulano@eagles.test', 'membro', 'self');
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, name: 'PG', slug: 'pg' })
		.returning({ id: eventType.id });
	tipoId = tipo!.id;
	const grupos = await ctx.db
		.insert(group)
		.values([
			{ teamId: ctx.teamId, name: 'Subgrupo de cá', slug: 'de-ca' },
			{ teamId: ctx.teamId, name: 'Subgrupo de lá', slug: 'de-la' }
		])
		.returning({ id: group.id });
	meuGrupoId = grupos[0]!.id;
	outroGrupoId = grupos[1]!.id;
	await ctx.db.insert(groupMember).values({ groupId: meuGrupoId, personId: membro.id });
});

afterAll(async () => {
	setTestDatabase(null);
	await ctx.fechar();
});

beforeEach(async () => {
	await ctx.db.delete(event);
	await ctx.db.delete(announcement);
});

describe('o encontro que está acontecendo', () => {
	it('continua no Início depois que começa, e abre em vez de perguntar se a pessoa vai', async () => {
		const comecou = daqui(-5 * MINUTO);
		const id = await criarEncontro('PG de hoje', comecou);
		await criarEncontro('PG da semana que vem', daqui(7 * DIA));

		const visto = await noInicio();
		expect(visto.id).toBe(id);
		expect(visto.resposta).toBeNull();
		// Sem término informado, vale a regra de `encerrado`: 3 horas depois do começo.
		expect(visto.terminaEm).toBe(new Date(comecou.getTime() + 3 * HORA).toISOString());
	});

	it('sai quando termina, e o próximo entra perguntando se a pessoa vai', async () => {
		await criarEncontro('Terminou agora', daqui(-90 * MINUTO), { endsAt: daqui(-MINUTO) });
		const fim = daqui(DIA + HORA);
		const id = await criarEncontro('Amanhã', daqui(DIA), { endsAt: fim });

		const visto = await noInicio();
		expect(visto.id).toBe(id);
		expect(visto.resposta).not.toBeNull();
		expect(visto.terminaEm).toBe(fim.toISOString());
	});

	it('vem antes do que começa daqui a pouco', async () => {
		const id = await criarEncontro('Culto', daqui(-110 * MINUTO), { endsAt: daqui(10 * MINUTO) });
		await criarEncontro('Reunião logo depois', daqui(20 * MINUTO));
		expect((await noInicio()).id).toBe(id);
	});

	it('o que dura o mês inteiro não esconde o PG da semana', async () => {
		await criarEncontro('Campanha do mês', daqui(-12 * DIA), { endsAt: daqui(18 * DIA) });
		const id = await criarEncontro('PG da semana', daqui(4 * DIA));
		expect((await noInicio()).id).toBe(id);
	});

	it('o retiro do fim de semana fica no domingo, e só ele quando não há outro', async () => {
		const id = await criarEncontro('Retiro', daqui(-39 * HORA), { endsAt: daqui(7 * HORA) });
		expect((await noInicio()).id).toBe(id);
		await criarEncontro('PG de quinta', daqui(4 * DIA));
		expect((await noInicio()).id).toBe(id);
	});

	it('cancelado ou concluído não aparece, mesmo na hora dele', async () => {
		await criarEncontro('Concluído', daqui(-5 * MINUTO), { status: 'completed' });
		await criarEncontro('Cancelado', daqui(-5 * MINUTO), {
			status: 'cancelled',
			cancelledAt: new Date()
		});
		expect(await noInicio()).toBeNull();
	});

	it('a responsabilidade da pessoa também fica até o fim', async () => {
		const [funcao] = await ctx.db
			.insert(responsabilidade)
			.values({ teamId: ctx.teamId, nome: 'Recepção' })
			.returning({ id: responsabilidade.id });
		const agora = await criarEncontro('PG de hoje', daqui(-20 * MINUTO));
		const passado = await criarEncontro('PG que passou', daqui(-7 * DIA));
		await ctx.db.insert(escala).values(
			[agora, passado].map((eventId) => ({
				eventId,
				responsabilidadeId: funcao!.id,
				personId: membro.id
			}))
		);
		const { proximasResponsabilidades } = await abrirInicio();
		expect(proximasResponsabilidades.map((r: { eventId: string }) => r.eventId)).toEqual([agora]);
	});
});

describe('o último aviso', () => {
	const avisar = (
		title: string,
		horasAtras: number,
		dados: Partial<typeof announcement.$inferInsert> = {}
	) => ({
		teamId: ctx.teamId,
		title,
		body: 'Texto do aviso.',
		status: 'published',
		authorPersonId: lider.id,
		publishedAt: daqui(-horasAtras * HORA),
		...dados
	});
	const ultimo = async (quem = membro) => (await abrirInicio(quem)).ultimoAviso?.title ?? null;

	it('não some quando os mais novos são de outros públicos', async () => {
		await ctx.db
			.insert(announcement)
			.values([
				avisar('Aviso geral', 100),
				...Array.from({ length: 60 }, (_, i) =>
					avisar(`Do outro subgrupo ${i}`, i, { audienceScope: 'group', groupId: outroGrupoId })
				),
				avisar('Só de líderes', 0.5, { audienceScope: 'role', targetRoleKey: 'lider' }),
				avisar('Só de visitantes', 0.4, { audienceScope: 'status', targetStatus: 'visitante-x' }),
				avisar('Rascunho', 0, { status: 'draft', publishedAt: null })
			]);
		expect(await ultimo()).toBe('Aviso geral');
		expect(await ultimo(lider)).toBe('Só de líderes');

		// A lista de Avisos corta no mesmo lugar: primeiro o público, depois os 50 mais novos.
		const res = await avisosRoute.GET({
			request: req('GET', '/api/comunicacao/anuncios', membro.token),
			locals: {}
		} as never);
		const { anuncios } = await res.json();
		expect(anuncios.map((a: { title: string }) => a.title)).toEqual(['Aviso geral']);
	});

	it('sem aviso nenhum, o Início e a lista vêm vazios', async () => {
		expect(await ultimo()).toBeNull();
		const res = await avisosRoute.GET({
			request: req('GET', '/api/comunicacao/anuncios', membro.token),
			locals: {}
		} as never);
		expect((await res.json()).anuncios).toEqual([]);
	});

	it('é o mais novo entre os gerais, os do subgrupo, do estágio e do papel da pessoa', async () => {
		await ctx.db.insert(announcement).values(avisar('Geral', 5));
		expect(await ultimo()).toBe('Geral');
		await ctx.db
			.insert(announcement)
			.values(avisar('Do meu subgrupo', 4, { audienceScope: 'group', groupId: meuGrupoId }));
		expect(await ultimo()).toBe('Do meu subgrupo');
		await ctx.db
			.insert(announcement)
			.values(avisar('Do meu papel', 3, { audienceScope: 'role', targetRoleKey: 'membro' }));
		expect(await ultimo()).toBe('Do meu papel');
	});
});
