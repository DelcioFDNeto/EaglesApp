/**
 * Chat do Assistente — o que o banco sabe responder não vai ao provedor; e o caminho com LLM
 * NÃO vaza dado: o que sai do servidor é só o que a pessoa vê, dos assuntos que ela citou, com
 * nomes trocados por códigos. O provedor é substituído por um falso que registra o que
 * receberia — nenhuma chamada de rede acontece.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { desc, eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	event,
	eventRegistration,
	eventType,
	featureFlag,
	financeCategory,
	financeTransaction,
	group as groupTable,
	groupMember,
	person as personTable,
	personProfile,
	personRole as personRoleTable,
	presence,
	tarefa,
	aiInteractionLog,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { tokenPara } from './helpers/token';
import { resetEnvCache } from '../../src/lib/server/env';

const enviados: Array<{ system: string; user: string }> = [];
/** Há um modelo ligado? */
let ligado = true;
type RespostaFalsa =
	| { ok: true; texto: string; modelo: string; tokens: number; cortada?: boolean }
	| { ok: false; motivo: 'indisponivel' | 'recusa' | 'ocupado' | 'carregando' };
/** O provedor falso responde a partir do texto que recebeu. */
let responder: (user: string) => RespostaFalsa = () => ({
	ok: true,
	texto: 'ok',
	modelo: 'modelo-teste',
	tokens: 1
});

type ChamadaFalsa = {
	system: string;
	user: string;
	pararEm?: readonly string[];
	aoReceber?: (pedaco: string) => void;
	aoEsperar?: (naFrente: number) => void;
	sinal?: AbortSignal;
};
/** O que o modelo falso faz antes de terminar. */
let aoVivo: ((p: ChamadaFalsa) => Promise<void> | void) | null = null;

vi.mock('../../src/lib/server/ia/provedor', () => ({
	configProvedor: () => ({
		IA_PROVEDOR: 'anthropic',
		IA_MODELO: 'modelo-teste',
		IA_ESFORCO: 'medium',
		IA_TIMEOUT_MS: 30_000,
		ativo: ligado
	}),
	gerarRespostaLlm: async (p: ChamadaFalsa) => {
		enviados.push({ system: p.system, user: p.user });
		await aoVivo?.(p);
		return p.sinal?.aborted ? { ok: false, motivo: 'cancelada' } : responder(p.user);
	}
}));

import * as conversaRoute from '../../src/routes/api/ia/conversa/+server';
import { nomesConhecidos } from '../../src/lib/server/ia/nomes-conhecidos';
import { ordenarPorConversa } from '../../src/lib/server/ia/conversa';
import { lerEventos } from '../../src/lib/assistente/ler-eventos';
import type { EventoDaConversa } from '../../src/lib/shared/conversa-ia';

const C1 = '0b5c4c1e-7a51-4f43-9a40-3f7d3c2f9a10';
const C2 = '9d2f0a6e-1111-4c2b-8d1e-5a6b7c8d9e0f';
const pessoa = (texto: string) => ({ papel: 'pessoa' as const, texto });
const assistente = (texto: string) => ({ papel: 'assistente' as const, texto });
const responderOk = (texto: string) => () => ({
	ok: true as const,
	texto,
	modelo: 'modelo-teste',
	tokens: 1
});

/** O bloco `<dados>` que saiu no último envio (ou null). */
const dadosEnviados = () =>
	enviados.at(-1)!.user.match(/<dados>\n([\s\S]*?)\n<\/dados>/)?.[1] ?? null;

const hashDeTeste = hashPassword('senha12345');
let ctx: BancoDeTeste;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};

