/**
 * Chat do Assistente — o que o banco sabe responder não vai ao provedor; e o caminho com LLM
 * NÃO vaza dado: o que sai do servidor é só o que a pessoa vê, dos assuntos que ela citou, com
 * nomes trocados por códigos. O provedor é substituído por um falso que registra o que
 * receberia — nenhuma chamada de rede acontece.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { desc } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	featureFlag,
	financeCategory,
	financeTransaction,
	group as groupTable,
	groupMember,
	person as personTable,
	personProfile,
	personRole as personRoleTable,
	tarefa,
	aiInteractionLog,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { tokenPara } from './helpers/token';
import { resetEnvCache } from '../../src/lib/server/env';

const enviados: Array<{ system: string; user: string }> = [];
type RespostaFalsa =
	| { ok: true; texto: string; modelo: string; tokens: number }
	| { ok: false; motivo: 'indisponivel' | 'recusa' };
/** O provedor falso responde a partir do texto que recebeu. */
let responder: (user: string) => RespostaFalsa = () => ({
	ok: true,
	texto: 'ok',
	modelo: 'modelo-teste',
	tokens: 1
});

vi.mock('../../src/lib/server/ia/provedor', () => ({
	configProvedor: () => ({
		IA_PROVEDOR: 'anthropic',
		IA_MODELO: 'modelo-teste',
		IA_ESFORCO: 'medium',
		IA_TIMEOUT_MS: 30_000,
		ativo: true
	}),
	gerarRespostaLlm: async (p: { system: string; user: string }) => {
		enviados.push({ system: p.system, user: p.user });
		return responder(p.user);
	}
}));

import * as conversaRoute from '../../src/routes/api/ia/conversa/+server';
import { pessoasDaEquipe } from '../../src/lib/server/ia/perguntas';
import { ordenarPorConversa } from '../../src/lib/server/ia/conversa';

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

/** O bloco `<contexto>` que saiu no último envio (ou null). */
function contextoEnviado(): { topicos: Record<string, unknown> } | null {
	const m = enviados.at(-1)!.user.match(/<contexto>\n([\s\S]*?)\n<\/contexto>/);
	return m ? JSON.parse(m[1]!) : null;
}

const hashDeTeste = hashPassword('senha12345');
let ctx: BancoDeTeste;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};

function chamar(token: string, body: unknown) {
	return {
		request: new Request('https://app.eagles.test/api/ia/conversa', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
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

describe('chat do assistente com LLM externo', () => {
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

	it('o contexto enviado é pseudonimizado, sem contato, e o servidor revela os nomes na volta', async () => {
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
		expect(enviado).toContain('Ligar para o [P');

		expect(d.provedor).toBe('anthropic');
		expect(d.resposta).not.toContain('[P');
		expect(d.resposta).toMatch(/Membro Joao Lima|Lider Ana Souza/);
	});

	it('mensagem sem assunto não leva dado nenhum da equipe', async () => {
		responder = responderOk('Filipenses 4:6');
		const d = await (
			await conversar(tk.membro!, [pessoa('O que a Bíblia diz sobre ansiedade?')])
		).json();
		expect(d.topicos).toEqual([]);
		expect(d.provedor).toBe('anthropic');
		expect(enviados.at(-1)!.user).not.toContain('<contexto>');
		expect(enviados.at(-1)!.system).toContain('Bíblia');
	});

	it('assunto sem permissão vai como "sem_permissao" e nenhum dado dele sai', async () => {
		responder = responderOk('ok');
		const d = await (
			await conversar(tk.membro!, [
				pessoa('Me ajuda a organizar as minhas tarefas e o saldo do caixa?')
			])
		).json();
		expect(d.semPermissao).toEqual(['financeiro']);
		const contexto = contextoEnviado()!;
		expect(Object.keys(contexto.topicos).sort()).toEqual(['financeiro', 'tarefas']);
		expect(contexto.topicos.financeiro).toBe('sem_permissao');
		expect(enviados.at(-1)!.user).not.toContain('123,45');
		// O membro vê só a própria tarefa.
		expect((contexto.topicos.tarefas as unknown[]).length).toBe(1);
	});

	it('menor entra nos dados enviados só como código, sem pedir consentimento', async () => {
		responder = responderOk('ok');
		await conversar(tk.lider!, [pessoa('Como ajudar quem está sumido?')]);
		expect(enviados.at(-1)!.user).not.toContain('Pedrinho');
		expect(JSON.stringify(contextoEnviado())).not.toContain('Pedrinho');
		const atencao = contextoEnviado()!.topicos.atencao as unknown[];
		// Decisão de 10/12/2026: os três adultos e o menor, todos sem presença em 60 dias.
		expect(atencao.length).toBe(4);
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
		const equipe = await pessoasDaEquipe(ctx.db as any, ctx.teamId);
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

	it('provedor fora do ar: cai no determinístico e avisa', async () => {
		responder = () => ({ ok: false, motivo: 'indisponivel' });
		const d = await (await conversar(tk.lider!, [pessoa('Como melhorar o saldo?')])).json();
		expect(d.provedor).toBe('deterministico');
		expect(d.aviso).toContain('indisponível');
		expect(d.resposta).toContain('R$');

		const sem = await (await conversar(tk.lider!, [pessoa('Bom dia!')])).json();
		expect(sem.resposta).toContain('Posso responder');
		expect(sem.resposta).toContain('provedor de IA');
	});

	it('conta as mensagens do dia e para no limite', async () => {
		responder = responderOk('ok');
		const d = await (await conversar(tk.novo!, [pessoa('Bom dia!')])).json();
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
		const r = await conversar(tk.novo!, [pessoa('Bom dia!')]);
		expect(r.status).toBe(429);
		expect((await r.json()).erro).toBe('Limite de 30 mensagens por dia atingido. Volte amanhã.');
	});

	it('mensagem curta demais é recusada com explicação', async () => {
		const r = await conversar(tk.membro!, [pessoa('oi')]);
		expect(r.status).toBe(400);
		expect((await r.json()).erro).toBe('Escreva a mensagem.');
	});
});
