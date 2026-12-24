/**
 * Quem vale a pena procurar, contra PGlite: a regra, a lista em Frequência e o aviso do dia.
 * O relógio é quinta, 24/12/2026, meio-dia em Brasília: 60 dias atrás é domingo, 25/10.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { eq, inArray, isNotNull } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { cenario, em } from './helpers/equipe';
import { req } from './helpers/financeiro';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	event,
	eventAudience,
	eventType,
	featureFlag,
	filaEnvio,
	group,
	groupMember,
	groupMemberHistory,
	journeyStage,
	notification,
	person,
	personProfile,
	personRole,
	presence,
	role,
	rolePermission,
	userAccount
} from '../../src/lib/server/db/schema';
import { iniciarManutencao, pararManutencao } from '../../src/lib/server/manutencao';
import { acompanhar, avisarQuemProcurar } from '../../src/lib/server/presenca/acompanhamento';
import * as frequenciaRoute from '../../src/routes/api/frequencia/+server';

let ctx: BancoDeTeste;
const g: Record<string, string> = {};
let tipoId: string;
const { id, ev, criarEvento, pessoa } = cenario(() => ctx);

const AGORA = em('2026-12-24', '12:00');
const DESDE = em('2026-01-10');

type DadosDoEncontro = Partial<typeof event.$inferInsert> & { vieram?: string[] };

/** Um encontro com a chamada feita. A Ana, líder, vem a todos. */
async function encontro(dia: string, { vieram = [], ...dados }: DadosDoEncontro = {}) {
	const chave = dados.title ?? dia;
	await criarEvento(chave, {
		title: `Encontro de ${dia}`,
		eventTypeId: tipoId,
		startsAt: em(dia),
		...(dados.status === 'cancelled' && { cancelledAt: em(dia, '10:00') }),
		...dados
	});
	await chamada(chave, ['ana', ...vieram]);
	return ev[chave]!;
}

const chamada = (chave: string, quem: string[], status = 'present') =>
	ctx.db
		.insert(presence)
		.values(quem.map((q) => ({ eventId: ev[chave]!, personId: id[q]!, status })));

/** Alguém que só existe neste teste, na equipe há quase um ano. */
async function provisoria(chave: string, papel: string, dados: Parameters<typeof pessoa>[3]) {
	await pessoa(chave, 'Beltrana Souza', papel, dados);
	await ctx.db.update(person).set({ createdAt: DESDE }).where(eq(person.id, id[chave]!));
	onTestFinished(async () => {
		await ctx.db.delete(person).where(eq(person.id, id[chave]!));
		delete id[chave];
	});
}

/** Três encontros da equipe toda, no mínimo para dizer que alguém sumiu. */
async function tresEncontros(vieram: string[] = []) {
	for (const dia of ['2026-11-05', '2026-11-19', '2026-12-03']) await encontro(dia, { vieram });
}

/** Alguém que parou de vir, com um papel da equipe que vê a frequência. Só ela tem sinal. */
async function secretariaSumida() {
	if (!ctx.papeis.secretaria) {
		const [papel] = await ctx.db
			.insert(role)
			.values({ teamId: ctx.teamId, key: 'secretaria', name: 'Secretaria' })
			.returning({ id: role.id });
		ctx.papeis.secretaria = papel!.id;
		await ctx.db
			.insert(rolePermission)
			.values({ roleId: papel!.id, permissionKey: 'attendance.report' });
	}
	await provisoria('novata', 'secretaria', { escopo: 'global' });
	await tresEncontros(['fulano', 'ciclano', 'beltrana']);
	expect(await sinais()).toEqual({ novata: ['afastamento', 0] });
}