function chamar(
	token: string,
	body: unknown,
	cabecalhos: Record<string, string> = {},
	pagina = ''
) {
	const url = new URL(`https://app.eagles.test/api/ia/conversa${pagina}`);
	return {
		url,
		request: new Request(url, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${token}`,
				...cabecalhos
			},
			body: JSON.stringify(body)
		}),
		params: {},
		locals: {},
		getClientAddress: () => '127.0.0.1'
	} as any;
}

async function conversar(
	token: string,
	mensagens: Array<{ papel: 'pessoa' | 'assistente'; texto: string }>,
	conversa = C1
) {
	return conversaRoute.POST(chamar(token, { conversa, mensagens }));
}

async function criar(
	nome: string,
	papel: string,
	grupo: string | null,
	nascimento: string | null = null,
	escopo: 'global' | 'self' = 'self'
) {
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome, birthDate: nascimento })
		.returning({ id: personTable.id });
	await ctx.db.insert(userAccountTable).values({
		personId: p!.id,
		email: `${nome.toLowerCase().replace(/\s+/g, '.')}@eagles.test`,
		passwordHash: await hashDeTeste
	});
	await ctx.db
		.insert(personRoleTable)
		.values({ personId: p!.id, roleId: ctx.papeis[papel]!, scopeType: escopo, scopeId: null });
	if (grupo) await ctx.db.insert(groupMember).values({ groupId: grupo, personId: p!.id });
	await ctx.db
		.insert(personProfile)
		.values({ personId: p!.id, status: 'membro', phone: '(91) 98888-1234' });
	return p!.id;
}

describe('chat do assistente', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'ia_assistente', enabled: true });

		const [g] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG A', slug: 'pg-a' })
			.returning({ id: groupTable.id });

		id.lider = await criar('Lider Ana Souza', 'lider', null, '1990-01-01', 'global');
		id.membro = await criar('Membro Joao Lima', 'membro', g!.id, '1995-05-05');
		id.menor = await criar('Menor Pedrinho Alves', 'visitante', g!.id, '2009-06-01');

		await ctx.db.insert(tarefa).values([
			{
				teamId: ctx.teamId,
				titulo: 'Ligar para o Lima sobre o retiro',
				responsavelPersonId: id.membro,
				criadoPorPersonId: id.lider!
			},
			{
				teamId: ctx.teamId,
				titulo: 'Preparar devocional',
				responsavelPersonId: id.lider,
				criadoPorPersonId: id.lider!
			}
		]);
		const [cat] = await ctx.db
			.insert(financeCategory)
			.values({ teamId: ctx.teamId, name: 'Ofertas', slug: 'ofertas', kind: 'entrada' })
			.returning({ id: financeCategory.id });
		await ctx.db.insert(financeTransaction).values({
			teamId: ctx.teamId,
			categoryId: cat!.id,
			kind: 'entrada',
			amountCents: 12_345,
			occurredAt: new Date(),
			description: 'Oferta',
			responsiblePersonId: id.lider!
		});

		id.novo = await criar('Membro Novo Sousa', 'membro', null, '1992-02-02');

		// Três chamadas, em que só o membro veio, e a equipe cadastrada há tempo: com menos do que
		// isso, a falta de presença não diz nada.
		await ctx.db.update(personTable).set({ createdAt: new Date(Date.now() - 200 * 86_400_000) });
		const [tipo] = await ctx.db
			.insert(eventType)
			.values({ teamId: ctx.teamId, name: 'PG', slug: 'pg' })
			.returning({ id: eventType.id });
		const pgs = await ctx.db
			.insert(event)
			.values(
				[7, 14, 21].map((dias) => ({
					teamId: ctx.teamId,
					eventTypeId: tipo!.id,
					title: 'PG passado',
					startsAt: new Date(Date.now() - dias * 86_400_000)
				}))
			)
			.returning({ id: event.id });
		await ctx.db
			.insert(presence)
			.values(pgs.map((pg) => ({ eventId: pg.id, personId: id.membro!, status: 'present' })));

		tk.lider = await tokenPara(ctx.db, id.lider!);
		tk.membro = await tokenPara(ctx.db, id.membro!);
		tk.novo = await tokenPara(ctx.db, id.novo!);
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('pergunta de dados: o banco responde e o provedor não recebe nada', async () => {
		const antes = enviados.length;
		const d = await (await conversar(tk.lider!, [pessoa('Quais tarefas estão abertas?')])).json();
		expect(enviados.length).toBe(antes);
		expect(d).toMatchObject({
			ok: true,
			provedor: 'deterministico',
			modelo: null,
			aviso: null,
			topicos: ['tarefas'],
			semPermissao: [],
			atalhos: [{ rotulo: 'Ver tarefas', href: '/tarefas' }]
		});
		expect(d.resposta).toContain('2 tarefas abertas');
		expect(d.resposta).toContain('Membro Joao Lima');

		// Conta no limite do dia, e o registro guarda só o assunto.
		const e = await (await conversar(tk.lider!, [pessoa('Qual o saldo?')])).json();
		expect(e.restantes).toBe(d.restantes - 1);
		const [registro] = await ctx.db
			.select()
			.from(aiInteractionLog)
			.orderBy(desc(aiInteractionLog.createdAt))
			.limit(1);
		expect(registro).toMatchObject({
			kind: 'pergunta',
			provider: 'deterministico',
			promptSummary: 'Pergunta sobre: financeiro',
			tokensEstimated: 0
		});
	});

	it('pergunta de dados sem permissão também não vai ao provedor', async () => {
		const antes = enviados.length;
		const d = await (await conversar(tk.membro!, [pessoa('Qual o saldo do caixa?')])).json();
		expect(enviados.length).toBe(antes);
		expect(d.semPermissao).toEqual(['financeiro']);
		expect(d.resposta).toMatch(/não tem permissão/);
		expect(d.resposta).not.toContain('123,45');
	});

	it('a continuação usa as mensagens da pessoa, e o que o assistente disse não muda a pergunta', async () => {
		const antes = enviados.length;
		const d = await (
			await conversar(tk.lider!, [
				pessoa('Quais tarefas estão abertas?'),
				assistente('Quer ver o saldo do caixa?'),
				pessoa('E as minhas?')
			])
		).json();
		expect(enviados.length).toBe(antes);
		expect(d.topicos).toEqual(['tarefas']);
		expect(d.resposta).toBe('Você tem 1 tarefa aberta:\n• Preparar devocional');
	});

	it('os dados vão com códigos, sem contato, e o servidor revela os nomes na volta', async () => {
		// O falso cita a primeira pessoa que recebeu: só código enviado vira nome.
		responder = (user) => ({
			ok: true,
			texto: `A tarefa de ${user.match(/\[P\d+\]/)![0]} está aberta.`,
			modelo: 'modelo-teste',
			tokens: 42
		});
		const d = await (
			await conversar(tk.lider!, [pessoa('Me ajuda a organizar as tarefas abertas?')])
		).json();

		const enviado = enviados.at(-1)!.user;
		expect(enviado).not.toMatch(/Joao|Ana Souza|Lima/);
		expect(enviado).not.toContain('98888');
		expect(enviado).toContain('[P');
		// Nome no meio do texto livre também vira código.
		expect(dadosEnviados()).toContain('Ligar para o [P');

		expect(d.provedor).toBe('anthropic');
		expect(d.resposta).not.toContain('[P');
		expect(d.resposta).toMatch(/Membro Joao Lima|Lider Ana Souza/);
		expect(d.atalhos).toEqual([{ rotulo: 'Ver tarefas', href: '/tarefas' }]);
	});

	it('mensagem sem assunto não leva dado nenhum da equipe', async () => {
		responder = responderOk('Filipenses 4:6');
		const d = await (
			await conversar(tk.membro!, [pessoa('O que a Bíblia diz sobre ansiedade?')])
		).json();
		expect(d.topicos).toEqual([]);
		expect(d.provedor).toBe('anthropic');
		expect(dadosEnviados()).toBeNull();
		expect(enviados.at(-1)!.user).not.toContain('<telas>');
		expect(enviados.at(-1)!.system).toContain('Bíblia');
	});

	it('assunto sem permissão: vai só esse aviso, e nenhum dado dele', async () => {
		responder = responderOk('ok');
		const d = await (
			await conversar(tk.membro!, [
				pessoa('Me ajuda a organizar as minhas tarefas e o saldo do caixa?')
			])
		).json();
		expect(d.semPermissao).toEqual(['financeiro']);
		expect(d.topicos).toEqual(['tarefas', 'financeiro']);
		expect(dadosEnviados()).toMatch(/não tem permissão/);
		expect(enviados.at(-1)!.user).not.toContain('123,45');
		// O membro vê só a própria tarefa.
		expect(dadosEnviados()).toContain('Você tem 1 tarefa aberta');
		expect(dadosEnviados()).not.toContain('Preparar devocional');
	});

	it('menor entra nos dados enviados só como código, sem pedir consentimento', async () => {
		responder = responderOk('ok');
		await conversar(tk.lider!, [pessoa('Como ajudar quem está sumido?')]);
		expect(enviados.at(-1)!.user).not.toContain('Pedrinho');
		// Decisão de 10/12/2026: o outro adulto e o menor, os dois sem presença em 60 dias.
		const equipe = ordenarPorConversa(await nomesConhecidos(ctx.db, ctx.teamId), C1);
		const codigo = (quem: string) => `[P${equipe.findIndex((x) => x.id === id[quem]) + 1}]`;
		expect(
			dadosEnviados()!
				.match(/\[P\d+\]/g)!
				.sort()
		).toEqual([codigo('novo'), codigo('menor')].sort());
	});

	it('nome que veio numa resposta anterior volta ao provedor como código', async () => {
		responder = responderOk('ok');
		await conversar(tk.lider!, [
			pessoa('De quem é a tarefa?'),
			assistente('A tarefa é do Membro Joao Lima.'),
			pessoa('E a dele?')
		]);
		const enviado = enviados.at(-1)!.user;
		expect(enviado).not.toContain('Joao');
		expect(enviado).toContain('Assistente: A tarefa é do [P');
	});

	it('pergunta bíblica chega inteira; nome com sobrenome continua virando código', async () => {
		responder = responderOk('ok');
		await conversar(tk.membro!, [pessoa('O que diz João 3:16? Quem foi Joao? O Joao Lima vem?')]);
		const enviado = enviados.at(-1)!.user;
		expect(enviado).toContain('João 3:16');
		expect(enviado).toContain('Quem foi Joao?');
		expect(enviado).not.toContain('Joao Lima');
		expect(enviado).toMatch(/O \[P\d+\] vem\?/);
	});

	it('nome de menor digitado na mensagem chega ao provedor como código', async () => {
		responder = responderOk('ok');
		await conversar(tk.lider!, [pessoa('O Pedrinho vem no PG?')]);
		expect(enviados.at(-1)!.user).not.toContain('Pedrinho');
	});

	it('o código de cada pessoa segue a numeração da conversa, e é o mesmo a conversa toda', async () => {
		responder = responderOk('ok');
		// Os ids mudam a cada execução: o código esperado sai da mesma ordem que a rota usa.
		const equipe = await nomesConhecidos(ctx.db, ctx.teamId);
		const esperado = (conversa: string) =>
			`[P${ordenarPorConversa(equipe, conversa).findIndex((p) => p.id === id.membro) + 1}]`;
		const codigo = async (conversa: string) => {
			await conversar(tk.lider!, [pessoa('O Lima vai bem?')], conversa);
			return enviados.at(-1)!.user.match(/O (\[P\d+\]) vai bem/)![1];
		};
		expect(await codigo(C1)).toBe(esperado(C1));
		expect(await codigo(C1)).toBe(esperado(C1));
		expect(await codigo(C2)).toBe(esperado(C2));
	});

	it('código digitado por alguém não vira nome na resposta', async () => {
		responder = responderOk('É [P1].');
		const d = await (await conversar(tk.membro!, [pessoa('Quem é [P1]?')])).json();
		expect(enviados.at(-1)!.user).toContain('Quem é (P1)?');
		expect(d.resposta).toBe('É [P1].');
	});

	it('mensagem anterior longa chega cortada', async () => {
		responder = responderOk('ok');
		await conversar(tk.membro!, [assistente('x'.repeat(5000)), pessoa('E agora?')]);
		const enviado = enviados.at(-1)!.user;
		expect(enviado).toContain(`${'x'.repeat(3000)}…`);
		expect(enviado).not.toContain('x'.repeat(3001));
	});

	it('o que o app sabe fazer: as telas da pessoa e o botão da que a resposta cita', async () => {
		responder = responderOk('Abra a tela Tarefas e toque em Nova tarefa.');
		const d = await (await conversar(tk.membro!, [pessoa('Como eu crio uma tarefa?')])).json();
		const telas = enviados.at(-1)!.user.match(/<telas>\n([^]*?)\n<\/telas>/)![1]!;
		expect(telas).toMatch(/^Tarefas: /m);
		expect(d.atalhos).toEqual([expect.objectContaining({ href: '/tarefas' })]);
	});

	describe('Asa', () => {
		// Estas mensagens não gastam o limite do dia dos outros testes.
		afterEach(async () => void (await ctx.db.delete(aiInteractionLog)));
		const dizer = async (...textos: string[]) => {
			const mensagens = textos.flatMap((t) => [pessoa(t), assistente('ok')]).slice(0, -1);
			return (await conversar(tk.lider!, mensagens)).json();
		};

		it('chamado pelo nome, responde o mesmo que sem ele, e nada vai ao provedor', async () => {
			const antes = enviados.length;
			const { resposta, atalhos } = await dizer('Quais tarefas estão abertas?');
			for (const chamando of [
				'Asa, quais tarefas estão abertas?',
				'Oi, Asa! Quais tarefas estão abertas?',
				'quais tarefas estão abertas asa'
			]) {
				expect(await dizer(chamando)).toMatchObject({ resposta, atalhos, aviso: null });
			}
			const minhas = await dizer(
				'Asa, quais tarefas estão abertas?',
				'Obrigado, Asa!',
				'E as minhas?'
			);
			expect(minhas.resposta).toBe('Você tem 1 tarefa aberta:\n• Preparar devocional');
			expect((await dizer('Asa, João 3:16')).atalhos[0].rotulo).toBe('Ler João 3:16');
			expect(enviados.length).toBe(antes);
		});

		it('cumprimenta, se apresenta e agradece sem provedor', async () => {
			const antes = enviados.length;
			for (const [dito, resposta] of [
				['Oi', /^Oi! Sou o Asa/],
				['Bom dia, Asa!', /^Bom dia! Sou o Asa/],
				['Quem é você?', /^Sou o Asa.* um programa, e não uma pessoa/],
				['Obrigado, Asa', /^Por nada!/]
			] as const) {
				expect(await dizer(dito)).toMatchObject({
					resposta: expect.stringMatching(resposta),
					provedor: 'deterministico',
					aviso: null
				});
			}
			expect(enviados.length).toBe(antes);
		});

		it('o rei Asa é assunto da Bíblia: a pergunta chega inteira ao provedor', async () => {
			responder = responderOk('Foi rei de Judá.');
			for (const pergunta of ['Quem foi Asa?', 'Asa foi um bom rei?', 'Fale do rei Asa']) {
				const d = await dizer(pergunta);
				expect(d.resposta).toBe('Foi rei de Judá.');
				expect(enviados.at(-1)!.user).toContain(`Pergunta: ${pergunta}`);
			}
			expect(enviados.at(-1)!.system).toMatch(/^Você é o Asa, /);
		});

		it('não manda a pessoa abrir a tela em que ela já conversa', async () => {
			responder = responderOk('Asa mostra: abra a tela Tarefas.');
			const d = await dizer('Como eu crio uma tarefa?');
			expect(enviados.at(-1)!.user).toMatch(/^Tarefas: /m);
			expect(enviados.at(-1)!.user).not.toMatch(/^Asa: /m);
			expect(d.atalhos).toEqual([{ rotulo: 'Abrir Tarefas', href: '/tarefas' }]);
		});
	});

	describe('a Bíblia', () => {
		it('só a referência: o app confere e abre, sem provedor', async () => {
			const antes = enviados.length;
			const d = await (await conversar(tk.membro!, [pessoa('João 3:16')])).json();
			expect(enviados.length).toBe(antes);
			expect(d).toMatchObject({
				provedor: 'deterministico',
				resposta: 'Toque para ler João 3:16. Se quiser uma explicação, é só pedir.',
				atalhos: [
					{
						rotulo: 'Ler João 3:16',
						href: 'https://www.bible.com/pt/bible/129/JHN.3.16.NVI'
					}
				]
			});
		});

		it('as passagens da resposta viram botão, e a que não existe é avisada', async () => {
			responder = responderOk('Leia Filipenses 4:6-7 e Salmos 54:22.');
			const d = await (
				await conversar(tk.membro!, [pessoa('O que a Bíblia diz sobre ansiedade?')])
			).json();
			expect(d.atalhos).toEqual([
				{
					rotulo: 'Ler Filipenses 4:6-7',
					href: 'https://www.bible.com/pt/bible/129/PHP.4.6-7.NVI'
				}
			]);
			expect(d.aviso).toBe(
				'Salmo 54:22 não existe: o Salmo 54 tem 7 versículos. Confira antes de usar.'
			);
		});

		it('a passagem da pergunta também', async () => {
			responder = responderOk('Fala do amor de Deus.');
			const d = await (await conversar(tk.membro!, [pessoa('Explica João 3:16')])).json();
			expect(d.atalhos.map((a: { rotulo: string }) => a.rotulo)).toEqual(['Ler João 3:16']);
			expect(d.aviso).toBeNull();
		});
	});

	describe('cuidado', () => {
		it('quem fala em morrer recebe os telefones na hora, e nada vai ao provedor', async () => {
			const antes = enviados.length;
			const d = await (await conversar(tk.membro!, [pessoa('não quero mais viver')])).json();
			expect(enviados.length).toBe(antes);
			expect(d.resposta).toContain('188');
			expect(d.atalhos[0]).toEqual({ rotulo: 'Ligar 188 (CVV)', href: 'tel:188' });
			// O registro de uso não guarda o que foi.
			const [registro] = await ctx.db
				.select()
				.from(aiInteractionLog)
				.orderBy(desc(aiInteractionLog.createdAt))
				.limit(1);
			expect(registro!.promptSummary).toBe('Pergunta fora dos tópicos');
		});

		it('o tema na pergunta: a resposta segue, com os telefones junto', async () => {
			responder = responderOk('Fique por perto e ouça.');
			const d = await (
				await conversar(tk.membro!, [pessoa('Como ajudar um amigo que fala em suicídio?')])
			).json();
			expect(d.resposta).toBe('Fique por perto e ouça.');
			expect(d.aviso).toContain('CVV 188');
		});
	});

	it('resposta que parou no meio: avisa', async () => {
		responder = () => ({ ...responderOk('Primeiro, ore')(), cortada: true });
		const d = await (await conversar(tk.membro!, [pessoa('Me dá um conselho?')])).json();
		expect(d.resposta).toBe('Primeiro, ore');
		expect(d.aviso).toBe('A resposta parou no meio. Se quiser, peça para continuar.');
	});

	it('o modelo falhou: mostra os dados da pergunta, com os nomes', async () => {
		responder = () => ({ ok: false, motivo: 'indisponivel' });
		const d = await (
			await conversar(tk.lider!, [pessoa('Me ajuda a organizar as tarefas abertas?')])
		).json();
		expect(d.provedor).toBe('deterministico');
		expect(d.aviso).toBe(
			'O Asa não conseguiu responder agora. Estes são os dados que a pergunta cita.'
		);
		expect(d.resposta).toContain('Ligar para o Lima sobre o retiro: Membro Joao Lima');
	});

	it('o modelo falhou e não há dado: diz o motivo, e a mensagem não conta no limite', async () => {
		const usadas = async () =>
			(
				await ctx.db
					.select()
					.from(aiInteractionLog)
					.where(eq(aiInteractionLog.actorPersonId, id.membro!))
			).length;
		const antes = await usadas();
		for (const [motivo, dito] of [
			['indisponivel', 'O Asa não conseguiu responder agora. Tente de novo em instantes.'],
			['ocupado', 'O Asa está respondendo a outras pessoas. Tente de novo em um minuto.'],
			['carregando', 'O Asa está acordando. Tente de novo em um minuto.'],
			['recusa', 'O Asa não respondeu a esta mensagem. Tente escrever de outro jeito.']
		] as const) {
			responder = () => ({ ok: false, motivo });
			const r = await conversar(tk.membro!, [pessoa('Me dá uma ideia de dinâmica')]);
			expect(r.status).toBe(503);
			expect((await r.json()).erro).toBe(dito);
		}
		expect(await usadas()).toBe(antes);
	});

	it('sem modelo ligado: os dados que a pergunta cita, ou o que o app responde sozinho', async () => {
		ligado = false;
		const antes = enviados.length;
		try {
			const d = await (await conversar(tk.lider!, [pessoa('Como melhorar o saldo?')])).json();
			expect(d.provedor).toBe('deterministico');
			expect(d.resposta).toContain('R$');
			expect(d.aviso).toBe(
				'Nenhum modelo de IA está ligado: estes são só os dados que a pergunta cita.'
			);

			const sem = await (
				await conversar(tk.lider!, [pessoa('Me dá uma ideia de dinâmica')])
			).json();
			expect(sem.resposta).toContain('Quando é o próximo PG?');
			expect(sem.resposta).toContain('Configurar IA');
			expect(sem.aviso).toBeNull();
			expect(enviados.length).toBe(antes);
		} finally {
			ligado = true;
		}
	});

	describe('com a página de um encontro aberta', () => {
		const ev: Record<string, string> = {};
		const naPagina = (token: string, textos: string[], pagina: string) =>
			conversaRoute.POST(
				chamar(token, { conversa: C1, mensagens: textos.map(pessoa) }, {}, pagina)
			);
		beforeAll(async () => {
			const [tipo] = await ctx.db.select().from(eventType).where(eq(eventType.slug, 'pg'));
			for (const [chave, title, dias] of [
				['antes', 'PG da varanda', 2],
				['aberto', 'PG da praça', 9]
			] as const) {
				const [e] = await ctx.db
					.insert(event)
					.values({
						teamId: ctx.teamId,
						eventTypeId: tipo!.id,
						title,
						startsAt: new Date(Date.now() + dias * 86_400_000)
					})
					.returning({ id: event.id });
				ev[chave] = e!.id;
			}
		});
		afterAll(async () => {
			for (const e of Object.values(ev)) await ctx.db.delete(event).where(eq(event.id, e));
		});

		it('a pergunta curta é dele, e nada vai ao provedor', async () => {
			const antes = enviados.length;
			const r = await naPagina(tk.lider!, ['Quem vai?'], `?encontro=${ev.aberto}&nela=1`);
			expect(await r.json()).toMatchObject({
				provedor: 'deterministico',
				resposta: expect.stringMatching(/^PG da praça \(/),
				atalhos: [{ rotulo: 'Abrir encontro', href: `/eventos/${ev.aberto}` }]
			});
			expect(enviados.length).toBe(antes);
		});

		it('sem dizer quantas foram feitas nela, só a última foi', async () => {
			const textos = ['Quando é o próximo PG?', 'E quem vai?'];
			const so = await (await naPagina(tk.lider!, textos, `?encontro=${ev.aberto}`)).json();
			expect(so.resposta).toMatch(/^PG da praça/);
			const duas = `?encontro=${ev.aberto}&nela=2`;
			expect((await (await naPagina(tk.lider!, textos, duas)).json()).resposta).toMatch(
				/^PG da varanda/
			);
			const demais = `?encontro=${ev.aberto}&nela=99`;
			expect((await (await naPagina(tk.lider!, textos, demais)).json()).resposta).toMatch(
				/^PG da varanda/
			);
		});

		it('na pergunta aberta, os dados são só dele, e o título nunca entra nas instruções', async () => {
			responder = responderOk('Que tal uma roda de conversa?');
			const texto = 'Me ajuda a preparar a dinâmica deste encontro';
			await naPagina(tk.lider!, [texto], `?encontro=${ev.aberto}&nela=1`);
			expect(dadosEnviados()).toContain('PG da praça');
			expect(dadosEnviados()).not.toContain('PG da varanda');
			expect(enviados.at(-1)!.system).not.toContain('praça');
			await naPagina(tk.lider!, [texto], '');
			expect(dadosEnviados()).toContain('PG da varanda');
		});

		it('endereço estranho é ignorado, como se não houvesse página', async () => {
			responder = responderOk('Não sei de qual encontro você fala.');
			for (const pagina of ['?encontro=abc', `?encontro=${id.lider}`, '?nela=2']) {
				const r = await naPagina(tk.lider!, ['Quem vai?'], pagina);
				expect(await r.json()).toMatchObject({ ok: true, provedor: 'anthropic' });
				expect(dadosEnviados()).toBeNull();
			}
		});
	});

	describe('o pedido vira um cartão', () => {
		// Estas mensagens não gastam o limite do dia dos outros testes.
		afterEach(async () => void (await ctx.db.delete(aiInteractionLog)));
		const ev: Record<string, string> = {};
		const pedir = async (token: string, texto: string, pagina = '?acoes=1') =>
			(
				await conversaRoute.POST(
					chamar(token, { conversa: C1, mensagens: [pessoa(texto)] }, {}, pagina)
				)
			).json();
		beforeAll(async () => {
			const [tipo] = await ctx.db.select().from(eventType).where(eq(eventType.slug, 'pg'));
			for (const [chave, title, dias] of [
				['perto', 'PG da varanda', 2],
				['longe', 'PG da praça', 9]
			] as const) {
				const [e] = await ctx.db
					.insert(event)
					.values({
						teamId: ctx.teamId,
						eventTypeId: tipo!.id,
						title,
						startsAt: new Date(Date.now() + dias * 86_400_000)
					})
					.returning({ id: event.id });
				ev[chave] = e!.id;
			}
		});
		afterAll(async () => {
			for (const e of Object.values(ev)) await ctx.db.delete(event).where(eq(event.id, e));
		});

		it('só propõe: nada é gravado, nada vai ao provedor, e o registro não guarda o texto', async () => {
			const antes = enviados.length;
			const r = await pedir(tk.membro!, 'Asa, confirma que eu vou no PG');
			expect(r).toMatchObject({
				ok: true,
				resposta: 'Preenchi a sua resposta. Confira e toque em Enviar resposta.',
				provedor: 'deterministico',
				topicos: [],
				atalhos: [],
				acao: { tipo: 'presenca', encontroId: ev.perto }
			});
			expect(r).not.toHaveProperty('pedido');
			expect(enviados.length).toBe(antes);
			expect(await ctx.db.select().from(eventRegistration)).toEqual([]);
			const [registro] = await ctx.db
				.select()
				.from(aiInteractionLog)
				.orderBy(desc(aiInteractionLog.createdAt))
				.limit(1);
			expect(registro).toMatchObject({ kind: 'pergunta', promptSummary: 'Pedido: presenca' });
		});

		it('com a página de um encontro aberta, é dele', async () => {
			const pagina = `?encontro=${ev.longe}&nela=1&acoes=1`;
			expect((await pedir(tk.membro!, 'eu vou', pagina)).acao.encontroId).toBe(ev.longe);
		});

		it('sem permissão, o texto diz com quem é, e não há cartão', async () => {
			const r = await pedir(tk.membro!, 'marca um PG sexta às 20h');
			expect(r.resposta).toBe('Marcar encontro é com a liderança.');
			expect(r).not.toHaveProperty('acao');
		});

		it('chega no fim, para quem recebe aos poucos', async () => {
			const res = await conversaRoute.POST(
				chamar(
					tk.lider!,
					{ conversa: C1, mensagens: [pessoa('marca um PG amanhã às 20h')] },
					{ Accept: 'text/event-stream' },
					'?acoes=1'
				)
			);
			const lidos: EventoDaConversa[] = [];
			for await (const e of lerEventos(res.body!)) lidos.push(e);
			expect(lidos).toMatchObject([
				{ tipo: 'fim', resposta: { acao: { tipo: 'encontro', hora: '20:00' } } }
			]);
		});

		it('o app que não conhece o cartão continua como antes', async () => {
			responder = responderOk('Toque em Eventos para confirmar.');
			const r = await pedir(tk.membro!, 'confirma que eu vou no PG', '');
			expect(r).toMatchObject({ provedor: 'anthropic', resposta: expect.any(String) });
			expect(r).not.toHaveProperty('acao');
			const semCartao = await pedir(tk.lider!, 'O que você faz?', '');
			expect(semCartao.resposta).toMatch(/é sempre com você/);
		});

		it('a apresentação diz só o que aquela pessoa pode pedir', async () => {
			const lider = (await pedir(tk.lider!, 'O que você faz?')).resposta;
			expect(lider).toMatch(/• a sua resposta a um encontro ou à escala/);
			expect(lider).toMatch(/• encontro novo/);
			const membro = (await pedir(tk.membro!, 'O que você faz?')).resposta;
			expect(membro).toMatch(/• a sua resposta a um encontro ou à escala/);
			expect(membro).not.toMatch(/encontro novo|tarefa nova|nome na escala/);
		});
	});

	describe('aos poucos', () => {
		const pedir = (token: string, texto: string) =>
			conversaRoute.POST(
				chamar(
					token,
					{ conversa: C1, mensagens: [pessoa(texto)] },
					{ Accept: 'text/event-stream, application/json' }
				)
			);
		const eventos = async (res: Response) => {
			const lidos: EventoDaConversa[] = [];
			for await (const e of lerEventos(res.body!)) lidos.push(e);
			return lidos;
		};
		const registros = async () =>
			(
				await ctx.db
					.select()
					.from(aiInteractionLog)
					.where(eq(aiInteractionLog.actorPersonId, id.lider!))
			).length;
		afterEach(() => {
			aoVivo = null;
		});

		it('a vez, os pedaços com os nomes e, no fim, a resposta inteira', async () => {
			let codigo = '';
			aoVivo = (p) => {
				codigo = p.user.match(/\[P\d+\]/)![0];
				p.aoEsperar?.(2);
				for (const x of ['Comece pela de ', codigo.slice(0, 2), codigo.slice(2), '.']) {
					p.aoReceber?.(x);
				}
			};
			responder = () => ({ ...responderOk(`Comece pela de ${codigo}.`)(), tokens: 9 });
			const antes = await registros();
			const res = await pedir(tk.lider!, 'Me ajuda a organizar as tarefas abertas?');
			expect(res.headers.get('content-type')).toContain('text/event-stream');
			const lidos = await eventos(res);
			expect(lidos.map((e) => e.tipo)).toEqual(['espera', 'pedaco', 'pedaco', 'pedaco', 'fim']);
			expect(lidos[0]).toEqual({ tipo: 'espera', naFrente: 2 });
			const fim = lidos.at(-1) as Extract<EventoDaConversa, { tipo: 'fim' }>;
			expect(fim.resposta.resposta).toMatch(
				/^Comece pela de (Membro Joao Lima|Lider Ana Souza)\.$/
			);
			const aosPoucos = lidos.map((e) => (e.tipo === 'pedaco' ? e.texto : '')).join('');
			expect(aosPoucos).toBe(fim.resposta.resposta);
			expect(fim.resposta).toMatchObject({ ok: true, provedor: 'anthropic', topicos: ['tarefas'] });
			expect(await registros()).toBe(antes + 1);
		});

		it('o modelo para se começar a copiar as marcas do pedido', async () => {
			let pararEm: readonly string[] | undefined;
			aoVivo = (p) => void (pararEm = p.pararEm);
			await eventos(await pedir(tk.lider!, 'Me dá uma ideia de dinâmica'));
			expect(pararEm).toEqual(['<conversa>', '<dados>', '<telas>']);
		});

		it('o que o banco responde vem num evento só', async () => {
			const [fim, ...resto] = await eventos(await pedir(tk.lider!, 'Qual o saldo?'));
			expect(resto).toEqual([]);
			expect(fim).toMatchObject({ tipo: 'fim', resposta: { provedor: 'deterministico' } });
		});

		it('pedido recusado continua com o status e o JSON de sempre', async () => {
			const res = await pedir(tk.lider!, 'o');
			expect(res.status).toBe(400);
			expect(await res.json()).toEqual({ erro: 'Escreva a mensagem.' });
		});

		it('o modelo falhou: o motivo vem como evento', async () => {
			responder = () => ({ ok: false, motivo: 'ocupado' });
			expect(await eventos(await pedir(tk.lider!, 'Me dá uma ideia de dinâmica'))).toEqual([
				{
					tipo: 'erro',
					erro: 'O Asa está respondendo a outras pessoas. Tente de novo em um minuto.'
				}
			]);
		});

		it('a pessoa parou: o modelo para também, e a mensagem conta', async () => {
			let parou = false;
			aoVivo = async (p) => {
				p.aoReceber?.('Era uma vez');
				await new Promise<void>((ok) => p.sinal!.addEventListener('abort', () => ok()));
				parou = true;
			};
			const antes = await registros();
			const leitor = (await pedir(tk.lider!, 'Me conta uma história longa')).body!.getReader();
			await leitor.read();
			await leitor.cancel();
			await vi.waitFor(async () => expect(await registros()).toBe(antes + 1));
			expect(parou).toBe(true);
		});
	});

	it('conta as mensagens do dia e para no limite', async () => {
		responder = responderOk('ok');
		const d = await (await conversar(tk.novo!, [pessoa('Me dá uma ideia de dinâmica')])).json();
		expect(d.restantes).toBe(29);
		await ctx.db.insert(aiInteractionLog).values(
			Array.from({ length: 29 }, () => ({
				teamId: ctx.teamId,
				actorPersonId: id.novo!,
				kind: 'pergunta',
				permissionUsed: 'ai.use_basic',
				provider: 'deterministico',
				promptSummary: 'Pergunta fora dos tópicos',
				tokensEstimated: 0
			}))
		);
		const r = await conversar(tk.novo!, [pessoa('Me dá uma ideia de dinâmica')]);
		expect(r.status).toBe(429);
		expect((await r.json()).erro).toBe('Limite de 30 mensagens por dia atingido. Volte amanhã.');

		// Pedido de socorro não espera o dia virar.
		const socorro = await conversar(tk.novo!, [pessoa('quero morrer')]);
		expect(socorro.status).toBe(200);
		expect(await socorro.json()).toMatchObject({
			restantes: 0,
			atalhos: [{ href: 'tel:188' }, {}]
		});
	});

	it('mensagem curta demais é recusada com explicação', async () => {
		const r = await conversar(tk.membro!, [pessoa('o')]);
		expect(r.status).toBe(400);
		expect((await r.json()).erro).toBe('Escreva a mensagem.');
	});
});
