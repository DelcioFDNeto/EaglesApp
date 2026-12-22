/**
 * Ações exclusivas da conta Master (admin):
 *   1. Exclusão permanente de pessoas sem histórico financeiro/auditoria;
 *   2. Retirar liderança diretamente (sem exigir sucessor);
 *   3. Definir permissões RBAC do papel Líder.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { comCorrida, criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	auditLog,
	cadastroRecebido,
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

import * as anonimizarRoute from '../../src/routes/api/pessoas/[id]/anonimizar/+server';
import * as excluirPermanenteRoute from '../../src/routes/api/pessoas/[id]/excluir-permanente/+server';
import * as removerRoute from '../../src/routes/api/pessoas/[id]/remover/+server';
import * as restaurarRoute from '../../src/routes/api/pessoas/[id]/restaurar/+server';
import * as removidasRoute from '../../src/routes/api/pessoas/removidas/+server';
import * as pessoasRoute from '../../src/routes/api/pessoas/+server';
import * as recebidoIdRoute from '../../src/routes/api/cadastro/recebidos/[id]/+server';
import * as aprovarRecebidoRoute from '../../src/routes/api/cadastro/recebidos/[id]/aprovar/+server';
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

		it('um lançamento feito durante a exclusão também a impede, e o cadastro fica como estava', async () => {
			const pessoaId = await criarPessoaSemHash('Contribuinte Recente', 'membro', 'self');
			setTestDatabase(
				comCorrida(ctx.db, () =>
					ctx.db.insert(financeTransaction).values({
						teamId: ctx.teamId,
						categoryId: categoriaId,
						kind: 'entrada',
						amountCents: 5000,
						occurredAt: new Date(),
						description: 'Contribuição mensal',
						responsiblePersonId: pessoaId
					})
				)
			);
			try {
				const res = await excluirPermanenteRoute.POST(
					evento('POST', `/api/pessoas/${pessoaId}/excluir-permanente`, {
						token: tokenMaster,
						params: { id: pessoaId }
					})
				);
				expect(res.status).toBe(409);
				expect(await res.json()).toMatchObject({
					codigo: 'possui_historico',
					impedimentos: ['registros vinculados no banco']
				});
			} finally {
				setTestDatabase(ctx.db);
			}
			const [pessoa] = await ctx.db.select().from(personTable).where(eq(personTable.id, pessoaId));
			expect(pessoa).toMatchObject({ fullName: 'Contribuinte Recente', anonymizedAt: null });
		});
	});

	describe('anonimização definitiva (LGPD, somente Master) e prevenção de duplicados', () => {
		it('anonimiza cadastro com histórico financeiro e auditoria, libera contato e remove de Pessoas removidas', async () => {
			const alvoId = await criarPessoaSemHash(
				'Carlos Histórico',
				'membro',
				'self',
				'carlos.hist@eagles.test'
			);
			await ctx.db
				.update(userAccountTable)
				.set({ phone: '91984928535' })
				.where(eq(userAccountTable.personId, alvoId));
			await ctx.db
				.update(personProfile)
				.set({ phone: '91984928535', email: 'carlos.hist@eagles.test' })
				.where(eq(personProfile.personId, alvoId));
			await ctx.db.insert(financeTransaction).values({
				teamId: ctx.teamId,
				categoryId: categoriaId,
				kind: 'entrada',
				amountCents: 2500,
				occurredAt: new Date(),
				description: 'Oferta teste',
				responsiblePersonId: liderId,
				personId: alvoId
			});
			await ctx.db.insert(auditLog).values({
				teamId: ctx.teamId,
				actorPersonId: alvoId,
				action: 'auth.login',
				entity: 'session'
			});

			// Líder não anonimiza (403).
			const porLider = await anonimizarRoute.POST(
				evento('POST', `/api/pessoas/${alvoId}/anonimizar`, {
					token: tokenLider,
					params: { id: alvoId }
				})
			);
			expect(porLider.status).toBe(403);

			// Exclusão física falha por histórico (409), mas anonimização definitiva conclui (200).
			const fis = await excluirPermanenteRoute.POST(
				evento('POST', `/api/pessoas/${alvoId}/excluir-permanente`, {
					token: tokenMaster,
					params: { id: alvoId }
				})
			);
			expect(fis.status).toBe(409);

			const anon = await anonimizarRoute.POST(
				evento('POST', `/api/pessoas/${alvoId}/anonimizar`, {
					token: tokenMaster,
					params: { id: alvoId },
					body: { motivo: 'Pedido LGPD' }
				})
			);
			expect(anon.status).toBe(200);

			const [p] = await ctx.db.select().from(personTable).where(eq(personTable.id, alvoId));
			expect(p?.fullName).toBe('Cadastro excluído');
			expect(p?.deletedAt).not.toBeNull();
			expect(p?.anonymizedAt).not.toBeNull();
			expect(
				await ctx.db.select().from(userAccountTable).where(eq(userAccountTable.personId, alvoId))
			).toHaveLength(0);
			expect(
				await ctx.db.select().from(personProfile).where(eq(personProfile.personId, alvoId))
			).toHaveLength(0);

			// Financeiro e auditoria permanecem íntegros; não aparece em removidas nem restaura.
			expect(
				await ctx.db
					.select()
					.from(financeTransaction)
					.where(eq(financeTransaction.personId, alvoId))
			).toHaveLength(1);
			const removidas = await (
				await removidasRoute.GET(evento('GET', '/api/pessoas/removidas', { token: tokenMaster }))
			).json();
			expect(removidas.removidas.some((r: any) => r.id === alvoId)).toBe(false);
			const tentarRestaurar = await restaurarRoute.POST(
				evento('POST', `/api/pessoas/${alvoId}/restaurar`, {
					token: tokenMaster,
					params: { id: alvoId },
					body: {}
				})
			);
			expect(tentarRestaurar.status).toBe(404);

			// O mesmo telefone e e-mail ficaram livres para novo cadastro sem acusar duplicidade.
			const novo = await pessoasRoute.POST(
				evento('POST', '/api/pessoas', {
					token: tokenMaster,
					body: {
						nome: 'Carlos Novo Cadastro',
						telefone: '(91) 98492-8535',
						email: 'carlos.hist@eagles.test'
					}
				})
			);
			expect(novo.status).toBe(201);
		});

		it('detecta pessoa removida no cadastro manual (contato em uso e semelhança) e permite homônimo explícito', async () => {
			// Caso 1: removida COM conta (conflito de contato bloqueante com contexto de removida).
			const comContaId = await criarPessoaSemHash(
				'Délcio Removido Conta',
				'visitante',
				'self',
				'delcio.rem@eagles.test'
			);
			await ctx.db
				.update(userAccountTable)
				.set({ phone: '91981112233' })
				.where(eq(userAccountTable.personId, comContaId));
			await removerRoute.POST(
				evento('POST', `/api/pessoas/${comContaId}/remover`, {
					token: tokenMaster,
					params: { id: comContaId }
				})
			);

			const dupContato = await pessoasRoute.POST(
				evento('POST', '/api/pessoas', {
					token: tokenMaster,
					body: { nome: 'Outro Nome', telefone: '(91) 98111-2233' }
				})
			);
			expect(dupContato.status).toBe(409);
			const corpoDup = await dupContato.json();
			expect(corpoDup.codigo).toBe('pessoa_removida_encontrada');
			expect(corpoDup.contatoBloqueado).toBe(true);
			expect(corpoDup.removida.id).toBe(comContaId);
			expect(corpoDup.erro).toContain('cadastro removido de Délcio Removido Conta');

			// Caso 2: removida SEM conta (telefone só no perfil / mesmo nome) → avisa e permite ignorar se homônimo.
			const semContaId = await criarPessoaSemHash('Rafael Homônimo', 'visitante', 'self');
			await ctx.db
				.update(personProfile)
				.set({ phone: '91982223344', whatsapp: '91982223344' })
				.where(eq(personProfile.personId, semContaId));
			await removerRoute.POST(
				evento('POST', `/api/pessoas/${semContaId}/remover`, {
					token: tokenMaster,
					params: { id: semContaId }
				})
			);

			const dupPerfil = await pessoasRoute.POST(
				evento('POST', '/api/pessoas', {
					token: tokenMaster,
					body: { nome: 'Rafael Homônimo', telefone: '(91) 98222-3344' }
				})
			);
			expect(dupPerfil.status).toBe(409);
			const corpoPerfil = await dupPerfil.json();
			expect(corpoPerfil.codigo).toBe('pessoa_removida_encontrada');
			expect(corpoPerfil.contatoBloqueado).toBe(false);
			expect(corpoPerfil.removida.id).toBe(semContaId);

			const homonimoOk = await pessoasRoute.POST(
				evento('POST', '/api/pessoas', {
					token: tokenMaster,
					body: {
						nome: 'Rafael Homônimo',
						telefone: '(91) 98222-3344',
						ignorarRemovida: true
					}
				})
			);
			expect(homonimoOk.status).toBe(201);
		});

		it('fila do cadastro pelo link detecta pessoa removida e permite restaurar e completar a ficha', async () => {
			const removidaLinkId = await criarPessoaSemHash('Paula Retorno', 'visitante', 'self');
			await ctx.db
				.update(personProfile)
				.set({ phone: '91983334455', whatsapp: '91983334455' })
				.where(eq(personProfile.personId, removidaLinkId));
			await removerRoute.POST(
				evento('POST', `/api/pessoas/${removidaLinkId}/remover`, {
					token: tokenLider,
					params: { id: removidaLinkId }
				})
			);

			const [ficha] = await ctx.db
				.insert(cadastroRecebido)
				.values({
					teamId: ctx.teamId,
					nome: 'Paula Retorno',
					telefone: '91983334455',
					email: 'paula.retorno@eagles.test',
					menor: false,
					respostas: {
						apelido: 'Paulinha',
						cep: '66055000',
						bairro: 'Nazaré',
						cidade: 'Belém',
						uf: 'PA',
						comoConheceu: 'amigo',
						convidadoPor: null,
						dias: [],
						turnos: [],
						temConducao: null,
						podeDarCarona: null,
						talentos: [],
						responsavel: null,
						draft: null
					}
				})
				.returning({ id: cadastroRecebido.id });

			const detalhe = await (
				await recebidoIdRoute.GET(
					evento('GET', `/api/cadastro/recebidos/${ficha!.id}`, {
						token: tokenLider,
						params: { id: ficha!.id }
					})
				)
			).json();
			expect(detalhe.podeRestaurar).toBe(true);
			expect(detalhe.duplicados).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						id: removidaLinkId,
						motivo: 'telefone',
						removida: true
					})
				])
			);

			const aprovar = await aprovarRecebidoRoute.POST(
				evento('POST', `/api/cadastro/recebidos/${ficha!.id}/aprovar`, {
					token: tokenLider,
					params: { id: ficha!.id },
					body: { pessoaExistenteId: removidaLinkId }
				})
			);
			expect(aprovar.status).toBe(200);
			const corpoApr = await aprovar.json();
			expect(corpoApr.restaurada).toBe(true);
			expect(corpoApr.personId).toBe(removidaLinkId);

			const [restaurada] = await ctx.db
				.select()
				.from(personTable)
				.where(eq(personTable.id, removidaLinkId));
			expect(restaurada?.deletedAt).toBeNull();
			const [perfil] = await ctx.db
				.select()
				.from(personProfile)
				.where(eq(personProfile.personId, removidaLinkId));
			expect(perfil?.bairro).toBe('Nazaré');
			expect(perfil?.apelido).toBe('Paulinha');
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