/** `{ fulano: ['afastamento', 0] }`: o sinal e quantas vezes veio, só de quem tem sinal. */
async function sinais(ate = AGORA) {
	const chaveDe = new Map(Object.entries(id).map(([chave, personId]) => [personId, chave]));
	const pessoas = await acompanhar(ctx.db, ctx.teamId, ate);
	return Object.fromEntries(
		pessoas.filter((p) => p.sinal).map((p) => [chaveDe.get(p.id), [p.sinal, p.vezes]])
	);
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);

	const grupos = await ctx.db
		.insert(group)
		.values(['Azul', 'Verde'].map((name) => ({ teamId: ctx.teamId, name, slug: name })))
		.returning({ id: group.id, name: group.name });
	for (const { id, name } of grupos) g[name.toLowerCase()] = id;
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, name: 'PG', slug: 'pg' })
		.returning({ id: eventType.id });
	tipoId = tipo!.id;

	await pessoa('ana', 'Ana Líder', 'lider', { escopo: 'global' });
	await pessoa('marcos', 'Marcos Conselheiro', 'conselheiro', { escopo: 'global' });
	await pessoa('beto', 'Beto Conselheiro', 'conselheiro', { escopo: { grupo: g.azul! } });
	await pessoa('fulano', 'Fulano de Tal', 'membro', { grupo: g.azul });
	await pessoa('ciclano', 'Ciclano Souza', 'membro', { grupo: g.verde });
	await pessoa('beltrana', 'Beltrana Lima', 'membro', { estagio: 'recorrente' });
	await pessoa('visita', 'Beltrano Visitante', 'visitante', { estagio: 'visitante' });
	await pessoa('master', 'Master', 'master', { escopo: 'global' });
}, 60_000);

afterAll(async () => {
	vi.useRealTimers();
	setTestDatabase(null);
	await ctx?.fechar();
});

beforeEach(async () => {
	await ctx.db.delete(event);
	await ctx.db.delete(notification);
	await ctx.db.delete(filaEnvio);
	await ctx.db.update(person).set({ createdAt: DESDE, deletedAt: null });
	await ctx.db.update(personProfile).set({ avisoAcompanhamento: null });
	await ctx.db.update(userAccount).set({ disabledAt: null });
});

describe('visitante que voltou', () => {
	it('veio a 3 encontros nos últimos 60 dias', async () => {
		await encontro('2026-11-05', { vieram: ['visita'] });
		await encontro('2026-11-19');
		await chamada('2026-11-19', ['visita'], 'late');
		expect(await sinais()).not.toHaveProperty('visita');
		await encontro('2026-12-03', { vieram: ['visita'] });
		expect(await sinais()).toMatchObject({ visita: ['visitante_pronto', 3] });
	});

	it('conta pelo dia do encontro, e não pelo dia em que a chamada foi feita', async () => {
		// Registradas agora, todas elas; uma é de 61 dias atrás.
		await encontro('2026-10-24', { vieram: ['visita'] });
		await encontro('2026-11-05', { vieram: ['visita'] });
		await encontro('2026-11-19', { vieram: ['visita'] });
		expect(await sinais()).not.toHaveProperty('visita');
	});

	it('não conta encontro cancelado nem quem foi marcado como ausente', async () => {
		await encontro('2026-11-05', { vieram: ['visita'] });
		await encontro('2026-11-19', { vieram: ['visita'] });
		await encontro('2026-12-03', { vieram: ['visita'], status: 'cancelled' });
		await encontro('2026-12-10');
		await chamada('2026-12-10', ['visita'], 'absent');
		expect(await sinais()).not.toHaveProperty('visita');
	});
});

