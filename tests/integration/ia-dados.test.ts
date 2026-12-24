/**
 * Os dados da equipe que vão à IA numa pergunta aberta (ADR 0003). Aqui todo texto que alguém pode
 * escrever no sistema tem nome de pessoa: título, tipo, lugar, subgrupo, função, tarefa, conta,
 * categoria, estágio, opção de presença. Nenhum pode sair, nem o endereço do encontro.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { criarPessoaComPapel } from './helpers/financeiro';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { salvarConfigContribuicao } from '../../src/lib/server/financeiro/config-contribuicao';
import { dadosDaEquipe, responderDireto } from '../../src/lib/server/ia/direto';
import { nomesConhecidos } from '../../src/lib/server/ia/nomes-conhecidos';
import { Pseudonimos } from '../../src/lib/server/ia/pseudonimos';
import { listarEstagios } from '../../src/lib/server/pessoas/jornada';
import { loadActor } from '../../src/lib/server/policy/actor';
import {
	escala,
	event,
	eventRegistration,
	eventType,
	financeAccount,
	financeCategory,
	financeContributor,
	financeTransaction,
	group,
	groupMember,
	journeyStage,
	person,
	personProfile,
	presence,
	responsabilidade,
	tarefa
} from '../../src/lib/server/db/schema';

const AGORA = new Date('2026-12-23T15:00:00Z');
const em = (dia: string, hora = '19:30') => new Date(`${dia}T${hora}:00-03:00`);
const NOMES =
	/beltrana|rocha|fulano|dutra|ciclano|prado|tom[ée]|vilela|zeca|antunes|davi|moura|zuleica|zequinha/i;

let ctx: BancoDeTeste;
const id: Record<string, string> = {};

async function dados(quem: string, texto: string, paraIa = true) {
	const actor = (await loadActor(ctx.db, id[quem]!))!;
	const equipe = await nomesConhecidos(ctx.db, ctx.teamId);
	const p = new Pseudonimos();
	p.conhecer(equipe);
	const d = await dadosDaEquipe(ctx.db, actor, texto, { agora: new Date(), p, equipe, paraIa });
	return { d, p };
}

async function direto(quem: string, ...textos: string[]) {
	const actor = (await loadActor(ctx.db, id[quem]!))!;
	const equipe = await nomesConhecidos(ctx.db, ctx.teamId);
	const p = new Pseudonimos();
	p.conhecer(equipe);
	return responderDireto(ctx.db, actor, textos, { agora: new Date(), p, equipe });
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	vi.useFakeTimers({ now: AGORA, toFake: ['Date'], shouldAdvanceTime: true });
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	const { db, teamId } = ctx;

	const [davi] = await db
		.insert(group)
		.values({ teamId, name: 'PG do Davi', slug: 'pg-do-davi' })
		.returning({ id: group.id });
	const pessoa = async (chave: string, nome: string, papel: string, nascimento: string) => {
		const escopo = papel === 'lider' ? 'global' : 'self';
		const p = await criarPessoaComPapel(ctx, nome, `${chave}@eagles.test`, papel, escopo);
		id[chave] = p.id;
		await db.update(person).set({ birthDate: nascimento }).where(eq(person.id, p.id));
		await db.insert(personProfile).values({ personId: p.id, status: 'membro' });
		await db.insert(groupMember).values({
			groupId: davi!.id,
			personId: p.id,
			joinedAt: em('2026-01-01')
		});
	};
	await pessoa('lider', 'Beltrana Rocha', 'lider', '1990-03-02');
	await pessoa('fulano', 'Fulano Dutra', 'membro', '1995-12-27');
	await pessoa('ciclano', 'Ciclano Prado', 'membro', '1996-12-28');
	await pessoa('davi', 'Davi Moura', 'membro', '1997-12-29');
	await pessoa('menor', 'Tomé Vilela', 'membro', '2010-12-30');
	// Só o primeiro nome no cadastro: a última rede, que procura nomes inteiros, não o pega.
	await pessoa('zuleica', 'Zuleica', 'membro', '1998-12-27');

	// Na equipe há quase um ano: já dá para saber quem parou de vir.
	await db.update(person).set({ createdAt: em('2026-01-10') });

	const [tipo] = await db
		.insert(eventType)
		.values({ teamId, name: 'PG do Fulano', slug: 'pg' })
		.returning({ id: eventType.id });
	const [outro] = await db
		.insert(eventType)
		.values({ teamId, name: 'Café com o Davi', slug: 'cafe' })
		.returning({ id: eventType.id });
	const [retiro] = await db
		.insert(eventType)
		.values({ teamId, name: 'Retiro', slug: 'retiro' })
		.returning({ id: eventType.id });
	const base = { teamId, eventTypeId: tipo!.id, responsiblePersonId: id.zuleica };
	const [vem, passou, cafe, , reuniao] = await db
		.insert(event)
		.values([
			{
				...base,
				title: 'PG na casa do Fulano',
				startsAt: em('2026-12-26'),
				location: 'Rua das Acácias, 100 (casa do Ciclano)',
				rsvpOptions: [
					{ key: 'confirmado', label: 'Vou com o Davi' },
					{ key: 'talvez', label: 'Só se o Tomé for' },
					{ key: 'nao_vou', label: 'Não vou' }
				]
			},
			{
				...base,
				title: 'PG do Tomé',
				startsAt: em('2026-12-18'),
				location: 'Casa do Tomé Vilela'
			},
			{
				...base,
				eventTypeId: outro!.id,
				title: 'Café da Beltrana',
				startsAt: em('2026-12-10')
			},
			{
				...base,
				eventTypeId: retiro!.id,
				title: 'Retiro da Beltrana',
				startsAt: em('2026-07-10')
			},
			{
				...base,
				eventTypeId: outro!.id,
				title: 'Reunião do Ciclano',
				startsAt: em('2026-11-10')
			},
			{
				...base,
				eventTypeId: outro!.id,
				title: 'Bazar do Tomé',
				startsAt: em('2026-10-10')
			},
			{
				...base,
				eventTypeId: outro!.id,
				title: 'Vigília do Tomé',
				startsAt: em('2027-01-10')
			}
		])
		.returning({ id: event.id });
	await db.insert(presence).values([
		{ eventId: passou!.id, personId: id.fulano!, status: 'present' },
		{ eventId: passou!.id, personId: id.zuleica!, status: 'present' },
		{ eventId: passou!.id, personId: id.menor!, status: 'absent' },
		{ eventId: cafe!.id, personId: id.fulano!, status: 'present' },
		{ eventId: reuniao!.id, personId: id.fulano!, status: 'present' }
	]);
	await db.insert(eventRegistration).values([
		{ eventId: vem!.id, personId: id.fulano!, option: 'confirmado' },
		{ eventId: vem!.id, personId: id.menor!, option: 'talvez' },
		{ eventId: vem!.id, personId: id.lider!, option: 'talvez' },
		{ eventId: vem!.id, personId: id.zuleica!, option: 'confirmado' }
	]);
	const [louvor] = await db
		.insert(responsabilidade)
		.values([
			{ teamId, nome: 'Louvor do Tomé', ordem: 1, tipoEventoId: tipo!.id },
			{ teamId, nome: 'Lanche da Beltrana', ordem: 2, tipoEventoId: tipo!.id }
		])
		.returning({ id: responsabilidade.id });
	await db.insert(escala).values([
		{ eventId: vem!.id, responsabilidadeId: louvor!.id, personId: id.menor, ordem: 1 },
		{ eventId: vem!.id, responsabilidadeId: louvor!.id, nomeLivre: 'Zeca Antunes', ordem: 2 },
		{ eventId: vem!.id, responsabilidadeId: louvor!.id, nomeLivre: 'Zequinha', ordem: 3 },
		{ eventId: vem!.id, responsabilidadeId: louvor!.id, personId: id.zuleica, ordem: 4 }
	]);
	await db.insert(tarefa).values([
		{
			teamId,
			titulo: 'Buscar o Davi na rodoviária',
			prazo: '2026-12-20',
			responsavelPersonId: id.zuleica,
			criadoPorPersonId: id.lider!
		},
		{ teamId, titulo: 'Ligar para o ciclano: 91 98888-1234', criadoPorPersonId: id.lider! }
	]);
	const contas = await db
		.insert(financeAccount)
		.values([
			{ teamId, name: 'Conta da Beltrana', kind: 'banco' },
			{ teamId, name: 'Caixinha do Tomé', kind: 'especie' }
		])
		.returning({ id: financeAccount.id });
	const [ajuda, , mensal] = await db
		.insert(financeCategory)
		.values([
			{ teamId, name: 'Ajuda ao Ciclano', slug: 'ajuda', kind: 'entrada' },
			{ teamId, name: 'Culto do Davi', slug: 'culto', kind: 'entrada' },
			{ teamId, name: 'Contribuições', slug: 'contribuicoes', kind: 'entrada' }
		])
		.returning({ id: financeCategory.id });
	const daMensal = { categoriaId: mensal!.id, inicio: '2026-11' };
	await salvarConfigContribuicao(db, teamId, daMensal, id.lider!);
	await db.insert(financeContributor).values({
		teamId,
		personId: id.zuleica!,
		categoryId: mensal!.id,
		startMonth: '2026-11'
	});
	await db.insert(financeTransaction).values(
		contas.map((c) => ({
			teamId,
			accountId: c.id,
			categoryId: ajuda!.id,
			kind: 'entrada' as const,
			amountCents: 12_345,
			occurredAt: em('2026-12-10'),
			description: 'Oferta do Fulano',
			eventId: reuniao!.id,
			responsiblePersonId: id.lider!
		}))
	);
	await listarEstagios(db, teamId);
	await db
		.update(journeyStage)
		.set({ label: 'Membros do Tomé' })
		.where(and(eq(journeyStage.teamId, teamId), eq(journeyStage.key, 'membro')));
	await db
		.update(journeyStage)
		.set({ label: 'Visitante do Tomé' })
		.where(and(eq(journeyStage.teamId, teamId), eq(journeyStage.key, 'visitante')));
}, 60_000);

afterAll(async () => {
	vi.useRealTimers();
	setTestDatabase(null);
	await ctx?.fechar();
});

describe('nenhum nome nos dados que vão à IA', () => {
	const PERGUNTAS: Array<[pergunta: string, assuntos: string[], tem: RegExp]> = [
		['Que dinâmica combina com o próximo PG?', ['agenda'], /PG na casa do \[P\d+\]/],
		['Me ajuda a planejar os encontros', ['agenda'], /PG na casa do \[P\d+\]/],
		['Ideias para o culto', ['agenda'], /O próximo encontro é PG na casa do \[P\d+\]/],
		['Ideias para o retiro', ['agenda'], /O último foi Retiro da \[P\d+\]/],
		['Me ajuda com a escala do PG?', ['agenda', 'escalas'], /Louvor do \[P\d+\]: \[P\d+\]/],
		[
			'Falta gente na escala. O que eu faço?',
			['escalas'],
			/Lanche da \[P\d+\] em PG na casa do \[P\d+\]/
		],
		['Como agradecer quem confirmou?', ['confirmacoes'], /Só se o \[P\d+\] for/],
		['Me ajuda a priorizar as tarefas', ['tarefas'], /Buscar o \[P\d+\] na rodoviária: \[P\d+\]/],
		['Como melhorar a frequência do Fulano?', ['frequencia'], /pessoas em PG do \[P\d+\]/],
		[
			'Quem veio no último PG, e como agradecer?',
			['agenda', 'frequencia'],
			/2 pessoas vieram\.\n\[P\d+\] e \[P\d+\]/
		],
		[
			'Quem é o responsável pelo próximo PG, e como ajudar?',
			['agenda', 'escalas'],
			/^Responsável por PG na casa do \[P\d+\] \(.*\): \[P\d+\]\./
		],
		[
			'Quem está com a contribuição atrasada, e como cobrar com jeito?',
			['financeiro'],
			/em atraso \(1\): \[P\d+\]\./
		],
		[
			'Qual é o próximo aniversário, e que presente dar?',
			['aniversarios'],
			/^O próximo aniversário é de \[P\d+\] e \[P\d+\]: 27\/12/
		],
		['Ideias para trazer de volta os sumidos', ['atencao'], /\[P\d+\]: sem presença/],
		['Como melhorar o saldo do caixa?', ['financeiro'], /Conta da \[P\d+\]: R\$/],
		[
			'Como melhorar o saldo da reunião?',
			['agenda', 'financeiro'],
			/Reunião do \[P\d+\].*Resultado: R\$/
		],
		['Como melhorar o saldo do culto?', ['agenda', 'financeiro'], /Culto do \[P\d+\] neste mês/],
		['Quantos membros temos, e como cuidar deles?', ['pessoas'], /Membros do \[P\d+\]/],
		['Quantos visitantes temos, e como cuidar deles?', ['pessoas'], /Visitante do \[P\d+\]: 0/],
		['Ideia de presente para os aniversariantes', ['aniversarios'], /27\/12, domingo: \[P\d+\]/],
		['Ideias para o feriado', ['feriados'], /^Sexta-feira, 25\/12: Natal, feriado nacional\.$/],
		['Me ajuda a planejar os feriados', ['feriados'], /^Próximos feriados:\n.*Véspera do Natal/]
	];
	for (const [pergunta, assuntos, tem] of PERGUNTAS) {
		it(pergunta, async () => {
			const { d } = await dados('lider', pergunta);
			expect(d!.topicos).toEqual(assuntos);
			expect(d!.texto).toMatch(tem);
			expect(d!.texto).not.toMatch(NOMES);
			expect(d!.texto).not.toMatch(/Acácias|98888/);
		});
	}

	it('a própria frequência e a categoria também passam pela troca', async () => {
		const { d } = await dados('fulano', 'Como melhorar a minha frequência?');
		expect(d!.texto).toMatch(/Café com o \[P\d+\]/);
		expect(d!.texto).not.toMatch(NOMES);
	});

	it('a própria escala também', async () => {
		const { d } = await dados('zuleica', 'Como me preparar para a minha escala?');
		expect(d!.texto).toMatch(/^Você está na escala:\n.*Louvor do \[P\d+\] em PG na casa do \[P/);
		expect(d!.texto).not.toMatch(NOMES);
	});
});

describe('o resto', () => {
	it('quem pergunta é "você"', async () => {
		const { d } = await dados('zuleica', 'Me ajuda a organizar as minhas tarefas');
		expect(d!.texto).toMatch(/^Você tem 1 tarefa aberta/);
	});

	it('sem permissão: diz isso, sem dado nenhum', async () => {
		const { d } = await dados('fulano', 'Como melhorar o saldo do caixa?');
		expect(d!.semPermissao).toEqual(['financeiro']);
		expect(d!.texto).toMatch(/não tem permissão/);
		expect(d!.texto).not.toContain('123');
	});

	it('pergunta sem assunto da equipe não leva nada', async () => {
		expect((await dados('lider', 'O que a Bíblia diz sobre ansiedade?')).d).toBeNull();
	});

	it('para a pessoa ler: os nomes de adulto e o endereço; o de menor, não', async () => {
		const { d } = await dados('lider', 'Me ajuda a priorizar as tarefas', false);
		expect(d!.texto).toContain('Buscar o Davi na rodoviária: Zuleica');
		const escalaDoPg = (await dados('lider', 'Me ajuda com a escala do próximo PG?', false)).d!;
		expect(escalaDoPg.texto).toContain('Rua das Acácias, 100 (casa do Ciclano)');
		expect(escalaDoPg.texto).toMatch(/participante P\d+/);
		expect(escalaDoPg.texto).not.toMatch(/tom[ée]|vilela/i);
	});

	it('os botões têm o nome que a pessoa vê', async () => {
		const { d } = await dados('lider', 'Me ajuda com a escala do próximo PG?');
		expect(d!.atalhos.map((a) => a.rotulo).join()).not.toContain('[P');
		expect(d!.atalhos).toContainEqual({ rotulo: 'Ver escalas', href: '/responsabilidades' });
	});
});

describe('a resposta pronta, com nome de gente no título', () => {
	it('"onde" e "quando" perguntam do encontro, não da pessoa', async () => {
		for (const q of ['Onde é o PG do Fulano?', 'Que horas é o PG na casa do Fulano?']) {
			expect((await direto('lider', q))!.texto).toMatch(
				/^PG na casa do Fulano: sábado, 26\/12, às 19h30\./
			);
		}
		expect((await direto('lider', 'O Fulano vai no PG?'))!.texto).toContain(
			'Fulano Dutra disse que vai.'
		);
		// Nenhum PG tem o nome dele: o app não sabe qual é.
		expect(await direto('lider', 'Onde é o PG da Beltrana?')).toBeNull();
	});

	it('o próximo e o último: os dois', async () => {
		const r = (await direto('lider', 'Quando é o próximo PG e quando foi o último?'))!;
		expect(r.texto).toMatch(/^PG na casa do Fulano: [^]*\n\nPG do participante P\d+: /);
		expect(r.atalhos.map((a) => a.rotulo)).toEqual([
			'Abrir PG na casa do Fulano',
			expect.stringMatching(/^Abrir PG do participante P\d+$/)
		]);
	});

	it('o nome de menor nunca aparece', async () => {
		const PERGUNTAS: Array<[pergunta: string, tem: RegExp]> = [
			['Qual foi o último PG?', /Local: Casa do participante P\d+/],
			['Quando vai ser o bazar?', /^Bazar do participante P\d+ já aconteceu/],
			['Quando é a vigília?', /^Vigília do participante P\d+: domingo/],
			['Quem são os visitantes?', /^Visitante do participante P\d+: ninguém\.$/],
			['Quem são os membros?', /^Membros do participante P\d+ \(6\): .* Mais 1 menor de idade/],
			['A Beltrana vai no PG?', /você respondeu "Só se o participante P\d+ for"\./i],
			['Quem vai no PG?', /Só se o participante P\d+ for \(2\): você e participante P\d+\./],
			['Quem está na escala do PG?', /• Louvor do participante P\d+: participante P\d+/]
		];
		for (const [q, tem] of PERGUNTAS) {
			const r = (await direto('lider', q))!;
			expect([q, r.texto]).toEqual([q, expect.stringMatching(tem)]);
			expect([q, `${r.texto} ${r.atalhos.map((a) => a.rotulo).join()}`]).toEqual([
				q,
				expect.not.stringMatching(/tom[ée]|vilela/i)
			]);
		}
	});
});
