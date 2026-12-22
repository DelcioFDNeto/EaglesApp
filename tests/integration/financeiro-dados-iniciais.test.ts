/**
 * Dados do financeiro com painel (spec 2026-12-05, seção 9): as contas Conta e
 * Espécie, a categoria Vendas e as categorias de sistema (saldo inicial e "entre
 * contas"). Equipes novas nascem com eles; as que já existem recebem pela
 * migração 0030, só o que faltar.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asc, eq, sql } from 'drizzle-orm';
import {
	financeAccount,
	financeCategory,
	financeTransaction,
	team
} from '../../src/lib/server/db/schema';
import { garantirDadosFinanceiros } from '../../src/lib/server/financeiro/categorias-iniciais';
import * as categoriaRoute from '../../src/routes/api/financeiro/categorias/[id]/+server';
import { motivoDaRecusa } from './helpers/banco';
import { montarCenarioFinanceiro, req, type CenarioFinanceiro } from './helpers/financeiro';

let c: CenarioFinanceiro;

beforeAll(async () => {
	c = await montarCenarioFinanceiro();
}, 60_000);

afterAll(async () => {
	await c?.fechar();
});

async function novaEquipe(slug: string) {
	const [criada] = await c.ctx.db
		.insert(team)
		.values({ slug, name: slug })
		.returning({ id: team.id });
	return criada!.id;
}

async function contasDa(teamId: string) {
	return c.ctx.db
		.select({ name: financeAccount.name, kind: financeAccount.kind })
		.from(financeAccount)
		.where(eq(financeAccount.teamId, teamId))
		.orderBy(asc(financeAccount.name));
}

async function slugsDa(teamId: string) {
	const linhas = await c.ctx.db
		.select({ slug: financeCategory.slug })
		.from(financeCategory)
		.where(eq(financeCategory.teamId, teamId))
		.orderBy(asc(financeCategory.slug));
	return linhas.map((l) => l.slug);
}

/** Só os INSERT da 0030, como a produção roda: um comando por bloco. */
async function rodarInsertsDa0030() {
	const arquivo = join(process.cwd(), 'src/lib/server/db/migrations/0030_financeiro_painel.sql');
	for (const bloco of readFileSync(arquivo, 'utf8').split('--> statement-breakpoint')) {
		const semComentarios = bloco.replace(/^\s*--.*$/gm, '').trim();
		if (/^INSERT/i.test(semComentarios)) await c.ctx.db.execute(sql.raw(bloco));
	}
}

const CONTAS_INICIAIS = [
	{ name: 'Conta', kind: 'banco' },
	{ name: 'Espécie', kind: 'especie' }
];

describe('dados iniciais do financeiro com painel', () => {
	it('equipe nova nasce com Conta, Espécie, Vendas e as categorias de sistema', async () => {
		expect(await contasDa(c.ctx.teamId)).toEqual(CONTAS_INICIAIS);
		const categorias = await c.ctx.db
			.select({ slug: financeCategory.slug, systemKind: financeCategory.systemKind })
			.from(financeCategory)
			.where(eq(financeCategory.teamId, c.ctx.teamId));
		const porSlug = Object.fromEntries(categorias.map((x) => [x.slug, x.systemKind]));
		expect(porSlug).toMatchObject({
			vendas: null,
			contribuicoes: null,
			'saldo-inicial': 'saldo_inicial',
			'entre-contas-entrada': 'transferencia',
			'entre-contas-saida': 'transferencia'
		});
	});

	it('rodar de novo não duplica e não mexe no que a equipe criou', async () => {
		const teamId = await novaEquipe('equipe-com-caixa');
		await c.ctx.db
			.insert(financeAccount)
			.values({ teamId, name: 'Caixa da tesouraria', kind: 'caixa' });
		await garantirDadosFinanceiros(c.ctx.db, teamId);
		await garantirDadosFinanceiros(c.ctx.db, teamId);
		expect(await contasDa(teamId)).toEqual([{ name: 'Caixa da tesouraria', kind: 'caixa' }]);
		expect(await slugsDa(teamId)).toEqual([
			'entre-contas-entrada',
			'entre-contas-saida',
			'saldo-inicial',
			'vendas'
		]);

		const antes = await slugsDa(c.ctx.teamId);
		await garantirDadosFinanceiros(c.ctx.db, c.ctx.teamId);
		expect(await slugsDa(c.ctx.teamId)).toEqual(antes);
		expect(await contasDa(c.ctx.teamId)).toEqual(CONTAS_INICIAIS);
	});

	it('a migração 0030 completa uma equipe que já existia', async () => {
		const teamId = await novaEquipe('equipe-antiga');
		await c.ctx.db
			.insert(financeCategory)
			.values({ teamId, name: 'Contribuições', slug: 'contribuicoes', kind: 'entrada' });

		await rodarInsertsDa0030();
		await rodarInsertsDa0030();

		expect(await slugsDa(teamId)).toEqual([
			'contribuicoes',
			'entre-contas-entrada',
			'entre-contas-saida',
			'saldo-inicial',
			'vendas'
		]);
		expect(await contasDa(teamId)).toEqual(CONTAS_INICIAIS);
	});

	it('o gatilho barra trocar o mês de referência na aprovação', async () => {
		const [mov] = await c.ctx.db
			.insert(financeTransaction)
			.values({
				teamId: c.ctx.teamId,
				categoryId: c.categorias['materiais']!,
				kind: 'saida',
				amountCents: 1000,
				occurredAt: new Date(),
				description: 'Teste do gatilho',
				responsiblePersonId: c.pessoas.lider,
				status: 'pendente_aprovacao',
				referenceMonth: '2026-12'
			})
			.returning({ id: financeTransaction.id });

		const recusa = await motivoDaRecusa(
			c.ctx.db
				.update(financeTransaction)
				.set({ status: 'confirmada', referenceMonth: '2026-11' })
				.where(eq(financeTransaction.id, mov!.id))
		);
		expect(recusa).toMatch(/imutável/);

		await c.ctx.db
			.update(financeTransaction)
			.set({ status: 'confirmada' })
			.where(eq(financeTransaction.id, mov!.id));
		const [depois] = await c.ctx.db
			.select({ status: financeTransaction.status, mes: financeTransaction.referenceMonth })
			.from(financeTransaction)
			.where(eq(financeTransaction.id, mov!.id));
		expect(depois).toEqual({ status: 'confirmada', mes: '2026-12' });
	});

	it('categoria de sistema não se edita nem se apaga', async () => {
		const id = c.categorias['saldo-inicial']!;
		const put = await categoriaRoute.PUT({
			request: req('PUT', `/api/financeiro/categorias/${id}`, c.tokens.lider, {
				name: 'Outro nome'
			}),
			params: { id },
			locals: {}
		} as never);
		expect(put.status).toBe(400);
		expect((await put.json()).erro).toBe('Categoria do sistema não pode ser alterada.');

		const del = await categoriaRoute.DELETE({
			request: req('DELETE', `/api/financeiro/categorias/${id}`, c.tokens.lider),
			params: { id },
			locals: {}
		} as never);
		expect(del.status).toBe(400);
		expect((await del.json()).erro).toBe('Categoria do sistema não pode ser alterada.');
	});
});