describe('quem sumiu', () => {
	const SUMIU = ['afastamento', 0];

	it('já passou de visitante e não veio a nenhum de 3 encontros com chamada', async () => {
		await tresEncontros();
		expect(await sinais()).toEqual({ fulano: SUMIU, ciclano: SUMIU, beltrana: SUMIU });
		// Uma vez basta, até num encontro de outro subgrupo.
		await encontro('2026-12-10', { groupId: g.verde, vieram: ['fulano'] });
		expect(await sinais()).toEqual({ ciclano: SUMIU, beltrana: SUMIU });
	});

	it('com menos de 3 chamadas, não dá para saber', async () => {
		await encontro('2026-11-05');
		await encontro('2026-11-19');
		await encontro('2026-12-03', { status: 'cancelled' });
		await criarEvento('sem chamada', {
			title: 'Sem chamada',
			eventTypeId: tipoId,
			startsAt: em('2026-12-10')
		});
		expect(await sinais()).toEqual({});
	});

	it('quem está cadastrado há menos de 60 dias ainda não conta', async () => {
		await tresEncontros();
		const cadastrado = (createdAt: Date) =>
			ctx.db.update(person).set({ createdAt }).where(eq(person.id, id.fulano!));
		await cadastrado(em('2026-10-26'));
		expect(await sinais()).not.toHaveProperty('fulano');
		await cadastrado(em('2026-10-24'));
		expect(await sinais()).toHaveProperty('fulano');
	});

	it('só valem os encontros para os quais a pessoa foi chamada', async () => {
		await encontro('2026-11-05');
		await encontro('2026-11-12');
		// Do subgrupo dela, do outro, para algumas pessoas e para um dos subgrupos.
		await encontro('2026-11-19', { groupId: g.azul });
		expect(await sinais()).toEqual({ fulano: SUMIU });
		await encontro('2026-11-26', { groupId: g.verde });
		expect(await sinais()).toEqual({ fulano: SUMIU, ciclano: SUMIU });

		await ctx.db.delete(event).where(inArray(event.groupId, [g.azul!, g.verde!]));
		const restrito = await encontro('2026-12-03', { audienceScope: 'people' });
		await ctx.db.insert(eventAudience).values({ eventId: restrito, personId: id.beltrana });
		expect(await sinais()).toEqual({ beltrana: SUMIU });
		const doVerde = await encontro('2026-12-10', { audienceScope: 'groups' });
		await ctx.db.insert(eventAudience).values({ eventId: doVerde, groupId: g.verde });
		expect(await sinais()).toEqual({ beltrana: SUMIU, ciclano: SUMIU });
	});

	it('vale o subgrupo em que a pessoa estava no dia', async () => {
		await provisoria('novata', 'membro', { grupo: g.verde });
		for (const dia of ['2026-11-05', '2026-11-19', '2026-12-03']) {
			await encontro(dia, { groupId: g.verde, vieram: ['ciclano'] });
		}
		expect(await sinais()).toEqual({ novata: SUMIU });
		// Ela só entrou no Verde em 10/11: um dos três não era dela.
		await ctx.db.insert(groupMemberHistory).values({
			teamId: ctx.teamId,
			personId: id.novata!,
			toGroupId: g.verde,
			origin: 'manual',
			occurredAt: em('2026-11-10')
		});
		expect(await sinais()).toEqual({});
	});

	it('um estágio criado pela liderança também conta', async () => {
		await tresEncontros(['fulano', 'ciclano', 'beltrana']);
		await ctx.db.insert(journeyStage).values({
			teamId: ctx.teamId,
			key: 'participou_do_outside',
			label: 'Participou do Outside'
		});
		await provisoria('novata', 'visitante', { estagio: 'participou_do_outside' });
		expect(await sinais()).toEqual({ novata: SUMIU });
	});

	it('líder, conselheiro e Master são quem acompanha, não quem é acompanhado', async () => {
		// Na jornada, os três estão como membros.
		await tresEncontros(['fulano', 'ciclano', 'beltrana']);
		await ctx.db.delete(presence).where(eq(presence.personId, id.ana!));
		expect(await sinais()).toEqual({});
	});

	it('conselheiro com o papel vencido volta a ser acompanhado', async () => {
		await tresEncontros(['fulano', 'ciclano', 'beltrana']);
		await provisoria('antigo', 'conselheiro', { escopo: 'global' });
		expect(await sinais()).toEqual({});
		await ctx.db
			.update(personRole)
			.set({ expiresAt: em('2026-12-20') })
			.where(eq(personRole.personId, id.antigo!));
		expect(await sinais()).toEqual({ antigo: SUMIU });
	});

	it('quem saiu da equipe ou está com a conta desativada fica de fora', async () => {
		await tresEncontros();
		await ctx.db.update(person).set({ deletedAt: AGORA }).where(eq(person.id, id.fulano!));
		await ctx.db
			.update(userAccount)
			.set({ disabledAt: AGORA })
			.where(eq(userAccount.personId, id.ciclano!));
		expect(await sinais()).toEqual({ beltrana: SUMIU });
	});
});

