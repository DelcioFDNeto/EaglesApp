/**
 * Ações exclusivas da conta Master (admin):
 *   1. Exclusão permanente de pessoas sem histórico financeiro/auditoria;
 *   2. Retirar liderança diretamente (sem exigir sucessor);
 *   3. Definir permissões RBAC do papel Líder.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	auditLog,
	financeCategory,
	financeTransaction,
	group as groupTable,
	groupMember as groupMemberTable,
	mandatoLider,
	person as personTable,
	personProfile,
	personRole as personRoleTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { resetEnvCache } from '../../src/lib/server/env';
import { loadActor } from '../../src/lib/server/policy/actor';
import { can } from '../../src/lib/server/policy/policy';

import * as excluirPermanenteRoute from '../../src/routes/api/pessoas/[id]/excluir-permanente/+server';
import * as removerRoute from '../../src/routes/api/pessoas/[id]/remover/+server';
import * as removidasRoute from '../../src/routes/api/pessoas/removidas/+server';
import * as liderancaRoute from '../../src/routes/api/lideranca/+server';
import * as retirarLiderancaRoute from '../../src/routes/api/lideranca/retirar/+server';
import * as papeisRoute from '../../src/routes/api/admin/papeis/+server';
import * as papelIdRoute from '../../src/routes/api/admin/papeis/[id]/+server';

let ctx: BancoDeTeste;
let masterId: string;
let liderId: string;
let membroId: string;
let grupoId: string;
let categoriaId: string;
let tokenMaster: string;
let tokenLider: string;
let tokenMembro: string;

function evento(
	method: string,
	path: string,
	opts: { token?: string; body?: unknown; params?: Record<string, string> } = {}
) {
	return {
		request: new Request(`https://app.eagles.test${path}`, {
			method,
			headers: {
				'Content-Type': 'application/json',
				...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {})
			},
			body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
		}),
		params: opts.params ?? {},
		locals: {},
		url: new URL(`https://app.eagles.test${path}`),
		getClientAddress: () => '203.0.113.77'
	} as any;
}

async function criarPessoaSemHash(
	nome: string,
	papel: string,
	escopo: 'global' | 'self' = 'self',
	email?: string
) {
	const [p] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: nome })
		.returning({ id: personTable.id });
	if (email) {
		await ctx.db.insert(userAccountTable).values({ personId: p!.id, email });
	}
	await ctx.db
		.insert(personProfile)
		.values({ personId: p!.id, status: papel === 'master' ? 'lider' : papel });
	await ctx.db.insert(personRoleTable).values({
		personId: p!.id,
		roleId: ctx.papeis[papel]!,
		scopeType: escopo,
		scopeId: null
	});
	return p!.id;
}

describe('Ações exclusivas do Master (exclusão permanente, retirar liderança e RBAC do Líder)', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();

		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const [g] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'Subgrupo Teste', slug: 'subgrupo-teste' })
			.returning({ id: groupTable.id });
		grupoId = g!.id;

		const [cat] = await ctx.db
			.insert(financeCategory)
			.values({
				teamId: ctx.teamId,
				name: 'Contribuição',
				slug: 'contribuicao',
				kind: 'entrada'
			})
			.returning({ id: financeCategory.id });
		categoriaId = cat!.id;

		masterId = await criarPessoaSemHash('Dev Master', 'master', 'global', 'dev@eagles.test');
		liderId = await criarPessoaSemHash('Ana Líder', 'membro', 'self', 'ana@eagles.test');
		membroId = await criarPessoaSemHash('João Membro', 'membro', 'self', 'joao@eagles.test');

		tokenMaster = await tokenPara(ctx.db, masterId);
		tokenMembro = await tokenPara(ctx.db, membroId);

		// Nomeia Ana como líder com mandato oficial de 2 anos.
		const nomear = await liderancaRoute.POST(
			evento('POST', '/api/lideranca', {
				token: tokenMaster,
				body: { personId: liderId }
			})
		);
		expect(nomear.status).toBe(201);
		tokenLider = await tokenPara(ctx.db, liderId);
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	describe('exclusão permanente', () => {
		it('recusa para líder e membro (403) e impede excluir a si mesmo ou líder ativo', async () => {
			const semHistoricoId = await criarPessoaSemHash('Visitante Temporário', 'visitante', 'self');

			const porLider = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${semHistoricoId}/excluir-permanente`, {
					token: tokenLider,
					params: { id: semHistoricoId }
				})
			);
			expect(porLider.status).toBe(403);
			expect((await porLider.json()).codigo).toBe('apenas_master');

			const porMembro = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${semHistoricoId}/excluir-permanente`, {
					token: tokenMembro,
					params: { id: semHistoricoId }
				})
			);
			expect(porMembro.status).toBe(403);

			const siMesmo = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${masterId}/excluir-permanente`, {
					token: tokenMaster,
					params: { id: masterId }
				})
			);
			expect(siMesmo.status).toBe(400);

			const liderAtivo = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${liderId}/excluir-permanente`, {
					token: tokenMaster,
					params: { id: liderId }
				})
			);
			expect(liderAtivo.status).toBe(409);
			expect((await liderAtivo.json()).codigo).toBe('alvo_lideranca');

			// Master consegue excluir definitivamente o cadastro limpo e grava auditoria.
			await ctx.db.insert(groupMemberTable).values({ groupId: grupoId, personId: semHistoricoId });
			const ok = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${semHistoricoId}/excluir-permanente`, {
					token: tokenMaster,
					params: { id: semHistoricoId },
					body: { motivo: 'Cadastro de teste duplicado' }
				})
			);
			expect(ok.status).toBe(200);
			expect(
				await ctx.db.select().from(personTable).where(eq(personTable.id, semHistoricoId))
			).toHaveLength(0);

			const [reg] = await ctx.db
				.select()
				.from(auditLog)
				.where(
					and(
						eq(auditLog.action, 'person.excluida_permanentemente'),
						eq(auditLog.entityId, semHistoricoId)
					)
				)
				.orderBy(desc(auditLog.at))
				.limit(1);
			expect(reg?.actorPersonId).toBe(masterId);
			expect(reg?.after).toEqual({ motivo: 'Cadastro de teste duplicado' });
		});

		it('também exclui permanentemente quem já está em "Pessoas removidas" e expõe ehMaster', async () => {
			const duplicadoId = await criarPessoaSemHash('Pessoa Duplicada', 'visitante', 'self');

			const rem = await removerRoute.POST(
				evento('POST', `/api/pessoas/${duplicadoId}/remover`, {
					token: tokenLider,
					params: { id: duplicadoId },
					body: { motivo: 'Duplicata' }
				})
			);
			expect(rem.status).toBe(200);

			const vistaLider = await (
				await removidasRoute.GET(evento('GET', '/api/pessoas/removidas', { token: tokenLider }))
			).json();
			expect(vistaLider.ehMaster).toBe(false);

			const vistaMaster = await (
				await removidasRoute.GET(evento('GET', '/api/pessoas/removidas', { token: tokenMaster }))
			).json();
			expect(vistaMaster.ehMaster).toBe(true);
			expect(vistaMaster.removidas.some((r: any) => r.id === duplicadoId)).toBe(true);

			const exc = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${duplicadoId}/excluir-permanente`, {
					token: tokenMaster,
					params: { id: duplicadoId }
				})
			);
			expect(exc.status).toBe(200);
			expect(
				await ctx.db.select().from(personTable).where(eq(personTable.id, duplicadoId))
			).toHaveLength(0);
		});

		it('bloqueia exclusão permanente quando há histórico financeiro ou registros na auditoria', async () => {
			const comFinanceiroId = await criarPessoaSemHash('Contribuinte Real', 'membro', 'self');
			await ctx.db.insert(financeTransaction).values({
				teamId: ctx.teamId,
				categoryId: categoriaId,
				kind: 'entrada',
				amountCents: 5000,
				occurredAt: new Date(),
				description: 'Contribuição mensal',
				responsiblePersonId: liderId,
				personId: comFinanceiroId
			});

			const bloqueadoFin = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${comFinanceiroId}/excluir-permanente`, {
					token: tokenMaster,
					params: { id: comFinanceiroId }
				})
			);
			expect(bloqueadoFin.status).toBe(409);
			const corpoFin = await bloqueadoFin.json();
			expect(corpoFin.codigo).toBe('possui_historico');
			expect(corpoFin.impedimentos.some((m: string) => m.includes('financeiro'))).toBe(true);
			expect(
				await ctx.db.select().from(personTable).where(eq(personTable.id, comFinanceiroId))
			).toHaveLength(1);

			const comAuditoriaId = await criarPessoaSemHash('Usuário Ativo', 'membro', 'self');
			await ctx.db.insert(auditLog).values({
				teamId: ctx.teamId,
				actorPersonId: comAuditoriaId,
				action: 'auth.login',
				entity: 'session'
			});

			const bloqueadoAud = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${comAuditoriaId}/excluir-permanente`, {
					token: tokenMaster,
					params: { id: comAuditoriaId }
				})
			);
			expect(bloqueadoAud.status).toBe(409);
			const corpoAud = await bloqueadoAud.json();
			expect(corpoAud.codigo).toBe('possui_historico');
			expect(corpoAud.impedimentos.some((m: string) => m.includes('auditoria'))).toBe(true);
			expect(
				await ctx.db.select().from(personTable).where(eq(personTable.id, comAuditoriaId))
			).toHaveLength(1);
		});
	});

	describe('definir permissões RBAC do papel Líder (somente Master)', () => {
		it('expõe podeEditarPermissoes só ao Master e aplica mudança no papel Líder imediatamente', async () => {
			const listaLider = await (
				await papeisRoute.GET(evento('GET', '/api/admin/papeis', { token: tokenLider }))
			).json();
			expect(listaLider.ehMaster).toBe(false);
			expect(listaLider.papeis.find((r: any) => r.key === 'lider').podeEditarPermissoes).toBe(
				false
			);

			const listaMaster = await (
				await papeisRoute.GET(evento('GET', '/api/admin/papeis', { token: tokenMaster }))
			).json();
			expect(listaMaster.ehMaster).toBe(true);
			const papelLider = listaMaster.papeis.find((r: any) => r.key === 'lider');
			const papelMaster = listaMaster.papeis.find((r: any) => r.key === 'master');
			expect(papelLider.podeEditarPermissoes).toBe(true);
			expect(papelMaster.podeEditarPermissoes).toBe(false);

			const originais: string[] = papelLider.permissions;
			const semAccountManage = originais.filter((p) => p !== 'account.manage');

			// Master remove account.manage do papel Líder.
			const editar = await papelIdRoute.PUT(
				evento('PUT', `/api/admin/papeis/${papelLider.id}`, {
					token: tokenMaster,
					params: { id: papelLider.id },
					body: { permissions: semAccountManage }
				})
			);
			expect(editar.status).toBe(200);

			const atorLiderSem = await loadActor(ctx.db, liderId);
			expect(can(atorLiderSem, 'account.manage')).toBe(false);
			expect(can(atorLiderSem, 'rbac.manage')).toBe(true);

			// Master restaura account.manage no papel Líder.
			const restaurar = await papelIdRoute.PUT(
				evento('PUT', `/api/admin/papeis/${papelLider.id}`, {
					token: tokenMaster,
					params: { id: papelLider.id },
					body: { permissions: originais }
				})
			);
			expect(restaurar.status).toBe(200);
			const atorLiderCom = await loadActor(ctx.db, liderId);
			expect(can(atorLiderCom, 'account.manage')).toBe(true);
		});
	});

	describe('retirar liderança (somente Master)', () => {
		it('bloqueia líder (403) e permite ao Master retirar liderança imediatamente sem sucessor', async () => {
			const porLider = await retirarLiderancaRoute.POST(
				evento('POST', '/api/lideranca/retirar', {
					token: tokenLider,
					body: { personId: liderId }
				})
			);
			expect(porLider.status).toBe(403);
			expect((await porLider.json()).codigo).toBe('apenas_master');

			const porMaster = await retirarLiderancaRoute.POST(
				evento('POST', '/api/lideranca/retirar', {
					token: tokenMaster,
					body: { personId: liderId }
				})
			);
			expect(porMaster.status).toBe(200);

			// Mandato foi encerrado e Ana voltou a ser membro.
			const abertos = await ctx.db
				.select()
				.from(mandatoLider)
				.where(and(eq(mandatoLider.personId, liderId), isNull(mandatoLider.encerradoEm)));
			expect(abertos).toHaveLength(0);

			const atorExLider = await loadActor(ctx.db, liderId);
			expect(atorExLider?.assignments.map((a) => a.roleKey)).toEqual(['membro']);

			// Tentar retirar novamente devolve 404.
			const deNovo = await retirarLiderancaRoute.POST(
				evento('POST', '/api/lideranca/retirar', {
					token: tokenMaster,
					body: { personId: liderId }
				})
			);
			expect(deNovo.status).toBe(404);
			expect((await deNovo.json()).codigo).toBe('nao_e_lider');
		});
	});
});
