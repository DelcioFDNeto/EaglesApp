/**
 * Respostas diretas do assistente: a pergunta sobre a equipe é respondida pelo banco, com as
 * mesmas regras das telas, sem modelo de linguagem. O relógio é quarta, 23/12/2026, meio-dia em
 * Brasília.
 */
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { cenario, em } from './helpers/equipe';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { proporAcao } from '../../src/lib/server/ia/acoes';
import { responderDireto, type RespostaDireta } from '../../src/lib/server/ia/direto';
import { encontroDaPagina } from '../../src/lib/server/ia/direto/encontros';
import { nomesConhecidos } from '../../src/lib/server/ia/nomes-conhecidos';
import { Pseudonimos } from '../../src/lib/server/ia/pseudonimos';
import { loadActor } from '../../src/lib/server/policy/actor';
import { sugestoesDaTela } from '../../src/lib/assistente/na-tela';
import { itensNavegacao } from '../../src/lib/navegacao';
import { salvarConfigContribuicao } from '../../src/lib/server/financeiro/config-contribuicao';
import {
	contributionRule,
	escala,
	event,
	eventAudience,
	eventRegistration,
	eventType,
	financeAccount,
	financeCategory,
	financeContributor,
	financeTransaction,
	group,
	groupMember,
	person,
	personProfile,
	presence,
	responsabilidade,
	tarefa
} from '../../src/lib/server/db/schema';

const AGORA = new Date('2026-12-23T15:00:00Z');

let ctx: BancoDeTeste;
const { id, ev, criarEvento, pessoa } = cenario(() => ctx);

type Aberto = { evento: string; perguntas: number } | null;

async function preparar(quem: string, aberto: Aberto) {
	const actor = (await loadActor(ctx.db, id[quem]!))!;
	const equipe = await nomesConhecidos(ctx.db, ctx.teamId);
	const p = new Pseudonimos();
	p.conhecer(equipe);
	const encontro = aberto && (await encontroDaPagina(ctx.db, actor, ev[aberto.evento]!));
	const pagina = encontro && { encontro, perguntas: aberto.perguntas };
	return { actor, opcoes: { agora: new Date(), p, equipe, pagina } };
}
async function perguntar(
	quem: string,
	textos: string[],
	aberto: Aberto = null
): Promise<RespostaDireta | null> {
	const { actor, opcoes } = await preparar(quem, aberto);
	return responderDireto(ctx.db, actor, textos, opcoes);
}
const pergunta = (quem: string, ...textos: string[]) => perguntar(quem, textos);
/** O texto da resposta; falha se a pergunta ficou aberta. */
async function texto(quem: string, ...textos: string[]): Promise<string> {
	const r = await pergunta(quem, ...textos);
	if (!r) throw new Error(`"${textos.at(-1)}" ficou sem resposta direta`);
	return r.texto;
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

	const [norte, sul] = await db
		.insert(group)
		.values([
			{ teamId, name: 'PG Norte', slug: 'pg-norte' },
			{ teamId, name: 'PG Sul', slug: 'pg-sul' }
		])
		.returning({ id: group.id });

	await pessoa('lider', 'Beltrana Lima', 'lider', { escopo: 'global', nascimento: '1990-03-02' });
	await pessoa('conselheiro', 'Beltrano Reis', 'conselheiro', {
		escopo: { grupo: norte!.id },
		nascimento: '1988-07-09',
		grupo: norte!.id
	});
	await pessoa('fulano', 'Fulano de Tal', 'membro', {
		nascimento: '1999-12-27',
		grupo: norte!.id
	});
	await pessoa('ciclano', 'Ciclano Souza', 'membro', { nascimento: '2000-01-10' });
	await pessoa('menor', 'Pedrinho Alves', 'membro', { nascimento: '2010-12-30' });
	await pessoa('visita', 'Visitante de Teste', 'visitante', {
		nascimento: '1995-05-05',
		estagio: 'visitante'
	});

	const tipos = await db
		.insert(eventType)
		.values([
			{ teamId, name: 'PG (Pequeno Grupo)', slug: 'pg' },
			{ teamId, name: 'Culto', slug: 'culto' },
			{ teamId, name: 'Retiro', slug: 'retiro' },
			{ teamId, name: 'Evento especial', slug: 'especial' }
		])
		.returning({ id: eventType.id });
	const [pg, culto, retiro, especial] = tipos.map((t) => t.id) as [string, string, string, string];

	// O que vem
	await criarEvento('culto', {
		title: 'Culto de Natal',
		eventTypeId: culto,
		startsAt: em('2026-12-24', '19:00')
	});
	await criarEvento('pg', {
		title: 'PG da Semana',
		eventTypeId: pg,
		startsAt: em('2026-12-26'),
		location: 'Rua das Acácias, 100 - Centro (Casa do Fulano)',
		responsiblePersonId: id.lider
	});
	await criarEvento('cancelado', {
		title: 'Culto cancelado',
		eventTypeId: culto,
		startsAt: em('2026-12-27'),
		status: 'cancelled',
		cancelledAt: AGORA,
		cancelledByPersonId: id.lider
	});
	await criarEvento('norte', {
		title: 'Noite de jogos',
		eventTypeId: especial,
		startsAt: em('2026-12-29'),
		groupId: norte!.id,
		audienceScope: 'groups'
	});
	await db.insert(eventAudience).values({ eventId: ev.norte!, groupId: norte!.id });
	await criarEvento('retiro', {
		title: 'Retiro de Carnaval',
		eventTypeId: retiro,
		startsAt: em('2027-02-06', '09:00')
	});

	// O que passou, com chamada
	await criarEvento('pgPassado', {
		title: 'PG de dezembro',
		eventTypeId: pg,
		startsAt: em('2026-12-18')
	});
	await criarEvento('pgAntigo', {
		title: 'PG de novembro',
		eventTypeId: pg,
		startsAt: em('2026-11-20')
	});
	await criarEvento('bazar', {
		title: 'Bazar da águia',
		eventTypeId: especial,
		startsAt: em('2026-12-05', '15:00')
	});
	await db.insert(presence).values([
		{ eventId: ev.pgPassado!, personId: id.fulano!, status: 'present' },
		{ eventId: ev.pgPassado!, personId: id.menor!, status: 'late' },
		{ eventId: ev.pgPassado!, personId: id.ciclano!, status: 'absent' },
		{ eventId: ev.pgAntigo!, personId: id.fulano!, status: 'present' },
		{ eventId: ev.pgAntigo!, personId: id.ciclano!, status: 'present' }
	]);

	// Escala
	const funcoes = await db
		.insert(responsabilidade)
		.values([
			{ teamId, nome: 'Louvor', ordem: 1 },
			{ teamId, nome: 'Recepção', ordem: 2 },
			{ teamId, nome: 'Mensagem', ordem: 3 },
			{ teamId, nome: 'Divisão das comidas', ordem: 4, tipoEventoId: pg },
			{ teamId, nome: 'Dinâmica', ordem: 5, tipoEventoId: pg }
		])
		.returning({ id: responsabilidade.id });
	const [louvor, recepcao, mensagem, comidas] = funcoes.map((f) => f.id);
	await db.insert(escala).values([
		{
			eventId: ev.culto!,
			responsabilidadeId: louvor!,
			personId: id.fulano,
			resposta: 'posso',
			ordem: 1
		},
		{ eventId: ev.culto!, responsabilidadeId: recepcao!, personId: id.ciclano, ordem: 2 },
		{ eventId: ev.culto!, responsabilidadeId: mensagem!, nomeLivre: 'Pastor Convidado', ordem: 3 },
		{ eventId: ev.pg!, responsabilidadeId: comidas!, personId: id.menor, ordem: 1 },
		{
			eventId: ev.pg!,
			responsabilidadeId: louvor!,
			personId: id.ciclano,
			resposta: 'nao_posso',
			motivoResposta: 'Segredo da família',
			ordem: 2
		}
	]);

	// Presenças confirmadas
	await db.insert(eventRegistration).values([
		{ eventId: ev.pg!, personId: id.fulano!, option: 'confirmado' },
		{ eventId: ev.pg!, personId: id.menor!, option: 'convidado', guests: 2 },
		{ eventId: ev.pg!, personId: id.ciclano!, option: 'nao_vou' }
	]);

	// Tarefas
	await db.insert(tarefa).values([
		{
			teamId,
			titulo: 'Comprar gelo',
			prazo: '2026-12-20',
			responsavelPersonId: id.fulano,
			criadoPorPersonId: id.lider!
		},
		{
			teamId,
			titulo: 'Reservar o salão',
			prazo: '2026-12-28',
			responsavelPersonId: id.lider,
			criadoPorPersonId: id.lider!
		},
		{
			teamId,
			titulo: 'Ligar para o Pedrinho',
			responsavelPersonId: id.ciclano,
			criadoPorPersonId: id.lider!
		},
		{
			teamId,
			titulo: 'Já feita',
			status: 'concluida',
			responsavelPersonId: id.fulano,
			criadoPorPersonId: id.lider!
		}
	]);

	// Dinheiro
	const [conta] = await db
		.insert(financeAccount)
		.values({ teamId, name: 'Conta', kind: 'banco' })
		.returning({ id: financeAccount.id });
	const categorias = await db
		.insert(financeCategory)
		.values([
			{
				teamId,
				name: 'Saldo inicial',
				slug: 'saldo-inicial',
				kind: 'entrada',
				systemKind: 'saldo_inicial'
			},
			{ teamId, name: 'Ofertas e doações', slug: 'ofertas', kind: 'entrada' },
			{ teamId, name: 'Lanches e alimentação', slug: 'lanches', kind: 'saida' },
			{ teamId, name: 'Contribuições', slug: 'contribuicoes', kind: 'entrada' }
		])
		.returning({ id: financeCategory.id });
	const [inicial, ofertas, lanches, contribuicoes] = categorias.map((c) => c.id) as string[];
	const lancar = (d: Partial<typeof financeTransaction.$inferInsert>) => ({
		teamId,
		accountId: conta!.id,
		categoryId: ofertas!,
		kind: 'entrada',
		amountCents: 0,
		occurredAt: em('2026-12-10'),
		description: 'Lançamento',
		responsiblePersonId: id.lider!,
		...d
	});
	await db.insert(financeTransaction).values([
		lancar({ categoryId: inicial, amountCents: 50_000, occurredAt: em('2026-01-05') }),
		lancar({ amountCents: 10_000, occurredAt: em('2026-11-20') }),
		lancar({ amountCents: 20_000, eventId: ev.bazar }),
		lancar({ categoryId: lanches, kind: 'saida', amountCents: 3_000, eventId: ev.bazar }),
		lancar({ categoryId: lanches, kind: 'saida', amountCents: 1_500 }),
		lancar({
			categoryId: contribuicoes,
			amountCents: 2_000,
			personId: id.fulano,
			referenceMonth: '2026-12'
		})
	]);
	await salvarConfigContribuicao(
		db,
		teamId,
		{ categoriaId: contribuicoes!, inicio: '2026-11' },
		id.lider!
	);
	await db.insert(contributionRule).values({
		teamId,
		categoryId: contribuicoes!,
		roleKey: null,
		minAmountCents: 2_000,
		period: 'mensal'
	});
	await db.insert(financeContributor).values([
		{ teamId, personId: id.fulano!, categoryId: contribuicoes!, startMonth: '2026-12' },
		{ teamId, personId: id.ciclano!, categoryId: contribuicoes!, startMonth: '2026-11' }
	]);
	void sul;
}, 60_000);

