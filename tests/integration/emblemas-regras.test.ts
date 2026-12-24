/**
 * As regras dos emblemas, contra PGlite: quem ganha e o dia que fica, que é o da vez que valeu, e
 * não o da conferência.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { cenario, em } from './helpers/equipe';
import {
	conquista,
	emblema,
	emblemaPessoa,
	escala,
	eventoMidia,
	eventRegistration,
	eventType,
	fileAsset,
	person,
	personAttribute,
	personProfile,
	presence,
	pushSubscription,
	responsabilidade,
	tarefa,
	team
} from '../../src/lib/server/db/schema';
import { conferirEmblemas } from '../../src/lib/server/emblemas/conferir';
import { resetEnvCache } from '../../src/lib/server/env';
import type { MarcaDoAparelho } from '../../src/lib/shared/conquistas';
import type { Regra } from '../../src/lib/shared/emblemas';

const AGORA = em('2026-12-20', '12:00');

let ctx: BancoDeTeste;
let tipo: string;
let louvor: string;
let som: string;
const { id, ev, criarEvento, pessoa } = cenario(() => ctx);

let feitos = 0;
async function criarEmblema(regra: Regra | null, meta: number | null = null, ativo = true) {
	const [criado] = await ctx.db
		.insert(emblema)
		.values({
			teamId: ctx.teamId,
			nome: `Emblema ${++feitos}`,
			descricao: 'Fazer.',
			simbolo: 'estrela',
			forma: 'redondo',
			cor: 'azul',
			regra,
			meta,
			ativo
		})
		.returning({ id: emblema.id });
	return criado!.id;
}

const conferir = (mais: { pessoas?: string[]; emblemaId?: string } = {}) =>
	conferirEmblemas(ctx.db, { teamId: ctx.teamId, agora: AGORA, ...mais });

/** Quem tem o emblema, pela chave do cenário, e o dia. */
async function quemTem(emblemaId: string) {
	const linhas = await ctx.db
		.select({ de: emblemaPessoa.personId, em: emblemaPessoa.em })
		.from(emblemaPessoa)
		.where(eq(emblemaPessoa.emblemaId, emblemaId));
	return Object.fromEntries(
		linhas.map((l) => [
			Object.entries(id).find(([, valor]) => valor === l.de)?.[0] ?? l.de,
			l.em?.toISOString() ?? null
		])
	);
}

async function ganhou(regra: Regra, meta: number | null = null) {
	const emblemaId = await criarEmblema(regra, meta);
	await conferir({ emblemaId });
	return quemTem(emblemaId);
}

const marcar = (quem: string, chave: MarcaDoAparelho, dia: Date | null) =>
	ctx.db.insert(conquista).values({ personId: id[quem]!, chave, conquistadaEm: dia });

const responder = (quem: string, evento: string, dia: Date, option = 'confirmado') =>
	ctx.db
		.insert(eventRegistration)
		.values({ personId: id[quem]!, eventId: ev[evento]!, option, createdAt: dia });

const presenca = (quem: string, evento: string, status = 'present') =>
	ctx.db.insert(presence).values({ personId: id[quem]!, eventId: ev[evento]!, status });

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	ctx = await criarBancoDeTeste();
	const [t] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, slug: 'pg', name: 'PG' })
		.returning({ id: eventType.id });
	tipo = t!.id;
	const [a, b] = await ctx.db
		.insert(responsabilidade)
		.values([
			{ teamId: ctx.teamId, nome: 'Louvor' },
			{ teamId: ctx.teamId, nome: 'Som' }
		])
		.returning({ id: responsabilidade.id });
	louvor = a!.id;
	som = b!.id;
	for (const [chave, dia] of [
		['um', '2026-10-03'],
		['dois', '2026-10-10'],
		['tres', '2026-10-17'],
		['futuro', '2027-01-09']
	] as const)
		await criarEvento(chave, {
			title: `PG ${chave}`,
			eventTypeId: tipo,
			startsAt: em(dia)
		});
	await criarEvento('cancelado', {
		title: 'PG cancelado',
		eventTypeId: tipo,
		startsAt: em('2026-10-24'),
		status: 'cancelled',
		cancelledAt: em('2026-10-20')
	});
	await pessoa('fulano', 'Fulano de Tal', 'membro');
	await pessoa('ciclano', 'Ciclano Souza', 'membro');
	await pessoa('beltrana', 'Beltrana', 'membro');
});