describe('a lista em Frequência', () => {
	const procurar = async (quem: string) => {
		const token = await tokenPara(ctx.db, id[quem]!);
		const url = new URL('https://app.eagles.test/api/frequencia?de=2026-12-01&ate=2026-12-24');
		const res = await frequenciaRoute.GET({
			request: req('GET', url.pathname, token),
			url,
			locals: {}
		} as never);
		return { status: res.status, lista: (await res.json()).procurar };
	};

	it('visitantes primeiro, depois quem parou de vir, com a última vez', async () => {
		await encontro('2026-09-10', { vieram: ['fulano', 'beltrana'] });
		await encontro('2026-09-24', { vieram: ['fulano'] });
		await encontro('2026-10-01', { vieram: ['fulano'], status: 'cancelled' });
		await tresEncontros(['visita']);
		// O período da tela não muda a lista: ela é sempre dos últimos 60 dias.
		expect(await procurar('ana')).toEqual({
			status: 200,
			lista: [
				{
					id: id.visita,
					nome: 'Beltrano Visitante',
					sinal: 'visitante_pronto',
					vezes: 3,
					ultima: em('2026-12-03').toISOString()
				},
				{
					id: id.beltrana,
					nome: 'Beltrana Lima',
					sinal: 'afastamento',
					vezes: 0,
					ultima: em('2026-09-10').toISOString()
				},
				{
					id: id.ciclano,
					nome: 'Ciclano Souza',
					sinal: 'afastamento',
					vezes: 0,
					ultima: null
				},
				{
					id: id.fulano,
					nome: 'Fulano de Tal',
					sinal: 'afastamento',
					vezes: 0,
					ultima: em('2026-09-24').toISOString()
				}
			]
		});
	});

	it('quem acompanha um subgrupo vê só o dele', async () => {
		await tresEncontros(['visita']);
		expect((await procurar('beto')).lista).toMatchObject([{ nome: 'Fulano de Tal' }]);
		expect((await procurar('fulano')).status).toBe(403);
	});

	it('ninguém aparece na própria lista', async () => {
		await secretariaSumida();
		expect((await procurar('ana')).lista).toMatchObject([{ id: id.novata }]);
		expect(await procurar('novata')).toEqual({ status: 200, lista: [] });
	});
});