afterAll(async () => {
	vi.useRealTimers();
	setTestDatabase(null);
	await ctx?.fechar();
});

describe('feriados', () => {
	const verDia = (dia: string) => ({ rotulo: 'Ver no calendário', href: `/eventos?dia=${dia}` });
	const em25 = 'sexta-feira, 25/12: Natal';

	it('o próximo, quanto falta e o ponto facultativo que vem antes', async () => {
		const r = (await pergunta('fulano', 'Quando é o próximo feriado?'))!;
		expect(r.texto).toBe(
			[
				`O próximo feriado nacional é ${em25}. Faltam 2 dias.`,
				'Antes dele:',
				'• amanhã, quinta-feira, 24/12: Véspera do Natal, ponto facultativo a partir das 13h'
			].join('\n')
		);
		expect(r).toMatchObject({ topicos: ['feriados'], atalhos: [verDia('2026-12-25')] });
		expect(await texto('fulano', 'Quando foi o último feriado?')).toBe(
			'O último feriado nacional foi sexta-feira, 20/11: Dia Nacional de Zumbi e da Consciência Negra.'
		);
		expect(await texto('fulano', 'Qual o próximo ponto facultativo?')).toBe(
			'O próximo ponto facultativo é amanhã, quinta-feira, 24/12: Véspera do Natal, ponto facultativo a partir das 13h.'
		);
	});

	it('no dia do feriado, diz o de hoje e o que vem depois', async () => {
		vi.setSystemTime(new Date('2026-12-25T15:00:00Z'));
		try {
			expect(await texto('fulano', 'Quando é o próximo feriado?')).toBe(
				[
					'Hoje é feriado nacional: Natal. O próximo é sexta-feira, 01/01/2027: Confraternização Universal. Faltam 7 dias.',
					'Antes dele:',
					'• quinta-feira, 31/12: Véspera do Ano Novo, ponto facultativo a partir das 13h'
				].join('\n')
			);
			expect(await texto('fulano', 'Hoje é feriado?')).toBe(
				'Hoje, sexta-feira, 25/12: Natal, feriado nacional.'
			);
		} finally {
			vi.setSystemTime(AGORA);
		}
	});

	it('os do mês, os do ano e quantos são', async () => {
		const abril = (await pergunta('fulano', 'Tem feriado em abril?'))!;
		expect(abril.texto).toBe(
			'Feriados em abril:\n• quarta-feira, 21/04/2027: Tiradentes, feriado nacional'
		);
		expect(abril.atalhos).toEqual([verDia('2027-04-21')]);
		const ano = (await texto('fulano', 'Quantos feriados tem em 2027?')).split('\n');
		expect(ano).toHaveLength(18);
		expect(ano[0]).toBe('Em 2027, 10 feriados nacionais e 7 pontos facultativos:');
		expect(ano[2]).toBe('• segunda-feira, 08/02/2027: Carnaval, ponto facultativo previsto');
		expect(await texto('fulano', 'Quantos feriados faltam este ano?')).toMatch(
			/^De hoje até 31\/12, 1 feriado nacional e 2 pontos facultativos:\n• amanhã, /
		);
		const facultativos = await texto('fulano', 'Quais são os pontos facultativos de 2027?');
		expect(facultativos).toMatch(/^Pontos facultativos em 2027:\n/);
		expect(facultativos).not.toContain('feriado nacional');
		const proximos = await texto('fulano', 'Quais são os próximos feriados?');
		expect(proximos).toMatch(/^Próximos feriados:\n• amanhã, .*\n• sexta-feira, 25\/12: Natal/);
	});

	it('um dia: o nome do feriado, ou que não é, e que os da cidade não estão no app', async () => {
		expect(await texto('fulano', 'Dia 21/4 é feriado?')).toBe(
			'Quarta-feira, 21/04/2027: Tiradentes, feriado nacional.'
		);
		expect(await texto('fulano', 'Segunda é feriado?')).toBe(
			`Segunda-feira, 28/12, não é feriado nacional nem ponto facultativo. O próximo feriado nacional é ${em25}. Faltam 2 dias.\nOs feriados do estado e da cidade não estão no app.`
		);
		expect(await texto('fulano', 'Tem feriado em agosto?')).toBe(
			`Nenhum feriado nacional nem ponto facultativo em agosto. O próximo feriado nacional é ${em25}. Faltam 2 dias.\nOs feriados do estado e da cidade não estão no app.`
		);
		expect(await texto('fulano', 'Tem feriado municipal em maio?')).toBe(
			'O calendário do app tem os feriados nacionais e os pontos facultativos do governo federal. Os do estado e da cidade, não.'
		);
	});

	it('pelo nome, e o encontro com esse nome', async () => {
		const natal = (await pergunta('fulano', 'Quando é o Natal?'))!;
		expect(natal.texto).toBe(
			[
				'Natal, feriado nacional: sexta-feira, 25/12. Faltam 2 dias.',
				'Culto de Natal: amanhã, quinta-feira, 24/12, às 19h.'
			].join('\n')
		);
		expect(natal.atalhos).toEqual([
			verDia('2026-12-25'),
			{ rotulo: 'Abrir encontro', href: `/eventos/${ev.culto}` }
		]);
		expect(await texto('fulano', 'Quando é o Carnaval?')).toBe(
			[
				'Carnaval, ponto facultativo previsto: segunda-feira, 08/02/2027 e terça-feira, 09/02/2027. Faltam 47 dias.',
				'Retiro de Carnaval: sábado, 06/02/2027, às 9h.'
			].join('\n')
		);
		expect(await texto('fulano', 'Quando é a Páscoa?')).toBe(
			[
				'Páscoa: domingo, 28/03/2027. Faltam 95 dias.',
				'Paixão de Cristo, feriado nacional: sexta-feira, 26/03/2027.'
			].join('\n')
		);
		expect(await texto('fulano', 'Quando é o Carnaval?', 'E em 2028?')).toBe(
			'Carnaval, ponto facultativo previsto: segunda-feira, 28/02/2028 e terça-feira, 29/02/2028. Faltam 432 dias.'
		);
		expect(await texto('fulano', 'Quando foi o Carnaval?')).toBe(
			'Carnaval, ponto facultativo: segunda-feira, 16/02 e terça-feira, 17/02.'
		);
	});

	it('não afirma o que o calendário não tem', async () => {
		const de2024 = await texto('fulano', 'Quais foram os feriados de 2024?');
		expect(de2024).toMatch(/^Feriados em 2024:\n/);
		expect(de2024).toMatch(/\nOs pontos facultativos estão no app desde 2025\.$/);
		// 13/02/2024 foi terça de Carnaval.
		expect(await texto('fulano', 'Dia 13/02/2024 foi feriado?')).toBe(
			`Terça-feira, 13/02/2024, não foi feriado nacional. O próximo feriado nacional é ${em25}. Faltam 2 dias.\nOs pontos facultativos estão no app desde 2025.\nOs feriados do estado e da cidade não estão no app.`
		);
		expect(await texto('fulano', 'Quando foi o Carnaval de 2024?')).toBe(
			'Essa data não está no app: ele tem os feriados desde 2003 e os pontos facultativos desde 2025.'
		);
		expect(await texto('fulano', 'Quais foram os feriados de 2001?')).toBe(
			'Essa data não está no app: ele tem os feriados desde 2003 e os pontos facultativos desde 2025.'
		);
	});

	it('"no feriado" diz o dia: os encontros, a escala e quem vai são os dele', async () => {
		expect(await texto('fulano', 'Vai ter PG no feriado?')).toBe(
			'Não encontrei PG marcado na sexta, 25/12 (Natal). O próximo é PG da Semana: sábado, 26/12, às 19h30.'
		);
		expect(await texto('fulano', 'Tem alguma coisa marcada no Carnaval?')).toBe(
			'Encontros de 06/02 a 09/02 (Carnaval):\n• sábado, 06/02/2027, às 9h: Retiro de Carnaval'
		);
	});

	it('quem não vê os encontros recebe a data, sem o botão nem o encontro', async () => {
		const { actor, opcoes } = await preparar('fulano', null);
		const semPapel = { ...actor, assignments: [] };
		const r = await responderDireto(ctx.db, semPapel, ['Quando é o Natal?'], opcoes);
		expect(r).toMatchObject({
			texto: 'Natal, feriado nacional: sexta-feira, 25/12. Faltam 2 dias.',
			atalhos: []
		});
	});

	it('"onde vejo os feriados?" leva à tela Eventos', async () => {
		const r = (await pergunta('fulano', 'Onde vejo os feriados?'))!;
		expect(r.texto).toMatch(/^É na tela Eventos: /);
		expect(r.atalhos).toEqual([{ rotulo: 'Abrir Eventos', href: '/eventos' }]);
	});
});