afterAll(async () => {
	await ctx.fechar();
});

beforeEach(async () => {
	for (const tabela of [
		emblema,
		conquista,
		eventRegistration,
		presence,
		escala,
		eventoMidia,
		tarefa,
		pushSubscription,
		personAttribute
	])
		await ctx.db.delete(tabela);
	await ctx.db.update(personProfile).set({ photoUrl: null, entradaAno: null });
});

describe('o que o app confere', () => {
	it('foto no perfil: o dia em que ela entrou, quando o app guarda', async () => {
		const dia = em('2026-11-02', '09:15');
		const [arquivo] = await ctx.db
			.insert(fileAsset)
			.values({
				teamId: ctx.teamId,
				scope: 'perfil_foto',
				filename: 'eu.jpg',
				mimeType: 'image/jpeg',
				sizeBytes: 4,
				dataBase64: 'Zm90bw==',
				uploadedByPersonId: id.fulano!,
				createdAt: dia
			})
			.returning({ id: fileAsset.id });
		const foto = (quem: string, url: string) =>
			ctx.db
				.update(personProfile)
				.set({ photoUrl: url })
				.where(eq(personProfile.personId, id[quem]!));
		await foto('fulano', `/api/arquivos/${arquivo!.id}`);
		await foto('ciclano', 'https://fotos.exemplo.com/eu.jpg');
		await foto('beltrana', '');
		expect(await ganhou('foto')).toEqual({ fulano: dia.toISOString(), ciclano: null });
	});

	it('encontros respondidos: qualquer resposta conta, e vale o dia da vez que completou', async () => {
		await responder('fulano', 'dois', em('2026-10-06'), 'recusado');
		await responder('fulano', 'um', em('2026-10-01'), 'talvez');
		await responder('fulano', 'tres', em('2026-10-16'));
		await responder('ciclano', 'um', em('2026-10-02'));
		expect(await ganhou('respostas', 1)).toEqual({
			fulano: em('2026-10-01').toISOString(),
			ciclano: em('2026-10-02').toISOString()
		});
		expect(await ganhou('respostas', 2)).toEqual({ fulano: em('2026-10-06').toISOString() });
		expect(await ganhou('respostas', 4)).toEqual({});
	});

	it('quem já tinha "Presença confirmada" não perde por o encontro ter sido apagado', async () => {
		await marcar('beltrana', 'presenca', em('2026-08-01'));
		await marcar('fulano', 'presenca', em('2026-08-01'));
		await responder('fulano', 'um', em('2026-10-01'));
		expect(await ganhou('respostas', 1)).toEqual({
			beltrana: em('2026-08-01').toISOString(),
			fulano: em('2026-10-01').toISOString()
		});
		expect(await ganhou('respostas', 2)).toEqual({});
	});

	it.each([
		['instalou', 'instalou'],
		['tour', 'tour'],
		['app-pronto', 'primeiros-passos'],
		['chegada', 'chegada'],
		['ficha-draft', 'ficha-draft']
	] as const)('%s: o que o aparelho contou', async (regra, marca) => {
		await marcar('fulano', marca, em('2026-11-20'));
		await marcar('ciclano', marca, null);
		expect(await ganhou(regra)).toEqual({ fulano: em('2026-11-20').toISOString(), ciclano: null });
	});

	it('lembretes ligados: o dia do primeiro aparelho', async () => {
		for (const [n, dia] of [
			[1, '2026-11-05'],
			[2, '2026-09-05']
		] as const)
			await ctx.db.insert(pushSubscription).values({
				personId: id.fulano!,
				endpoint: `https://push.exemplo.com/${n}`,
				p256dh: 'a',
				auth: 'b',
				createdAt: em(dia)
			});
		expect(await ganhou('alertas')).toEqual({ fulano: em('2026-09-05').toISOString() });
	});

	it('primeiros passos: também quem fez os quatro por conta própria, no dia do último', async () => {
		const completar = async (quem: string, instalou: Date | null) => {
			await ctx.db
				.update(personProfile)
				.set({ photoUrl: 'https://fotos.exemplo.com/eu.jpg' })
				.where(eq(personProfile.personId, id[quem]!));
			await responder(quem, 'um', em('2026-10-01'));
			await ctx.db.insert(pushSubscription).values({
				personId: id[quem]!,
				endpoint: `https://push.exemplo.com/${quem}`,
				p256dh: 'a',
				auth: 'b',
				createdAt: em('2026-10-04')
			});
			if (instalou) await marcar(quem, 'instalou', instalou);
		};
		await completar('fulano', em('2026-10-09'));
		await completar('ciclano', null);
		// Uma das fotos é de fora do app: não há como saber o dia do último passo.
		expect(await ganhou('chegada')).toEqual({ fulano: null });
	});

	it('ficha do Draft: os quatro dados preenchidos', async () => {
		const dia = em('2026-09-12');
		const cheia = { heightCm: 180, weightTenthsKg: 725, dominantSide: 'destro', shirtSize: 'M' };
		await ctx.db.insert(personAttribute).values([
			{ personId: id.fulano!, ...cheia, updatedAt: dia },
			{ personId: id.ciclano!, ...cheia, shirtSize: null, updatedAt: dia }
		]);
		expect(await ganhou('ficha-draft')).toEqual({ fulano: dia.toISOString() });
	});

	it('encontros a que veio: presente ou atrasado, no dia do encontro', async () => {
		await presenca('fulano', 'tres');
		await presenca('fulano', 'um', 'late');
		await presenca('fulano', 'cancelado');
		await presenca('ciclano', 'um', 'absent');
		expect(await ganhou('presencas', 1)).toEqual({ fulano: em('2026-10-03').toISOString() });
		expect(await ganhou('presencas', 2)).toEqual({ fulano: em('2026-10-17').toISOString() });
		expect(await ganhou('presencas', 3)).toEqual({});
	});

	it('encontros em que serviu: conta o encontro, não a função, e só depois que ele acaba', async () => {
		const servir = (quem: string, evento: string, funcao: string, status = 'cumprida') =>
			ctx.db.insert(escala).values({
				eventId: ev[evento]!,
				responsabilidadeId: funcao,
				personId: id[quem]!,
				status
			});
		await servir('fulano', 'dois', louvor);
		await servir('fulano', 'dois', som);
		await servir('fulano', 'futuro', louvor);
		await servir('fulano', 'cancelado', louvor);
		await servir('ciclano', 'um', louvor, 'proposta');
		expect(await ganhou('servicos', 1)).toEqual({ fulano: em('2026-10-10').toISOString() });
		expect(await ganhou('servicos', 2)).toEqual({});
	});

	it('fotos nos Momentos: conta o encontro, e só o que ficou pronto', async () => {
		const mandar = (quem: string, evento: string, dia: string, situacao: 'pronta' | 'enviando') =>
			ctx.db.insert(eventoMidia).values({
				teamId: ctx.teamId,
				eventId: ev[evento]!,
				tipo: 'foto',
				situacao,
				partesEsperadas: 1,
				bytesDeclarados: 10,
				enviadoPorPersonId: id[quem]!,
				createdAt: em(dia)
			});
		await mandar('fulano', 'um', '2026-10-05', 'pronta');
		await mandar('fulano', 'um', '2026-10-04', 'pronta');
		await mandar('fulano', 'dois', '2026-10-11', 'pronta');
		await mandar('ciclano', 'um', '2026-10-04', 'enviando');
		expect(await ganhou('momentos', 1)).toEqual({ fulano: em('2026-10-04').toISOString() });
		expect(await ganhou('momentos', 2)).toEqual({ fulano: em('2026-10-11').toISOString() });
		expect(await ganhou('momentos', 3)).toEqual({});
	});

	it('tarefas concluídas: as da pessoa, no dia em que terminou', async () => {
		const tarefaDe = (quem: string, status: string, dia: string | null) =>
			ctx.db.insert(tarefa).values({
				teamId: ctx.teamId,
				titulo: 'Comprar pão',
				responsavelPersonId: id[quem]!,
				status,
				criadoPorPersonId: id.beltrana!,
				concluidaEm: dia ? em(dia) : null
			});
		await tarefaDe('fulano', 'concluida', '2026-11-02');
		await tarefaDe('fulano', 'concluida', '2026-10-02');
		await tarefaDe('ciclano', 'aberta', null);
		expect(await ganhou('tarefas', 1)).toEqual({ fulano: em('2026-10-02').toISOString() });
		expect(await ganhou('tarefas', 2)).toEqual({ fulano: em('2026-11-02').toISOString() });
	});

	it('anos nos Eagles: pelo ano em que entrou', async () => {
		const entrou = (quem: string, ano: number) =>
			ctx.db
				.update(personProfile)
				.set({ entradaAno: ano })
				.where(eq(personProfile.personId, id[quem]!));
		await entrou('fulano', 2023);
		await entrou('ciclano', 2024);
		await entrou('beltrana', 2026);
		expect(await ganhou('anos', 3)).toEqual({ fulano: null });
		expect(await ganhou('anos', 1)).toEqual({ fulano: null, ciclano: null });
	});
});

