/**
 * Cenário comum dos testes do financeiro com painel: PGlite migrado, os dados
 * iniciais (categorias, Conta e Espécie) e três pessoas — líder, conselheira com
 * escopo global e membro.
 */
import { eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './banco';
import { tokenPara } from './token';
import { setTestDatabase } from '../../../src/lib/server/db';
import { resetEnvCache } from '../../../src/lib/server/env';
import { hashPassword } from '../../../src/lib/server/auth/password';
import {
	financeAccount,
	financeCategory,
	person,
	personRole,
	userAccount
} from '../../../src/lib/server/db/schema';
import {
	garantirCategoriasIniciais,
	garantirDadosFinanceiros
} from '../../../src/lib/server/financeiro/categorias-iniciais';

export function req(method: string, path: string, token: string, body?: unknown): Request {
	return new Request(`https://app.eagles.test${path}`, {
		method,
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
		body: body !== undefined ? JSON.stringify(body) : undefined
	});
}

let hashCompartilhado: Promise<string> | null = null;

/** Pessoa com conta de usuário, um papel e um token de sessão viva. */
export async function criarPessoaComPapel(
	ctx: BancoDeTeste,
	nome: string,
	email: string,
	roleKey: string,
	/** `{ grupo }`: o papel vale só nesse subgrupo (como o conselheiro de um PG). */
	scope: 'global' | 'self' | { grupo: string } = 'global'
): Promise<{ id: string; token: string }> {
	hashCompartilhado ??= hashPassword('senha12345');
	const [p] = await ctx.db
		.insert(person)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: person.id });
	await ctx.db
		.insert(userAccount)
		.values({ personId: p!.id, email, passwordHash: await hashCompartilhado });
	const roleId = ctx.papeis[roleKey];
	if (!roleId) throw new Error(`papel ${roleKey} não existe`);
	await ctx.db
		.insert(personRole)
		.values(
			typeof scope === 'string'
				? { personId: p!.id, roleId, scopeType: scope, scopeId: null }
				: { personId: p!.id, roleId, scopeType: 'group', scopeId: scope.grupo }
		);
	return { id: p!.id, token: await tokenPara(ctx.db, p!.id) };
}

export type CenarioFinanceiro = {
	ctx: BancoDeTeste;
	pessoas: { lider: string; conselheira: string; membro: string };
	tokens: { lider: string; conselheira: string; membro: string };
	/** slug → id */
	categorias: Record<string, string>;
	/** nome → id */
	contas: Record<string, string>;
	fechar: () => Promise<void>;
};

export async function montarCenarioFinanceiro(): Promise<CenarioFinanceiro> {
	process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
	process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
	process.env.NODE_ENV = 'test';
	resetEnvCache();

	const ctx = await criarBancoDeTeste();
	setTestDatabase(ctx.db);
	await garantirCategoriasIniciais(ctx.db, ctx.teamId);
	await garantirDadosFinanceiros(ctx.db, ctx.teamId);

	const lider = await criarPessoaComPapel(ctx, 'Líder Ana', 'ana@eagles.test', 'lider');
	const conselheira = await criarPessoaComPapel(
		ctx,
		'Conselheira Marina',
		'marina@eagles.test',
		'conselheiro'
	);
	const membro = await criarPessoaComPapel(
		ctx,
		'Membro João',
		'joao@eagles.test',
		'membro',
		'self'
	);

	const categorias = await ctx.db
		.select({ id: financeCategory.id, slug: financeCategory.slug })
		.from(financeCategory)
		.where(eq(financeCategory.teamId, ctx.teamId));
	const contas = await ctx.db
		.select({ id: financeAccount.id, name: financeAccount.name })
		.from(financeAccount)
		.where(eq(financeAccount.teamId, ctx.teamId));

	return {
		ctx,
		pessoas: { lider: lider.id, conselheira: conselheira.id, membro: membro.id },
		tokens: { lider: lider.token, conselheira: conselheira.token, membro: membro.token },
		categorias: Object.fromEntries(categorias.map((c) => [c.slug, c.id])),
		contas: Object.fromEntries(contas.map((c) => [c.name, c.id])),
		fechar: async () => {
			setTestDatabase(null);
			await ctx.fechar();
		}
	};
}