describe('agenda', () => {
	it('o próximo encontro do tipo pedido: quando, onde, quanto falta e a resposta da pessoa', async () => {
		const r = (await pergunta('conselheiro', 'Quando é o próximo PG?'))!;
		expect(r.texto).toBe(
			[
				'PG da Semana: sábado, 26/12, às 19h30. Faltam 3 dias.',
				'Local: Rua das Acácias, 100 - Centro (Casa do Fulano)',
				'Você ainda não respondeu se vai.'
			].join('\n')
		);
		expect(r.atalhos).toEqual([{ rotulo: 'Responder', href: `/eventos/${ev.pg}` }]);
		expect(r.topicos).toEqual(['agenda']);
		expect(r.semPermissao).toEqual([]);
	});

	it('quem já respondeu vê a própria resposta', async () => {
		const r = (await pergunta('fulano', 'que horas é o PG de sábado?'))!;
		expect(r.texto).toContain('sábado, 26/12, às 19h30');
		expect(r.texto).toContain('Você vai.');
		expect(r.atalhos).toEqual([{ rotulo: 'Abrir encontro', href: `/eventos/${ev.pg}` }]);
	});

	it('sem local informado, diz isso', async () => {
		expect(await texto('fulano', 'onde vai ser o culto?')).toContain(
			'O local ainda não foi informado.'
		);
	});

	it('lista os próximos encontros, sem o cancelado', async () => {
		const t = await texto('lider', 'Quais os próximos encontros?');
		expect(t).toBe(
			[
				'Próximos encontros:',
				'• amanhã, quinta-feira, 24/12, às 19h: Culto de Natal',
				'• sábado, 26/12, às 19h30: PG da Semana',
				'• terça-feira, 29/12, às 19h30: Noite de jogos',
				'• sábado, 06/02/2027, às 9h: Retiro de Carnaval'
			].join('\n')
		);
	});

	it('respeita o período', async () => {
		const t = await texto('lider', 'o que tem na semana que vem?');
		expect(t).toBe('Encontros na semana que vem:\n• terça-feira, 29/12, às 19h30: Noite de jogos');
	});

	it('período vazio aponta o próximo encontro', async () => {
		expect(await texto('lider', 'o que tem amanhã?', 'e em janeiro?')).toBe(
			'Nada marcado em janeiro. O próximo encontro é Culto de Natal: amanhã, quinta-feira, 24/12, às 19h.'
		);
		expect(await texto('lider', 'o que tem amanhã de culto?', 'e em janeiro?')).toBe(
			'Não encontrei culto marcado em janeiro. O próximo é Culto de Natal: amanhã, quinta-feira, 24/12, às 19h.'
		);
	});

	it('cada pessoa vê só os encontros dela', async () => {
		expect(await texto('ciclano', 'agenda da semana que vem')).not.toContain('Noite de jogos');
		expect(await texto('fulano', 'agenda da semana que vem')).toContain('Noite de jogos');
	});

	it('acha pelo título, pelo lugar e pelo subgrupo', async () => {
		expect(await texto('lider', 'quando é o retiro de carnaval?')).toContain(
			'Retiro de Carnaval: sábado, 06/02/2027, às 9h. Faltam 45 dias.'
		);
		expect(await texto('lider', 'quando é a noite de jogos?')).toContain('terça-feira, 29/12');
		expect(await texto('lider', 'quando é o encontro na casa do Fulano?')).toContain(
			'PG da Semana'
		);
	});

	it('o que passou responde com o mais recente', async () => {
		expect(await texto('lider', 'quando foi o último PG?')).toContain(
			'PG de dezembro: sexta-feira, 18/12, às 19h30.'
		);
		expect(await texto('lider', 'quando foi o último PG?')).not.toContain('Faltam');
	});

	it('"como foi o último PG?": quem vê o relatório sabe quantos vieram', async () => {
		expect(await texto('lider', 'como foi o último PG?')).toBe(
			'PG de dezembro: sexta-feira, 18/12, às 19h30.\n2 pessoas vieram.'
		);
		expect(await texto('fulano', 'como foi o último PG?')).toBe(
			'PG de dezembro: sexta-feira, 18/12, às 19h30.'
		);
	});

	it('conta os encontros e diz quem é o responsável', async () => {
		expect(await texto('lider', 'quantos encontros temos este mês?')).toMatch(
			/^5 encontros neste mês:/
		);
		expect(await texto('fulano', 'quem é o responsável pelo PG?')).toBe(
			'Responsável por PG da Semana (sábado, 26/12, às 19h30): Beltrana Lima.'
		);
		expect(await texto('lider', 'quem é o responsável pelo culto?')).toContain(
			'ainda não tem responsável'
		);
	});

	it('tipo sem encontro marcado não inventa: aponta o que há', async () => {
		expect(await texto('ciclano', 'quando é a próxima vigília?')).toBe(
			'Não encontrei vigília marcada. O próximo encontro é Culto de Natal: amanhã, quinta-feira, 24/12, às 19h.'
		);
	});

	it('o encontro existe, mas não quando a pergunta supõe: diz quando é ou foi', async () => {
		expect(await texto('lider', 'quando é o bazar?')).toBe(
			'Bazar da águia já aconteceu: sábado, 05/12, às 15h.'
		);
		expect(await texto('lider', 'quando foi o retiro de carnaval?')).toBe(
			'Retiro de Carnaval ainda não aconteceu: sábado, 06/02/2027, às 9h.'
		);
		expect(await texto('lider', 'tem retiro de carnaval em janeiro?')).toBe(
			'Retiro de Carnaval não é em janeiro: sábado, 06/02/2027, às 9h.'
		);
		expect(await texto('lider', 'quando foi o último retiro?')).toBe(
			'Não encontrei retiro que já tenha acontecido. O próximo é Retiro de Carnaval: sábado, 06/02/2027, às 9h.'
		);
	});

	it('num dia só, a lista mostra a hora', async () => {
		expect(await texto('lider', 'o que tem amanhã?')).toBe(
			'Encontros amanhã:\n• 19h: Culto de Natal'
		);
	});

	it('"PG" é o tipo do encontro; "PG Norte" é o subgrupo', async () => {
		expect(await texto('lider', 'quais os próximos PGs?')).toBe(
			'Próximos encontros:\n• sábado, 26/12, às 19h30: PG da Semana'
		);
		expect(await texto('lider', 'quando é o encontro do PG Norte?')).toContain('Noite de jogos');
	});

	it('título que ninguém conhece fica para a conversa', async () => {
		expect(await pergunta('lider', 'quando é o campeonato de xadrez?')).toBeNull();
	});
});

