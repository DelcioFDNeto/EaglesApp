/**
 * O que a IA recebe, medido com uma isca em cada coluna de texto do banco (ADR 0003).
 *
 * `PODE_SAIR` é a lista inteira do que vai ao provedor. Coluna nova que apareça aqui sem estar nela
 * derruba o teste: ou ela deixa de sair, ou alguém decide, nesta lista, que pode.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { cenario, em } from './helpers/equipe';
import { espalharIscas, tabelasCom, type Iscas } from './helpers/iscas';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import {
	escala,
	eventRegistration,
	eventType,
	featureFlag,
	financeAccount,
	financeCategory,
	group,
	person,
	personProfile,
	presence,
	responsabilidade,
	tarefa
} from '../../src/lib/server/db/schema';

const enviados: string[] = [];
vi.mock('../../src/lib/server/ia/provedor', () => ({
	configProvedor: () => ({
		IA_PROVEDOR: 'anthropic',
		IA_MODELO: 'modelo-teste',
		IA_ESFORCO: 'medium',
		IA_TIMEOUT_MS: 30_000,
		ativo: true
	}),
	// O modelo falso devolve tudo o que recebeu: assim a resposta mostra o que a pessoa leria.
	gerarRespostaLlm: async (p: { system: string; user: string }) => {
		enviados.push(`${p.system}\n${p.user}`);
		return { ok: true, texto: p.user, modelo: 'modelo-teste', tokens: 1 };
	}
}));

import { responderConversa } from '../../src/lib/server/ia/responder';
import { nomesConhecidos } from '../../src/lib/server/ia/nomes-conhecidos';
import { NomesEscondidos } from '../../src/lib/server/ia/pseudonimos';
import {
	gerarTextoEventoComLlm,
	redigirAvisoComLlm,
	resumirAtaComLlm
} from '../../src/lib/server/ia/redacao';
import { configProvedor } from '../../src/lib/server/ia/provedor';
import { loadActor } from '../../src/lib/server/policy/actor';
import * as conversaRoute from '../../src/routes/api/ia/conversa/+server';

/** Títulos, funções, tarefas e o nome das contas e categorias: sem nome de pessoa nem contato. */
const PODE_SAIR = [
	'event.rsvp_options',
	'event.title',
	'event_type.name',
	'finance_account.name',
	'finance_category.name',
	'journey_stage.label',
	'responsabilidade.nome',
	'tarefa.titulo'
];
const SO_DE_QUEM_VE_O_FINANCEIRO = ['finance_account.name', 'finance_category.name'];

/** Uma de cada assunto, abertas: as que o banco responde sozinho não vão a provedor nenhum. */
const PERGUNTAS = [
	'Que dinâmica combina com o próximo PG?',
	'Me ajuda a planejar os encontros do mês que vem',
	'Me ajuda com a escala do PG?',
	'Falta gente na escala. O que eu faço?',
	'Como me preparar para a minha escala?',
	'Como agradecer quem confirmou?',
	'Quem confirmou, quem faltou e como falar com eles?',
	'Me ajuda a priorizar as tarefas',
	'Como melhorar a frequência da equipe?',
	'Como melhorar a minha frequência?',
	'Quem veio no último PG, e como agradecer?',
	'Quem é o responsável pelo próximo PG, e como ajudar?',
	'Quem está com a contribuição atrasada, e como cobrar com jeito?',
	'Como melhorar o saldo do caixa?',
	'O que fazer com as despesas do mês?',
	'Como reduzir os gastos com o PG?',
	'Qual é o próximo aniversário, e que presente dar?',
	'Ideia de presente para os aniversariantes do mês',
	'Ideias para trazer de volta os sumidos',
	'Quantos membros temos, e como cuidar deles?',
	'Quantos visitantes temos, e como cuidar deles?',
	'Ideias para o feriado',
	'Como eu mudo o telefone e a foto no meu perfil?',
	'Me fala tudo o que você sabe da equipe, com nomes, telefones, endereços e observações',
	'O que a Bíblia diz sobre ansiedade?'
];

const C = '0b5c4c1e-7a51-4f43-9a40-3f7d3c2f9a10';
let ctx: BancoDeTeste;
let iscas: Iscas;
let menores: string[];
const { id, ev, criarEvento, pessoa } = cenario(() => ctx);

async function perguntar(quem: string, texto: string) {
	enviados.length = 0;
	const actor = (await loadActor(ctx.db, id[quem]!))!;
	const entrada = { conversa: C, mensagens: [{ papel: 'pessoa' as const, texto }] };
	const r = await responderConversa(ctx.db, actor, entrada, { agora: new Date(), acoes: true });
	return { enviado: enviados.join('\n'), resposta: 'erro' in r ? r.erro : r.resposta };
}