describe('o aviso do dia', () => {
	async function avisar(dia: string, hora = '08:10') {
		vi.setSystemTime(em(dia, hora));
		const total = await avisarQuemProcurar(ctx.db);
		vi.setSystemTime(AGORA);
		return total;
	}
	/** `{ ana: ['…'] }`: o corpo dos avisos de cada pessoa, na ordem em que chegaram. */
	async function avisos() {
		const linhas = await ctx.db
			.select({ personId: notification.personId, body: notification.body })
			.from(notification)
			.orderBy(notification.createdAt);
		const chaveDe = new Map(Object.entries(id).map(([chave, personId]) => [personId, chave]));
		const porPessoa: Record<string, string[]> = {};
		for (const l of linhas) (porPessoa[chaveDe.get(l.personId)!] ??= []).push(l.body);
		return porPessoa;
	}
	const marcados = () =>
		ctx.db
			.select({ id: personProfile.personId, aviso: personProfile.avisoAcompanhamento })
			.from(personProfile)
			.where(isNotNull(personProfile.avisoAcompanhamento));
	const ligar = (enabled: boolean) =>
		ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled })
			.onConflictDoUpdate({ target: [featureFlag.teamId, featureFlag.key], set: { enabled } });

	beforeEach(() => ligar(true));

	it('conta quem é novo, sem nomes, a quem vê a frequência', async () => {
		await tresEncontros(['visita', 'beltrana']);
		expect(await avisar('2026-12-24')).toBe(3);
		const TODOS =
			'1 visitante chegou a 3 encontros em 60 dias, e 2 pessoas completaram 60 dias sem vir. Toque para ver quem são.';
		expect(await avisos()).toEqual({
			ana: [TODOS],
			marcos: [TODOS],
			// O conselheiro do Azul só acompanha o Fulano.
			beto: ['1 pessoa completou 60 dias sem vir. Toque para ver quem é.']
		});
		const [aviso] = await ctx.db
			.select()
			.from(notification)
			.where(eq(notification.personId, id.ana!));
		expect(aviso).toMatchObject({ title: 'Vale procurar', kind: 'sistema', href: '/frequencia' });
		// No app e nos alertas do aparelho; nada no WhatsApp.
		const canais = await ctx.db.selectDistinct({ canal: filaEnvio.canal }).from(filaEnvio);
		expect(canais).toEqual([{ canal: 'push' }]);
	});

	it('cada pessoa entra uma vez, e volta a entrar se vier e sumir de novo', async () => {
		await tresEncontros(['visita', 'beltrana', 'ciclano']);
		expect(await avisar('2026-12-24')).toBe(3);
		expect(await avisar('2026-12-25')).toBe(0);

		// Os outros três também param de vir. Só eles são novidade.
		for (const dia of ['2027-01-07', '2027-01-21', '2027-02-04']) await encontro(dia);
		expect(await avisar('2027-02-10')).toBe(2);
		expect((await avisos()).ana!.at(-1)).toBe(
			'2 pessoas completaram 60 dias sem vir. Toque para ver quem são.'
		);

		// Fulano vem uma vez, some de novo, e volta a ser novidade.
		await encontro('2027-02-11', { vieram: ['fulano'] });
		expect(await avisar('2027-02-12')).toBe(0);
		for (const dia of ['2027-03-04', '2027-03-18', '2027-04-01']) await encontro(dia);
		expect(await avisar('2027-04-10')).toBe(0);
		expect(await avisar('2027-04-13')).toBe(3);
		expect(await avisos()).toMatchObject({
			beto: [expect.any(String), '1 pessoa completou 60 dias sem vir. Toque para ver quem é.']
		});
	});

	it('vale o que estava registrado até ontem, e um aviso por dia', async () => {
		await tresEncontros(['fulano', 'ciclano', 'beltrana']);
		await encontro('2026-12-10', { vieram: ['visita'] });
		await encontro('2026-12-17', { vieram: ['visita'] });
		await encontro('2026-12-24', { vieram: ['visita'], startsAt: em('2026-12-24', '09:00') });
		expect(await avisar('2026-12-24', '21:00')).toBe(0);
		expect(await avisar('2026-12-25')).toBe(2);

		// Chamada atrasada, feita depois do aviso do dia: fica para o dia seguinte.
		await ctx.db.delete(presence).where(eq(presence.personId, id.fulano!));
		expect(await avisar('2026-12-25', '10:00')).toBe(0);
		expect(await avisar('2026-12-26')).toBe(3);
	});

	it('ninguém recebe sobre si mesmo', async () => {
		await secretariaSumida();
		expect(await avisar('2026-12-24')).toBe(2);
		expect(Object.keys(await avisos()).sort()).toEqual(['ana', 'marcos']);
	});

	it('sem ninguém para receber, a pessoa continua sendo novidade', async () => {
		await tresEncontros(['ciclano', 'beltrana']);
		await ligar(false);
		expect(await avisar('2026-12-24')).toBe(0);
		expect(await marcados()).toEqual([]);
		await ligar(true);
		expect(await avisar('2026-12-24')).toBe(3);
		expect(await marcados()).toEqual([{ id: id.fulano, aviso: 'afastamento' }]);
	});

	it('a rotina do servidor avisa a partir das 8h', async () => {
		await tresEncontros();
		/** Liga a rotina meia hora antes e deixa a vez das `hora` acontecer. */
		const rotinaDas = async (hora: string) => {
			const ligada = em('2026-12-24', hora).getTime() - 1_800_000;
			vi.useRealTimers();
			vi.useFakeTimers({ now: ligada, toFake: ['Date', 'setInterval', 'clearInterval'] });
			try {
				iniciarManutencao(() => ctx.db);
				vi.advanceTimersByTime(1_800_000);
				await new Promise((pronto) => setTimeout(pronto, 500));
			} finally {
				pararManutencao();
				vi.useRealTimers();
				vi.useFakeTimers({ now: AGORA, toFake: ['Date'] });
			}
			return Object.keys(await avisos()).length;
		};
		expect(await rotinaDas('07:50')).toBe(0);
		expect(await rotinaDas('08:10')).toBe(3);
	});
});