describe('quem vai', () => {
	it('todos os que veem o encontro sabem quem confirmou; menor aparece como código', async () => {
		const t = await texto('conselheiro', 'quem vai no próximo PG?');
		expect(t).toMatch(/^PG da Semana \(sábado, 26\/12, às 19h30\)/);
		expect(t).toMatch(/Vão \(2, mais 2 convidados\): Fulano de Tal e participante P\d+\./);
		expect(t).toContain('Não vai (1): Ciclano Souza.');
		expect(t).not.toContain('Pedrinho');
		expect(t).not.toContain('Falta responder');
	});

	it('quantos vão, sem os nomes', async () => {
		expect(await texto('lider', 'quantos vão no PG?')).toBe(
			'PG da Semana (sábado, 26/12, às 19h30)\n2 pessoas vão, mais 2 convidados. 1 não vai. Falta a resposta de 2.'
		);
		expect(await texto('fulano', 'quantos vão no PG?')).not.toContain('Falta');
	});

	it('uma pessoa citada, mesmo quando o encontro é na casa dela', async () => {
		expect(await texto('fulano', 'o Ciclano vai no PG?')).toBe(
			'PG da Semana (sábado, 26/12, às 19h30)\nCiclano Souza disse que não vai.'
		);
		expect(await texto('lider', 'o Fulano vai no PG?')).toBe(
			'PG da Semana (sábado, 26/12, às 19h30)\nFulano de Tal disse que vai.'
		);
		expect(await texto('lider', 'o Fulano confirmou no PG?')).toContain('disse que vai');
	});

	it('uma pessoa citada com outra grafia', async () => {
		expect(await texto('fulano', 'o Ciclano Sousa vai no PG?')).toBe(
			'PG da Semana (sábado, 26/12, às 19h30)\nCiclano Souza disse que não vai.'
		);
	});

	it('quem falta responder, só para quem organiza', async () => {
		const t = await texto('lider', 'quem ainda não respondeu o PG?');
		expect(t).toBe(
			'PG da Semana (sábado, 26/12, às 19h30)\nFalta responder (2): você e Beltrano Reis.'
		);
		expect(await texto('lider', 'quem não confirmou presença no PG?')).toContain(
			'Falta responder (2)'
		);
		const membro = (await pergunta('fulano', 'quem ainda não respondeu o PG?'))!;
		expect(membro.semPermissao).toEqual(['confirmacoes']);
		expect(membro.texto).not.toContain('Beltrana');
	});

	it('a própria resposta', async () => {
		expect(await texto('ciclano', 'eu já confirmei no PG?')).toBe(
			'PG da Semana (sábado, 26/12, às 19h30)\nVocê não vai.'
		);
		expect(await texto('lider', 'eu já confirmei no PG?')).toBe(
			'PG da Semana (sábado, 26/12, às 19h30)\nVocê ainda não respondeu se vai.'
		);
	});

	it('depois de falar de uma função, é do encontro dela', async () => {
		expect(await texto('lider', 'quem faz a recepção no PG?', 'quem vai?')).toMatch(
			/^PG da Semana \(sábado, 26\/12, às 19h30\)\nVão \(2/
		);
	});

	it('"quem mais" é "quem"', async () => {
		for (const [mais, igual] of [
			['quem mais vai no PG?', 'quem vai no PG?'],
			['quem mais confirmou no PG?', 'quem confirmou no PG?'],
			['quem mais está na escala do PG?', 'quem está na escala do PG?']
		] as const) {
			expect(await texto('lider', mais), mais).toBe(await texto('lider', igual));
		}
	});

	it('quem não vai', async () => {
		expect(await texto('lider', 'quem não vai no PG?')).toBe(
			'PG da Semana (sábado, 26/12, às 19h30)\nNão vai (1): Ciclano Souza.'
		);
	});
});

describe('escalas', () => {
	it('mostra a escala do encontro como a tela, com o nome digitado e sem a resposta alheia', async () => {
		const t = await texto('fulano', 'quem está na escala do culto?');
		expect(t).toBe(
			[
				'Culto de Natal (amanhã, quinta-feira, 24/12, às 19h):',
				'• Louvor: você',
				'• Recepção: Ciclano Souza',
				'• Mensagem: Pastor Convidado'
			].join('\n')
		);
	});

	it('quem cuida da escala vê quem não respondeu e quem não pode, nunca o motivo', async () => {
		const t = await texto('lider', 'como está a escala da semana?');
		expect(t).toContain('• Recepção: Ciclano Souza (ainda não respondeu)');
		expect(t).toContain('• Louvor: Ciclano Souza (não pode)');
		expect(t).not.toContain('Segredo');
	});

	it('"minhas": só os itens da pessoa, com o que falta responder', async () => {
		const t = await texto('ciclano', 'estou escalado?');
		expect(t).toBe(
			[
				'Você está na escala:',
				'• amanhã, quinta-feira, 24/12, às 19h: Recepção em Culto de Natal (falta dizer se você pode)',
				'• sábado, 26/12, às 19h30: Louvor em PG da Semana (você disse que não pode)'
			].join('\n')
		);
		expect(await texto('lider', 'estou na escala de domingo?')).toBe(
			'Você não está na escala no domingo, 27/12.'
		);
	});

	it('pela função, com o nome dela ou o jeito de falar', async () => {
		expect(await texto('fulano', 'quem vai pregar no culto?')).toBe(
			'Mensagem: Pastor Convidado, em Culto de Natal (amanhã, quinta-feira, 24/12, às 19h).'
		);
		expect(await texto('fulano', 'quem leva a comida no próximo PG?')).toMatch(
			/^Divisão das comidas: participante P\d+, em PG da Semana/
		);
		expect(await texto('fulano', 'quem vai fazer a dinâmica?')).toBe(
			'Ninguém escalado para Dinâmica nos próximos encontros.'
		);
	});

	it('a escala de quem empresta a casa é a dele, não a do encontro', async () => {
		expect(await texto('lider', 'qual a escala do Fulano?')).toBe(
			'Fulano de Tal está na escala:\n• amanhã, quinta-feira, 24/12, às 19h: Louvor em Culto de Natal'
		);
	});

	it('responsável por uma função, sem citar o encontro', async () => {
		expect(await texto('fulano', 'quem é o responsável pelo louvor?')).toBe(
			'Louvor: você, em Culto de Natal (amanhã, quinta-feira, 24/12, às 19h).'
		);
	});

	it('a última vez que a pessoa serviu', async () => {
		expect(await texto('fulano', 'quando foi a última vez que eu servi?')).toBe(
			'Você não aparece na escala até aqui.'
		);
	});

	it('quando a pessoa citada serve', async () => {
		expect(await texto('fulano', 'quando o Ciclano está escalado?')).toContain(
			'• amanhã, quinta-feira, 24/12, às 19h: Recepção em Culto de Natal'
		);
	});

	it('a escala de um encontro só, com as funções ainda sem ninguém', async () => {
		expect(await texto('fulano', 'escala do PG')).toMatch(
			/^PG da Semana \(sábado, 26\/12, às 19h30\):\n• Divisão das comidas: participante P\d+\n• Louvor: Ciclano Souza\n• Dinâmica: ninguém ainda$/
		);
	});

	it('quem ainda não respondeu a escala', async () => {
		expect(await texto('lider', 'quem não respondeu a escala?')).toMatch(
			/^Ainda não responderam:\n• Ciclano Souza: Recepção em Culto de Natal \(amanhã, quinta-feira, 24\/12, às 19h\)\n• participante P\d+: Divisão das comidas em PG da Semana \(sábado, 26\/12, às 19h30\)$/
		);
		expect((await pergunta('fulano', 'quem não respondeu a escala?'))!.semPermissao).toEqual([
			'escalas'
		]);
	});

	it('onde falta gente', async () => {
		expect(await texto('lider', 'falta alguém na escala?')).toContain(
			'• Ciclano Souza: Louvor em PG da Semana (sábado, 26/12, às 19h30), não pode'
		);
	});
});

describe('tarefas', () => {
	it('as da pessoa, com prazo e atraso', async () => {
		const r = (await pergunta('fulano', 'Quais são as minhas tarefas?'))!;
		expect(r.texto).toBe('Você tem 1 tarefa aberta:\n• Comprar gelo (prazo 20/12, atrasada)');
		expect(r.atalhos).toEqual([{ rotulo: 'Ver tarefas', href: '/tarefas' }]);
	});

	it('quem cuida vê todas, com o responsável; nome de menor no título vira código', async () => {
		const t = await texto('lider', 'quais tarefas estão abertas?');
		expect(t).toContain('3 tarefas abertas, 1 atrasada:');
		expect(t).toContain('• Comprar gelo: Fulano de Tal (prazo 20/12, atrasada)');
		expect(t).toContain('• Reservar o salão: você (prazo 28/12)');
		expect(t).toMatch(/• Ligar para o participante P\d+: Ciclano Souza/);
		expect(t).not.toContain('Já feita');
	});

	it('atrasadas, por período e por pessoa', async () => {
		expect(await texto('lider', 'o que está atrasado?')).toBe(
			'1 tarefa atrasada:\n• Comprar gelo: Fulano de Tal (prazo 20/12, atrasada)'
		);
		expect(await texto('lider', 'o que vence na semana que vem?')).toBe(
			'1 tarefa com prazo na semana que vem:\n• Reservar o salão: você (prazo 28/12)'
		);
		expect(await texto('lider', 'quais as tarefas do Ciclano?')).toMatch(
			/^Tarefas de Ciclano Souza \(1\):/
		);
	});

	it('pelo título, mesmo sem dizer que é tarefa', async () => {
		const gelo = '1 tarefa aberta:\n• Comprar gelo: Fulano de Tal (prazo 20/12, atrasada)';
		expect(await texto('lider', 'quem vai comprar o gelo?')).toBe(gelo);
		expect(await texto('lider', 'quem é o responsável por comprar gelo?')).toBe(gelo);
		expect(await texto('lider', 'tarefas do retiro')).toBe('Nenhuma tarefa aberta de retiro.');
		// Um nome só, no título de uma tarefa, não faz da pergunta uma tarefa.
		expect(await pergunta('lider', 'quem foi Pedrinho?')).toBeNull();
	});

	it('o que a própria pessoa precisa fazer', async () => {
		expect(await texto('lider', 'o que eu preciso fazer?')).toMatch(/^Você tem 1 tarefa aberta:/);
	});

	it('sem nenhuma', async () => {
		expect(await texto('conselheiro', 'tenho alguma tarefa atrasada?')).toBe(
			'Você não tem tarefa atrasada.'
		);
	});
});

describe('frequência', () => {
	it('a da pessoa, com o mesmo número do Início', async () => {
		expect(await texto('ciclano', 'como está a minha frequência?')).toBe(
			'Nos últimos 90 dias você veio a 1 de 2 encontros com chamada (50%).'
		);
		expect(await texto('fulano', 'quantas vezes eu faltei?')).toBe(
			'Nos últimos 90 dias você não faltou: veio aos 2 encontros com chamada.'
		);
	});

	it('quem veio e quem faltou, só para quem vê o relatório', async () => {
		const t = await texto('lider', 'quem veio no último PG?');
		expect(t).toMatch(
			/^PG de dezembro \(sexta-feira, 18\/12, às 19h30\): 2 pessoas vieram\.\nFulano de Tal e participante P\d+\.$/
		);
		expect(await texto('lider', 'quem faltou no último PG?')).toContain('Ciclano Souza');
		const membro = (await pergunta('ciclano', 'quem faltou no último PG?'))!;
		expect(membro.semPermissao).toEqual(['frequencia']);
		expect(membro.texto).not.toContain('Fulano');
	});

	it('menor que já saiu da equipe também não aparece pelo nome', async () => {
		const [saiu] = await ctx.db
			.insert(person)
			.values({
				teamId: ctx.teamId,
				fullName: 'Juquinha Prado',
				birthDate: '2010-01-01',
				deletedAt: AGORA
			})
			.returning({ id: person.id });
		await ctx.db
			.insert(presence)
			.values({ eventId: ev.pgAntigo!, personId: saiu!.id, status: 'present' });
		const r = await texto('lider', 'Quem veio no PG de novembro?');
		expect(r).toContain('3 pessoas vieram');
		expect(r).toMatch(/participante P\d+/i);
		expect(r).not.toContain('Juquinha');
		await ctx.db.delete(presence).where(eq(presence.personId, saiu!.id));
	});

	it('dia sem encontro', async () => {
		expect(await texto('lider', 'quem veio ontem?')).toBe('Nenhum encontro com chamada ontem.');
	});

	it('o resumo da equipe', async () => {
		const t = await texto('lider', 'como está a frequência da equipe?');
		expect(t).toMatch(/^PGs nos últimos 90 dias: 2 com chamada, média de 2 presentes/);
	});
});

describe('quem precisa de atenção', () => {
	/** Mais uma pessoa na equipe, que nunca veio. */
	async function comQuemNuncaVeio(desde: Date) {
		await pessoa('sumida', 'Beltrana Souza', 'membro');
		await ctx.db.update(person).set({ createdAt: desde }).where(eq(person.id, id.sumida!));
		onTestFinished(async () => {
			await ctx.db.delete(person).where(eq(person.id, id.sumida!));
		});
	}
	/** A terceira chamada em 60 dias. */
	async function comChamadaNoBazar() {
		await ctx.db
			.insert(presence)
			.values({ eventId: ev.bazar!, personId: id.lider!, status: 'present' });
		onTestFinished(async () => {
			await ctx.db.delete(presence).where(eq(presence.eventId, ev.bazar!));
		});
	}

	it('quem não veio nos últimos 60 dias, para quem pode', async () => {
		await comQuemNuncaVeio(em('2026-01-10'));
		await comChamadaNoBazar();
		const t = await texto('lider', 'quem está sumido?');
		expect(t).toBe('Vale procurar:\n• Beltrana Souza: sem presença em 60 dias');
		// Beltrano também não veio, mas é conselheiro: é quem acompanha.
		expect(t).not.toContain('Beltrano');
		expect(t).not.toContain('Fulano');
		expect((await pergunta('fulano', 'quem está sumido?'))!.semPermissao).toEqual(['atencao']);
	});

	it('com cadastro recente ou poucas chamadas, ainda não dá para dizer que sumiu', async () => {
		const CEDO =
			'Ninguém com sinal de atenção nos últimos 60 dias. Ainda não dá para avaliar 1 pessoa: cadastro recente ou menos de 3 encontros com chamada.';
		await comQuemNuncaVeio(em('2026-01-10'));
		expect(await texto('lider', 'quem está sumido?')).toBe(CEDO);
		await comChamadaNoBazar();
		await ctx.db
			.update(person)
			.set({ createdAt: em('2026-12-01') })
			.where(eq(person.id, id.sumida!));
		expect(await texto('lider', 'quem está sumido?')).toBe(CEDO);
	});

	it('sem nenhuma chamada, não dá para saber', async () => {
		vi.setSystemTime(em('2027-06-01'));
		onTestFinished(() => void vi.setSystemTime(AGORA));
		expect(await texto('lider', 'quem está sumido?')).toBe(
			'Sem chamada nos últimos 60 dias, não dá para saber quem sumiu.'
		);
	});
});

describe('financeiro', () => {
	it('o saldo é o da tela, com o dinheiro de cada conta', async () => {
		const r = (await pergunta('lider', 'Qual o saldo do caixa?'))!;
		// 500,00 + 100,00 + 200,00 - 30,00 - 15,00 + 20,00
		expect(r.texto).toMatch(/^Saldo atual: R\$\s775,00\./);
		expect(r.texto).toMatch(/Neste mês entraram R\$\s220,00 e saíram R\$\s45,00\./);
		expect(r.atalhos).toEqual([{ rotulo: 'Ver financeiro', href: '/financeiro' }]);
	});

	it('por período, por categoria e por encontro', async () => {
		expect(await texto('lider', 'quanto entrou em novembro?')).toMatch(
			/^Em novembro entraram R\$\s100,00\.$/
		);
		expect(await texto('lider', 'quanto gastamos este mês?')).toMatch(
			/^Neste mês saíram R\$\s45,00\.$/
		);
		expect(await texto('lider', 'quanto gastamos com lanche este mês?')).toMatch(
			/^Lanches e alimentação neste mês: R\$\s45,00 em 2 lançamentos\.$/
		);
		expect(await texto('lider', 'quanto arrecadamos no bazar?')).toMatch(
			/^Bazar da águia \(sábado, 05\/12, às 15h\): entraram R\$\s200,00 e saíram R\$\s30,00\. Resultado: R\$\s170,00\.$/
		);
	});

	it('o saldo da equipe no meio de "minhas tarefas" não vira a contribuição da pessoa', async () => {
		const r = (await pergunta('fulano', 'Quais as minhas tarefas e o saldo do caixa?'))!;
		expect(r.texto).toContain('Comprar gelo');
		expect(r.semPermissao).toEqual(['financeiro']);
		expect(await texto('lider', 'Quais as minhas tarefas e o saldo do caixa?')).toMatch(
			/Saldo atual: R\$\s775,00/
		);
	});

	it('sem permissão, nenhum número da equipe aparece', async () => {
		const r = (await pergunta('fulano', 'Qual o saldo do caixa?'))!;
		expect(r.semPermissao).toEqual(['financeiro']);
		expect(r.texto).toMatch(/não tem permissão/);
		expect(r.texto).not.toMatch(/R\$/);
	});

	it('a própria contribuição, para quem vê a sua', async () => {
		expect(await texto('fulano', 'minha contribuição está em dia?')).toBe(
			'Sua contribuição está em dia. Dezembro/2026: R$ 20,00 pagos.'
		);
		expect(await texto('ciclano', 'tô devendo contribuição?')).toBe(
			'Falta a sua contribuição de dezembro/2026: R$ 20,00. Em atraso: novembro/2026.'
		);
		// Como na tela, quem cuida só de um subgrupo também vê a sua.
		expect(await texto('conselheiro', 'estou em dia com a contribuição?')).toBe(
			'Você não está na lista de contribuição mensal.'
		);
	});

	it('recebemos e pagamos são jeitos de dizer entrou e saiu', async () => {
		expect(await texto('lider', 'quanto recebemos de oferta em novembro?')).toMatch(
			/^Ofertas e doações em novembro: R\$\s100,00 em 1 lançamento\.$/
		);
	});

	it('despesas para aprovar, com a função desligada', async () => {
		expect(await texto('lider', 'tem despesa para aprovar?')).toBe(
			'A aprovação de despesas está desligada.'
		);
	});

	it('a contribuição de uma pessoa, só para quem vê tudo', async () => {
		expect(await texto('lider', 'o Fulano já contribuiu?')).toBe(
			'Fulano de Tal contribuiu em dezembro/2026.'
		);
		expect(await texto('lider', 'o Ciclano pagou a contribuição?')).toBe(
			'Falta a contribuição de Ciclano Souza em dezembro/2026. Em atraso: novembro/2026.'
		);
		const membro = (await pergunta('fulano', 'o Ciclano já contribuiu?'))!;
		expect(membro.semPermissao).toEqual(['financeiro']);
		expect(membro.texto).not.toContain('atraso');
	});

	it('quem está devendo, só para quem vê tudo', async () => {
		expect(await texto('lider', 'quem está devendo contribuição?')).toBe(
			'Contribuição em atraso (1): Ciclano Souza.'
		);
		expect((await pergunta('fulano', 'quem está devendo contribuição?'))!.semPermissao).toEqual([
			'financeiro'
		]);
	});
});

describe('pessoas e aniversários', () => {
	it('quem vê só o subgrupo sabe que o número é dele', async () => {
		expect(await texto('conselheiro', 'quantos membros temos?')).toBe(
			'Membro Eagles: 2 pessoas nos seus subgrupos.'
		);
		expect(await texto('conselheiro', 'quais são os membros?')).toBe(
			'Membro Eagles nos seus subgrupos (2): você e Fulano de Tal.'
		);
		expect(await texto('conselheiro', 'quem está sumido?')).toBe(
			'Ninguém dos seus subgrupos com sinal de atenção nos últimos 60 dias.'
		);
	});

	it('quantas pessoas há, por estágio', async () => {
		const t = await texto('lider', 'quantas pessoas tem na equipe?');
		expect(t).toMatch(/^São 6 pessoas:/);
		expect(t).toContain('• Membro Eagles: 5');
		expect(t).toContain('• Visitante: 1');
		expect(await texto('lider', 'quantos visitantes temos?')).toBe('Visitante: 1 pessoa.');
		expect((await pergunta('fulano', 'quantos membros tem na equipe?'))!.semPermissao).toEqual([
			'pessoas'
		]);
	});

	it('aniversariantes: adulto pelo nome, menor só na tela', async () => {
		const r = (await pergunta('fulano', 'quem faz aniversário este mês?'))!;
		expect(r.texto).toBe(
			'Aniversariantes neste mês:\n• 27/12, domingo: você\nE mais 1, na tela Aniversariantes.'
		);
		expect(r.atalhos).toEqual([{ rotulo: 'Ver aniversariantes', href: '/aniversariantes' }]);
		expect(await texto('ciclano', 'quem é o próximo aniversariante?')).toBe(
			'O próximo aniversário é de Fulano de Tal: 27/12, domingo.'
		);
		expect(await texto('fulano', 'quem é o próximo aniversariante?')).toBe(
			'O próximo aniversário é o seu: 27/12, domingo.'
		);
		expect(await texto('ciclano', 'quem faz aniversário na semana que vem?')).toBe(
			'1 pessoa faz aniversário na semana que vem. Veja na tela Aniversariantes.'
		);
		expect(await texto('ciclano', 'quando é o aniversário do Fulano?')).toBe(
			'Fulano de Tal faz aniversário em 27/12, domingo.'
		);
		expect(await texto('ciclano', 'alguém faz aniversário hoje?')).toBe(
			'Ninguém faz aniversário hoje.'
		);
	});

	it('quem nasceu em 29/02 faz aniversário em fevereiro todo ano, como na tela', async () => {
		const nascer = (nascimento: string) =>
			ctx.db.update(person).set({ birthDate: nascimento }).where(eq(person.id, id.ciclano!));
		await nascer('2000-02-29');
		try {
			expect(await texto('fulano', 'quem faz aniversário em fevereiro?')).toBe(
				'Aniversariantes em fevereiro:\n• 29/02: Ciclano Souza'
			);
			expect(await texto('fulano', 'quando é o aniversário do Ciclano?')).toBe(
				'Ciclano Souza faz aniversário em 29/02.'
			);
			vi.setSystemTime('2028-02-01T15:00:00Z');
			expect(await texto('fulano', 'quem faz aniversário este mês?')).toBe(
				'Aniversariantes neste mês:\n• 29/02, terça-feira: Ciclano Souza'
			);
		} finally {
			vi.setSystemTime(AGORA);
			await nascer('2000-01-10');
		}
	});
});

describe('outras', () => {
	it('minha semana junta encontros, escala e tarefas', async () => {
		const t = await texto('fulano', 'como está a minha semana?');
		expect(t).toContain('Culto de Natal');
		expect(t).toContain('Louvor em Culto de Natal');
		expect(t).toContain('Comprar gelo');
	});

	it('data e hora', async () => {
		expect(await texto('fulano', 'que dia é hoje?')).toBe(
			'Hoje é quarta-feira, 23 de dezembro de 2026. São 12h em Brasília.'
		);
	});

	it('onde fica cada coisa no app', async () => {
		const r = (await pergunta('fulano', 'onde vejo os aniversariantes?'))!;
		expect(r.texto).toBe('É na tela Aniversariantes: quem faz aniversário neste mês.');
		expect(r.atalhos).toEqual([{ rotulo: 'Abrir Aniversariantes', href: '/aniversariantes' }]);
		expect((await pergunta('fulano', 'como mudo minha senha?'))!.atalhos).toEqual([
			{ rotulo: 'Abrir Alterar senha', href: '/conta/senha' }
		]);
		// Membro não tem o relatório de frequência no menu: a dele fica no perfil.
		expect((await pergunta('fulano', 'onde vejo minha frequência?'))!.atalhos).toEqual([
			{ rotulo: 'Abrir Meu perfil', href: '/perfil' }
		]);
		// Os emblemas também: a tela deles é de quem entrega.
		for (const [quem, texto, href] of [
			['fulano', 'onde vejo os emblemas?', '/perfil'],
			['lider', 'onde vejo meus emblemas?', '/perfil'],
			['lider', 'onde vejo os emblemas?', '/emblemas']
		] as const) {
			const { atalhos } = (await pergunta(quem, texto))!;
			expect(
				atalhos?.map((a) => a.href),
				`${quem}: ${texto}`
			).toEqual([href]);
		}
	});

	it('duas perguntas numa só', async () => {
		const r = (await pergunta('fulano', 'Quando é o próximo PG e qual o saldo atual?'))!;
		expect(r.texto).toContain('PG da Semana');
		expect(r.texto).toMatch(/não tem permissão/);
		expect(r.semPermissao).toEqual(['financeiro']);
		expect(r.topicos).toEqual(['agenda', 'financeiro']);
	});

	it('continuação fala do encontro de antes', async () => {
		expect(await texto('fulano', 'Quando é o próximo PG?', 'e quem vai?')).toMatch(
			/^PG da Semana .*\nVão \(2/
		);
		expect(await texto('fulano', 'Quando é o culto?', 'e quem está na escala?')).toMatch(
			/^Culto de Natal .*\n• Louvor: você/
		);
	});

	it('três perguntas numa frase, sobre o mesmo encontro', async () => {
		const r = (await pergunta('fulano', 'qual o próximo PG, quem vai e quem está na escala?'))!;
		expect(r.topicos).toEqual(['agenda', 'confirmacoes', 'escalas']);
		expect(r.texto.match(/PG da Semana/g)).toHaveLength(3);
		expect(r.texto).not.toContain('Culto');
	});

	it('"e no PG?" repete a pergunta da função; sem função nele, vale como pergunta nova', async () => {
		expect(await texto('fulano', 'Quem canta no culto?', 'e no PG?')).toBe(
			'Louvor: Ciclano Souza, em PG da Semana (sábado, 26/12, às 19h30).'
		);
		expect(await texto('fulano', 'Quando é a noite de jogos?', 'e o culto?')).toContain(
			'Culto de Natal'
		);
		expect(await texto('fulano', 'Quando é o próximo PG?', 'e a noite de jogos?')).toMatch(
			/^Noite de jogos: terça-feira, 29\/12/
		);
	});

	it('continuar uma pergunta aberta também fica para a conversa', async () => {
		expect(await pergunta('lider', 'Me dá ideias para o culto', 'e no PG?')).toBeNull();
		expect(await pergunta('lider', 'Me dá ideias para o culto', 'no sábado')).toBeNull();
		expect(await pergunta('lider', 'Estou triste', 'e no sábado?')).toBeNull();
		// Uma pergunta inteira, mesmo depois da conversa aberta, é respondida.
		expect(await texto('lider', 'Me dá ideias para o culto', 'e qual o saldo?')).toMatch(/^Saldo/);
	});

	it('dois encontros: cada botão diz qual abre', async () => {
		const r = (await pergunta('lider', 'Quem vai no PG e no culto?'))!;
		expect(r.atalhos).toEqual([
			{ rotulo: 'Abrir PG da Semana', href: `/eventos/${ev.pg}` },
			{ rotulo: 'Abrir Culto de Natal', href: `/eventos/${ev.culto}` }
		]);
	});

	it('continuação curta: "onde?" e "e do Ciclano?"', async () => {
		expect(await texto('fulano', 'Quem vai no PG?', 'onde?')).toContain('Local: Rua das Acácias');
		expect(await texto('fulano', 'minhas escalas', 'e do Ciclano?')).toMatch(
			/^Ciclano Souza está na escala:/
		);
		expect(await pergunta('fulano', 'minhas escalas', 'e sobre o medo?')).toBeNull();
	});

	it('continuação usa a pergunta de antes', async () => {
		expect(await texto('lider', 'estou na escala?', 'e no sábado?')).toBe(
			'Você não está na escala no sábado, 26/12.'
		);
	});

	it.each([
		'O que a Bíblia diz sobre ansiedade?',
		'Me ajuda com uma dinâmica para o PG',
		'Escreve um convite para o culto',
		'O que a Bíblia diz sobre dinheiro?',
		'Como melhorar a minha frequência de oração?',
		'Qual o endereço da igreja?',
		'Quem ora por mim?',
		'Para que serve a escala?',
		'Me escala no louvor',
		'Como funciona a contribuição?',
		'Estou me sentindo afastado',
		'Quem foi o Fulano na Bíblia?'
	])('fica para a conversa, com ou sem permissão: %s', async (q) => {
		expect(await pergunta('lider', q)).toBeNull();
		expect(await pergunta('fulano', q)).toBeNull();
		expect(await pergunta('visita', q)).toBeNull();
	});

	it('visitante vê a agenda e mais nada', async () => {
		expect(await texto('visita', 'quando é o próximo encontro?')).toContain('Culto de Natal');
		expect((await pergunta('visita', 'quem está na escala do culto?'))!.semPermissao).toEqual([
			'escalas'
		]);
		expect((await pergunta('visita', 'quem faz aniversário este mês?'))!.semPermissao).toEqual([
			'aniversarios'
		]);
	});
});

describe('com a página de um encontro aberta', () => {
	/** Todas as perguntas foram feitas nela. */
	async function naPagina(evento: string, quem: string, ...textos: string[]): Promise<string> {
		const r = await perguntar(quem, textos, { evento, perguntas: textos.length });
		if (!r) throw new Error(`"${textos.at(-1)}" ficou sem resposta direta`);
		return r.texto;
	}
	const PG = 'PG da Semana (sábado, 26/12, às 19h30)';

	it('responde dele, mesmo quando há outro antes', async () => {
		expect(await naPagina('pg', 'ciclano', 'Quem vai?')).toMatch(
			/^PG da Semana \(sábado, 26\/12, às 19h30\)\nVão \(2, mais 2 convidados\): Fulano de Tal e participante P\d+\.\nNão vai \(1\): você\.$/
		);
		expect(await naPagina('pg', 'lider', 'Que horas começa?')).toBe(
			[
				'PG da Semana: sábado, 26/12, às 19h30. Faltam 3 dias.',
				'Local: Rua das Acácias, 100 - Centro (Casa do Fulano)',
				'Você ainda não respondeu se vai.'
			].join('\n')
		);
		expect(await naPagina('pg', 'fulano', 'Quem é o responsável?')).toBe(
			`Responsável por ${PG}: Beltrana Lima.`
		);
		expect(await naPagina('pg', 'fulano', 'Quem está na escala?')).toMatch(
			/^PG da Semana \(.*\):\n• Divisão das comidas: participante P\d+\n• Louvor: Ciclano Souza\n• Dinâmica: ninguém ainda$/
		);
		expect(await naPagina('pg', 'ciclano', 'Eu já confirmei?')).toBe(`${PG}\nVocê não vai.`);
		expect(await naPagina('pg', 'fulano', 'Me fala deste encontro')).toContain(
			'PG da Semana: sábado, 26/12'
		);
	});

	it('a pessoa ou a função citada também é dele', async () => {
		expect(await naPagina('pg', 'fulano', 'O Ciclano vai?')).toBe(
			`${PG}\nCiclano Souza disse que não vai.`
		);
		expect(await naPagina('pg', 'fulano', 'Quem vai?', 'E o Ciclano?')).toBe(
			`${PG}\nCiclano Souza disse que não vai.`
		);
		expect(await naPagina('pg', 'fulano', 'Quem canta?')).toBe(`Louvor: Ciclano Souza, em ${PG}.`);
		expect(await texto('fulano', 'Quem canta?')).toContain('Culto de Natal');
		expect(await naPagina('pg', 'fulano', 'O Fulano está na escala?')).toBe(
			`Você não está na escala de ${PG}.`
		);
		expect(await naPagina('pg', 'ciclano', 'Qual a minha função neste encontro?')).toBe(
			'Você está na escala:\n• sábado, 26/12, às 19h30: Louvor em PG da Semana (você disse que não pode)'
		);
		expect(await naPagina('pg', 'fulano', 'Qual a minha função neste encontro?')).toBe(
			`Você não está na escala de ${PG}.`
		);
	});

	it('quem veio, no que já passou', async () => {
		expect(await naPagina('pgAntigo', 'lider', 'Quem veio?')).toBe(
			'PG de novembro (sexta-feira, 20/11, às 19h30): 2 pessoas vieram.\nCiclano Souza e Fulano de Tal.'
		);
		expect(await texto('lider', 'Quem veio?')).toContain('PG de dezembro');
		expect(await naPagina('pgAntigo', 'fulano', 'Quem veio?')).toBe(
			'Quem veio e quem faltou só aparece para quem acompanha a frequência.'
		);
		expect(await naPagina('pgPassado', 'ciclano', 'Eu vim neste encontro?')).toBe(
			'PG de dezembro (sexta-feira, 18/12, às 19h30): você faltou.'
		);
		expect(await naPagina('pg', 'lider', 'Quem veio?')).toBe(`${PG} ainda não aconteceu.`);
		expect(await naPagina('bazar', 'lider', 'Quem faltou?')).toBe(
			'Bazar da águia (sábado, 05/12, às 15h) não teve chamada.'
		);
	});

	it('a pergunta que cita outro é do outro', async () => {
		expect(await naPagina('pg', 'lider', 'Quando é o próximo culto?')).toContain('Culto de Natal');
		expect(await naPagina('pg', 'lider', 'Quem vai no culto?')).toContain('Culto de Natal');
		expect(await naPagina('pg', 'lider', 'Quando é a noite de jogos?')).toContain('Noite de jogos');
		expect(await naPagina('pg', 'lider', 'Quais os próximos encontros?')).toMatch(
			/^Próximos encontros:\n• .*Culto de Natal/
		);
		expect(await naPagina('pg', 'lider', 'Quando é o próximo culto?', 'E quem vai?')).toContain(
			'Culto de Natal'
		);
		expect(
			await naPagina('pg', 'lider', 'Quem vai no próximo culto?', 'E neste encontro?')
		).toContain(PG);
	});

	it('o tipo dito sem "este" só é dele no sentido da pergunta', async () => {
		expect(await naPagina('pgPassado', 'lider', 'Quem vai no PG?')).toContain(PG);
		expect(await naPagina('pgAntigo', 'lider', 'Quem veio no PG?')).toContain('PG de novembro');
		expect(await naPagina('pgPassado', 'lider', 'Quem vai nesse PG?')).toContain('PG de dezembro');
	});

	it('tarefas e dinheiro dele', async () => {
		const [t] = await ctx.db
			.insert(tarefa)
			.values({
				teamId: ctx.teamId,
				titulo: 'Levar as cadeiras',
				eventId: ev.pg,
				responsavelPersonId: id.fulano,
				criadoPorPersonId: id.lider!
			})
			.returning({ id: tarefa.id });
		expect(await naPagina('pg', 'lider', 'Quais as tarefas deste encontro?')).toBe(
			'1 tarefa aberta de PG da Semana:\n• Levar as cadeiras: Fulano de Tal'
		);
		expect(await naPagina('culto', 'lider', 'Tarefas deste encontro')).toBe(
			'Nenhuma tarefa aberta de Culto de Natal.'
		);
		await ctx.db.delete(tarefa).where(eq(tarefa.id, t!.id));

		expect(
			(await naPagina('bazar', 'lider', 'Quanto gastamos neste evento?')).replace(/\u00a0/g, ' ')
		).toBe(
			'Bazar da águia (sábado, 05/12, às 15h): entraram R$ 200,00 e saíram R$ 30,00. Resultado: R$ 170,00.'
		);
		expect(await naPagina('pg', 'lider', 'Quanto deu este evento?')).toContain(
			'não tem nada lançado'
		);
	});

	it('cancelado, diz isso', async () => {
		for (const t of ['Quem vai?', 'Que horas é?', 'Quem está na escala?']) {
			expect(await naPagina('cancelado', 'lider', t)).toBe(
				'Culto cancelado (domingo, 27/12, às 19h30) foi cancelado.'
			);
		}
		expect(await naPagina('cancelado', 'lider', 'Quando é o próximo culto?')).toContain(
			'Culto de Natal'
		);
	});

	it('o que a pessoa não vê não entra na conversa', async () => {
		const pagina = { evento: 'norte', perguntas: 1 };
		expect(await perguntar('ciclano', ['Quem vai?'], pagina)).toBeNull();
		expect((await perguntar('fulano', ['Quem vai?'], pagina))!.texto).toContain('Noite de jogos');
	});

	it('o que foi perguntado antes de abrir a página fica para trás', async () => {
		const textos = ['Quando é o próximo culto?', 'E quem vai?'];
		expect((await perguntar('lider', textos, { evento: 'pg', perguntas: 1 }))!.texto).toContain(PG);
	});
});

describe('sugestões do painel', () => {
	it.each(['lider', 'conselheiro', 'fulano'])(
		'%s: toda sugestão de toda tela tem resposta na hora, dentro do que a pessoa vê',
		async (quem) => {
			const actor = (await loadActor(ctx.db, id[quem]!))!;
			const permissoes = [...new Set(actor.assignments.flatMap((a) => [...a.permissions]))];
			const telas = [...itensNavegacao(permissoes).map((i) => i.href), '/menu'];
			const falhas: string[] = [];
			const pedidos = new Set<string>();
			const tocar = async (tela: string, aberto: Aberto = null) => {
				for (const s of sugestoesDaTela(tela, permissoes)) {
					// Como na conversa: antes de tudo, o que ele preenche.
					const { opcoes } = await preparar(quem, aberto);
					const proposta = await proporAcao(ctx.db, actor, [s], opcoes);
					if (proposta) pedidos.add(`${s}: ${proposta.acao?.tipo ?? proposta.texto}`);
					const r = proposta ? null : await perguntar(quem, [s], aberto);
					if (!proposta && (!r || r.semPermissao.length > 0)) falhas.push(`${tela}: ${s}`);
				}
			};
			for (const tela of telas) await tocar(tela);
			for (const evento of ['pg', 'pgPassado', 'culto']) {
				await tocar(`/eventos/${ev[evento]}`, { evento, perguntas: 1 });
			}
			expect(falhas).toEqual([]);
			expect([...pedidos].sort()).toEqual(
				quem === 'fulano'
					? ['Confirmar minha presença: presenca']
					: [
							'Colocar alguém na escala: escalar',
							'Confirmar minha presença: presenca',
							'Criar uma tarefa: tarefa',
							'Marcar um encontro: encontro'
						]
			);
		}
	);
});