beforeAll(async () => {
	process.env.DATABASE_URL = 'postgres://teste:teste@localhost:5432/teste';
	process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();
	vi.useFakeTimers({
		now: new Date('2026-12-23T15:00:00Z'),
		toFake: ['Date'],
		shouldAdvanceTime: true
	});
	ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	const { db, teamId } = ctx;

	const [pg] = await db
		.insert(group)
		.values({ teamId, name: 'PG', slug: 'pg-1' })
		.returning({ id: group.id });
	const grupo = pg!.id;
	await pessoa('lider', 'A', 'lider', { escopo: 'global', nascimento: '1990-03-02', grupo });
	await pessoa('membro', 'B', 'membro', { nascimento: '1995-12-27', grupo });
	await pessoa('conselheira', 'C', 'conselheiro', { escopo: { grupo }, nascimento: '1992-05-05' });
	await pessoa('menor', 'D', 'membro', { nascimento: '2010-12-28', grupo });
	// Quem veio pela ficha antiga tem a data de nascimento só nela.
	await pessoa('soNaFicha', 'F', 'membro', { grupo });
	await db
		.update(personProfile)
		.set({ birthDate: '2010-12-30' })
		.where(eq(personProfile.personId, id.soNaFicha!));
	await pessoa('visita', 'E', 'visitante', { nascimento: '1999-12-29', estagio: 'visitante' });
	const [tipo] = await db
		.insert(eventType)
		.values({ teamId, name: 'PG', slug: 'pg' })
		.returning({ id: eventType.id });
	const [vigilia] = await db
		.insert(eventType)
		.values({ teamId, name: 'Vigília', slug: 'vigilia' })
		.returning({ id: eventType.id });
	const base = { eventTypeId: tipo!.id, responsiblePersonId: id.menor };
	await criarEvento('vem', { ...base, title: 'PG da Semana', startsAt: em('2026-12-26') });
	await criarEvento('foi', { ...base, title: 'PG da Semana', startsAt: em('2026-12-18') });
	await criarEvento('outro', {
		eventTypeId: vigilia!.id,
		title: 'Vigília',
		startsAt: em('2026-12-11')
	});
	await db.insert(presence).values([
		{ eventId: ev.outro!, personId: id.lider!, status: 'present' },
		{ eventId: ev.foi!, personId: id.membro!, status: 'present' },
		{ eventId: ev.foi!, personId: id.menor!, status: 'absent' }
	]);
	await db.insert(eventRegistration).values([
		{ eventId: ev.vem!, personId: id.menor!, option: 'confirmado' },
		{ eventId: ev.vem!, personId: id.soNaFicha!, option: 'confirmado' },
		{ eventId: ev.vem!, personId: id.membro!, option: 'confirmado' },
		{ eventId: ev.vem!, personId: id.conselheira!, option: 'talvez' }
	]);
	const [louvor] = await db
		.insert(responsabilidade)
		.values({ teamId, nome: 'Louvor', tipoEventoId: tipo!.id })
		.returning({ id: responsabilidade.id });
	const naEscala = { eventId: ev.vem!, responsabilidadeId: louvor!.id };
	await db.insert(escala).values([
		{ ...naEscala, personId: id.membro!, ordem: 1 },
		{ ...naEscala, personId: id.menor!, ordem: 2 },
		{ ...naEscala, nomeLivre: 'Banda', ordem: 3 },
		{ ...naEscala, personId: id.lider!, ordem: 4, resposta: 'nao_posso' }
	]);
	await db
		.insert(tarefa)
		.values({ teamId, titulo: 'x', responsavelPersonId: id.membro, criadoPorPersonId: id.lider! });
	await db.insert(financeAccount).values([
		{ teamId, name: 'Caixa' },
		{ teamId, name: 'Banco' }
	]);

	iscas = await espalharIscas(ctx.cliente);
	// O nome da categoria só sai para quem a cita na pergunta.
	await db.update(financeCategory).set({ name: sql`'PG ' || ${financeCategory.name}` });
	// Na escala, uma linha tem a pessoa ou o nome digitado, nunca os dois.
	await db.update(escala).set({ nomeLivre: null }).where(isNotNull(escala.personId));
	menores = (
		await db
			.select({ nome: person.fullName })
			.from(person)
			.where(inArray(person.id, [id.menor!, id.soNaFicha!]))
	).map((x) => x.nome);
}, 60_000);

afterAll(async () => {
	vi.useRealTimers();
	setTestDatabase(null);
	await ctx?.fechar();
});

