/**
 * Onda 4 — o caminho com LLM externo NÃO vaza dado: o que sai do servidor é
 * só o que a pessoa vê, pseudonimizado. O provedor é substituído por um
 * falso que registra o que receberia — nenhuma chamada de rede acontece.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { tokenPara } from './helpers/token';
import { resetEnvCache } from '../../src/lib/server/env';

const enviados: Array<{ pergunta: string; contexto: unknown }> = [];
let respostaFalsa:
	| { ok: true; texto: string; modelo: string; tokens: number }
	| { ok: false; motivo: 'indisponivel' } = {
	ok: true,
	texto: '',
	modelo: 'claude-opus-5-5',
	tokens: 10
};

vi.mock('../../src/lib/server/ia/provedor', () => ({
	configProvedor: () => ({
		IA_PROVEDOR: 'anthropic',
		IA_MODELO: 'claude-opus-5-5',
		IA_ESFORCO: 'medium',
		IA_TIMEOUT_MS: 30_000,
		ativo: true
	}),
	perguntarAoLlm: async (pergunta: string, contexto: unknown) => {
		enviados.push({ pergunta, contexto });
		return respostaFalsa;
	}
}));

import * as perguntarRoute from '../../src/routes/api/ia/perguntar/+server';

const hashDeTeste = hashPassword('senha12345');
let ctx: BancoDeTeste;
const id: Record<string, string> = {};
const tk: Record<string, string> = {};

function chamar(token: string, body: unknown) {
	return {
		request: new Request('https://app.eagles.test/api/ia/perguntar', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
			body: JSON.stringify(body)
		}),
		params: {},
		locals: {},
		getClientAddress: () => '127.0.0.1'
	} as any;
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

describe('perguntas ao assistente com LLM externo', () => {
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
				titulo: 'Ligar para Joao sobre o retiro',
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

		tk.lider = await tokenPara(ctx.db, id.lider!);
		tk.membro = await tokenPara(ctx.db, id.membro!);
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('o contexto enviado é pseudonimizado, sem contato, e o servidor revela os nomes na volta', async () => {
		respostaFalsa = {
			ok: true,
			texto: 'A tarefa de [P1] está aberta.',
			modelo: 'claude-opus-5-5',
			tokens: 42
		};
		const res = await perguntarRoute.POST(
			chamar(tk.lider!, { pergunta: 'Quais tarefas estão abertas?' })
		);
		const d = await res.json();

		const enviado = JSON.stringify(enviados.at(-1)!.contexto);
		expect(enviado).not.toMatch(/Joao|Ana Souza|Lima/);
		expect(enviado).not.toContain('98888');
		expect(enviado).toContain('[P');
		// Nome no meio do texto livre também vira marcador.
		expect(enviado).toContain('Ligar para [P');

		expect(d.provedor).toBe('anthropic');
		expect(d.resposta).not.toContain('[P1]');
		expect(d.resposta).toMatch(/Membro Joao Lima|Lider Ana Souza/);
	});

	it('pergunta livre leva só os tópicos permitidos; os outros vão como "sem_permissao"', async () => {
		respostaFalsa = { ok: true, texto: 'ok', modelo: 'claude-opus-5-5', tokens: 1 };
		await perguntarRoute.POST(chamar(tk.membro!, { pergunta: 'Me conta como está tudo' }));
		const contexto = enviados.at(-1)!.contexto as { topicos: Record<string, unknown> };
		expect(Object.keys(contexto.topicos).sort()).toEqual(
			['agenda', 'atencao', 'escalas', 'financeiro', 'frequencia', 'pessoas', 'tarefas'].sort()
		);
		expect(contexto.topicos.financeiro).toBe('sem_permissao');
		expect(contexto.topicos.atencao).toBe('sem_permissao');
		expect(contexto.topicos.pessoas).toBe('sem_permissao');
		expect(JSON.stringify(contexto)).not.toContain('123,45');
		// O membro vê só a própria tarefa.
		expect((contexto.topicos.tarefas as unknown[]).length).toBe(1);
	});

	it('menor sem consentimento de IA não entra em nenhum dado enviado', async () => {
		respostaFalsa = { ok: true, texto: 'ok', modelo: 'claude-opus-5-5', tokens: 1 };
		await perguntarRoute.POST(chamar(tk.lider!, { pergunta: 'Quem está sumido?' }));
		const enviado = JSON.stringify(enviados.at(-1)!.contexto);
		expect(enviado).not.toContain('Pedrinho');
		const atencao = (enviados.at(-1)!.contexto as { topicos: { atencao: unknown[] } }).topicos
			.atencao;
		// Só o membro adulto, sem presença em 60 dias (a líder também está sem presença).
		expect(atencao.length).toBe(2);
	});

	it('provedor fora do ar: cai no determinístico e avisa', async () => {
		respostaFalsa = { ok: false, motivo: 'indisponivel' };
		const d = await (
			await perguntarRoute.POST(chamar(tk.lider!, { pergunta: 'Qual o saldo?' }))
		).json();
		expect(d.provedor).toBe('deterministico');
		expect(d.aviso).toContain('indisponível');
		expect(d.resposta).toContain('R$');
	});
});