describe('a conferência', () => {
	it('entrega uma vez só, e o dia não muda', async () => {
		const veio = await criarEmblema('presencas', 1);
		await presenca('fulano', 'dois');
		expect(await conferir()).toBe(1);
		await presenca('fulano', 'um');
		expect(await conferir()).toBe(0);
		expect(await quemTem(veio)).toEqual({ fulano: em('2026-10-10').toISOString() });
	});

	it('cada emblema com o seu número, na mesma conferência', async () => {
		const um = await criarEmblema('presencas', 1);
		const dois = await criarEmblema('presencas', 2);
		await presenca('fulano', 'um');
		await presenca('fulano', 'dois');
		await presenca('ciclano', 'dois');
		expect(await conferir()).toBe(3);
		expect(Object.keys(await quemTem(um)).sort()).toEqual(['ciclano', 'fulano']);
		expect(await quemTem(dois)).toEqual({ fulano: em('2026-10-10').toISOString() });
	});

	it('só das pessoas pedidas', async () => {
		const veio = await criarEmblema('presencas', 1);
		await presenca('fulano', 'um');
		await presenca('ciclano', 'um');
		await conferir({ pessoas: [id.ciclano!] });
		expect(Object.keys(await quemTem(veio))).toEqual(['ciclano']);
	});

	it('o que a liderança entrega à mão, ou parou de entregar, o app não dá', async () => {
		await criarEmblema(null);
		await criarEmblema('presencas', 1, false);
		await presenca('fulano', 'um');
		expect(await conferir()).toBe(0);
	});

	it('mudar a regra não tira de quem já ganhou', async () => {
		const veio = await criarEmblema('presencas', 1);
		await presenca('fulano', 'um');
		await conferir();
		await ctx.db.update(emblema).set({ meta: 30 }).where(eq(emblema.id, veio));
		await conferir();
		expect(Object.keys(await quemTem(veio))).toEqual(['fulano']);
	});

	it('fica de fora quem saiu, o Master e a outra equipe', async () => {
		const veio = await criarEmblema('presencas', 1);
		await pessoa('saiu', 'Quem Saiu', 'membro');
		await pessoa('master', 'Master', 'master', { escopo: 'global' });
		for (const quem of ['fulano', 'saiu', 'master']) await presenca(quem, 'um');
		await ctx.db.update(person).set({ deletedAt: AGORA }).where(eq(person.id, id.saiu!));
		const [outra] = await ctx.db
			.insert(team)
			.values({ slug: 'outra', name: 'Outra' })
			.returning({ id: team.id });
		await ctx.db.insert(emblema).values({
			teamId: outra!.id,
			nome: 'De fora',
			descricao: 'Fazer.',
			simbolo: 'estrela',
			forma: 'redondo',
			cor: 'azul',
			regra: 'presencas',
			meta: 1
		});
		expect(await conferir()).toBe(1);
		expect(Object.keys(await quemTem(veio))).toEqual(['fulano']);
		expect(await conferirEmblemas(ctx.db, { teamId: outra!.id, agora: AGORA })).toBe(0);
	});

	it('uma regra que esta versão da API não conhece não derruba as outras', async () => {
		await criarEmblema('pontos' as Regra, 1);
		const veio = await criarEmblema('presencas', 1);
		await presenca('fulano', 'um');
		expect(await conferir()).toBe(1);
		expect(Object.keys(await quemTem(veio))).toEqual(['fulano']);
	});
});