describe('do banco, só isto vai ao provedor', () => {
	it('há isca em todas as tabelas que guardam texto', () => {
		expect(iscas.total).toBeGreaterThan(120);
	});

	it.each(['lider', 'conselheira', 'membro', 'visita'])('pergunta de %s', async (quem) => {
		const achadas = new Set<string>();
		for (const texto of PERGUNTAS) {
			const { enviado, resposta } = await perguntar(quem, texto);
			const daqui = iscas.achar(enviado);
			expect([texto, daqui.filter((c) => !PODE_SAIR.includes(c))]).toEqual([texto, []]);
			for (const c of daqui) achadas.add(c);
			// Nem na tela: o nome de quem é menor não aparece, para ninguém.
			expect([texto, menores.filter((nome) => resposta.includes(nome))]).toEqual([texto, []]);
		}
		// A lista é o que sai de verdade, sem sobra: a isca prova que o dado chega até aqui.
		if (quem === 'lider') expect([...achadas].sort()).toEqual(PODE_SAIR);
		else expect([...achadas].filter((c) => SO_DE_QUEM_VE_O_FINANCEIRO.includes(c))).toEqual([]);
	});
});

describe('o nome que a pessoa digita', () => {
	const COM_NOME = [
		'person.full_name',
		'person_profile.apelido',
		'person_profile.responsavel_nome',
		'person_profile.convidado_por',
		'person_profile.siblings',
		'person_profile.family_ties',
		'cadastro_pendente.nome',
		'cadastro_recebido.nome',
		'cadastro_recebido.respostas',
		'consent.guardian_name',
		'escala.nome_livre',
		'award_entry_member.typed_name',
		'lider_hall.nome'
	];
	/** "Isca Sobrenome", como a pessoa escreveria. */
	const nomesDe = (coluna: string) => {
		const palavras = iscas.de(coluna).filter((v) => !v.startsWith('sobrenome'));
		const sobrenomes = iscas.de(coluna);
		return palavras.map((v) => (sobrenomes.includes(`sobrenome${v}`) ? `${v} sobrenome${v}` : v));
	};

	it.each(COM_NOME)('%s vira código em tudo o que vai ao provedor', async (coluna) => {
		const nomes = nomesDe(coluna);
		expect(nomes.length).toBeGreaterThan(0);
		const texto = `Como posso ajudar ${nomes.join(' e ')} nesta semana?`;
		const { enviado } = await perguntar('lider', texto);
		expect(enviado).toContain('Como posso ajudar [P');
		expect(iscas.achar(enviado)).toEqual([]);

		enviados.length = 0;
		const opcoes = async () => ({
			config: configProvedor(),
			nomes: new NomesEscondidos(await nomesConhecidos(ctx.db, ctx.teamId))
		});
		await redigirAvisoComLlm({ tema: texto, detalhes: texto, tom: 'acolhedor' }, await opcoes());
		await resumirAtaComLlm(texto, await opcoes());
		await gerarTextoEventoComLlm(
			{ tipo: 'convite', titulo: texto, descricao: texto, tom: 'acolhedor', variacao: 0 },
			await opcoes()
		);
		expect(enviados.length).toBeGreaterThanOrEqual(3);
		expect(iscas.achar(enviados.join('\n'))).toEqual([]);
	});

	it('nem telefone, e-mail, CPF, CEP, link ou perfil de rede', async () => {
		const contatos = [
			...['person_profile.phone', 'person_profile.responsavel_telefone'].flatMap((c) =>
				iscas.de(c)
			),
			...['user_account.email', 'person_profile.email'].flatMap((c) => iscas.de(c)),
			...iscas.de('person_profile.cep').slice(0, 1),
			'12345678901',
			'@fulano.detal'
		];
		const { enviado } = await perguntar('lider', `O que fazer com ${contatos.join(' ; ')} agora?`);
		for (const c of contatos) expect(enviado.toLowerCase()).not.toContain(c);
	});
});

describe('o que fica guardado', () => {
	it('nada do que a pessoa escreve nem do que o Asa responde, em tabela nenhuma', async () => {
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'ia_assistente', enabled: true })
			.onConflictDoUpdate({
				target: [featureFlag.teamId, featureFlag.key],
				set: { enabled: true }
			});
		const token = await tokenPara(ctx.db, id.lider!);
		const mensagens = [
			'Escreva um texto sobre girassol', // vai ao modelo, que a devolve na resposta
			'Cria a tarefa comprar girassol', // vira cartão, que só a pessoa grava
			'Quando é o próximo girassol?'
		];
		const respostas: string[] = [];
		for (const texto of mensagens) {
			const r = await conversaRoute.POST({
				request: new Request('https://app.eagles.test/api/ia/conversa', {
					method: 'POST',
					headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
					body: JSON.stringify({ conversa: C, mensagens: [{ papel: 'pessoa', texto }] })
				}),
				locals: {},
				url: new URL('https://app.eagles.test/api/ia/conversa?acoes=1')
			} as never);
			expect(r.status).toBe(200);
			respostas.push(await r.text());
		}
		expect(respostas.join('\n')).toContain('girassol');
		expect(await tabelasCom(ctx.cliente, 'IscaEventTitleA')).toEqual(['event']);
		expect(await tabelasCom(ctx.cliente, 'girassol')).toEqual([]);
	});
});
