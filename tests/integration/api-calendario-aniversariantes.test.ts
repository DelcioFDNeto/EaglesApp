/**
 * Testes de integração do módulo de Aniversariantes no Calendário e Notificações
 * contra Postgres real (PGlite) com todas as migrações (incluindo 0025_notificacao_aniversario).
 *
 * Cobre:
 *  - Parsing timezone-safe de `YYYY-MM-DD` (inclusive dia 01 do mês sem deslocar para o mês anterior);
 *  - Coalesce entre `person.birthDate` e `personProfile.birthDate` + pessoas sem `person_profile`;
 *  - Exclusão de Master e contas desativadas;
 *  - RBAC e LGPD por pessoa (`contato`, `dataNascimento`, `idade` e `podeAbrirPerfil`);
 *  - Constraint `notification_kind_valid` aceitando `'aniversario'`;
 *  - Múltiplos aniversariantes no mesmo dia + idempotência diária;
 *  - Filtro `GET /api/notificacoes?tipo=aniversario`;
 *  - Restrição de liderança e isolamento por equipe em `POST /api/calendario/aniversariantes/notificar`.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { setTestDatabase } from '../../src/lib/server/db';
import {
	featureFlag,
	group as groupTable,
	groupMember,
	notification,
	person as personTable,
	personProfile,
	personRole as personRoleTable,
	team as teamTable,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { hashPassword } from '../../src/lib/server/auth/password';
import { tokenPara } from './helpers/token';
import { resetEnvCache } from '../../src/lib/server/env';
import { gerarLembretesAniversario } from '../../src/lib/server/notificacoes/motor';

import * as aniversariantesRoute from '../../src/routes/api/calendario/aniversariantes/+server';
import * as notificarRoute from '../../src/routes/api/calendario/aniversariantes/notificar/+server';
import * as notificacoesRoute from '../../src/routes/api/notificacoes/+server';

let ctx: BancoDeTeste;

let grupoAId: string;
let grupoBId: string;

let liderId: string;
let conselheiroGrupoAId: string;
let membroDia1Id: string;
let menorDia15GrupoAId: string;
let membroDia15GrupoBId: string;
let desativadoDia15Id: string;
let masterDia15Id: string;
let visitanteId: string;

let tokenLider: string;
let tokenConselheiroGrupoA: string;
let tokenMembroDia1: string;
let tokenVisitante: string;

function req(method: string, path: string, token: string): Request {
	return new Request(`https://app.eagles.test${path}`, {
		method,
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${token}`
		}
	});
}

describe('Calendário — Aniversariantes, RBAC/LGPD e Notificações', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();

		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);

		const senhaHash = await hashPassword('senha12345');

		const [gA] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG Águia', slug: 'pg-aguia' })
			.returning({ id: groupTable.id });
		const [gB] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG Falcão', slug: 'pg-falcao' })
			.returning({ id: groupTable.id });
		grupoAId = gA!.id;
		grupoBId = gB!.id;

		// 1. Líder (global)
		const [lider] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Líder Ana', birthDate: '1992-08-10' })
			.returning({ id: personTable.id });
		liderId = lider!.id;
		await ctx.db.insert(userAccountTable).values({
			personId: liderId,
			email: 'ana@eagles.test',
			phone: '11999990001',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: liderId,
			roleId: ctx.papeis.lider!,
			scopeType: 'global',
			scopeId: null
		});

		// 2. Conselheiro restrito ao PG Águia (scopeType = 'group')
		const [cons] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Conselheiro Bruno', birthDate: '1994-09-20' })
			.returning({ id: personTable.id });
		conselheiroGrupoAId = cons!.id;
		await ctx.db.insert(userAccountTable).values({
			personId: conselheiroGrupoAId,
			email: 'bruno@eagles.test',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: conselheiroGrupoAId,
			roleId: ctx.papeis.conselheiro!,
			scopeType: 'group',
			scopeId: grupoAId
		});

		// 3. Membro nascido dia 01/05 — data APENAS em `person.birthDate` (SEM linha em `person_profile`)
		const [m1] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Lucas Primeiro', birthDate: '2000-05-01' })
			.returning({ id: personTable.id });
		membroDia1Id = m1!.id;
		await ctx.db.insert(userAccountTable).values({
			personId: membroDia1Id,
			email: 'lucas@eagles.test',
			phone: '11999990003',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: membroDia1Id,
			roleId: ctx.papeis.membro!,
			scopeType: 'self',
			scopeId: null
		});
		await ctx.db.insert(groupMember).values({
			groupId: grupoAId,
			personId: membroDia1Id,
			roleKey: 'membro'
		});

		// 4. Menor de idade nascido dia 15/05 — data APENAS em `person_profile.birthDate` (PG Águia)
		const [menor] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Sofia Menor', birthDate: null })
			.returning({ id: personTable.id });
		menorDia15GrupoAId = menor!.id;
		await ctx.db.insert(personProfile).values({
			personId: menorDia15GrupoAId,
			birthDate: '2009-05-15',
			apelido: 'Sofi',
			email: 'sofi.perfil@eagles.test',
			phone: '11999990004'
		});
		await ctx.db.insert(userAccountTable).values({
			personId: menorDia15GrupoAId,
			email: 'sofia@eagles.test',
			phone: '11999990004',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: menorDia15GrupoAId,
			roleId: ctx.papeis.membro!,
			scopeType: 'self',
			scopeId: null
		});
		await ctx.db.insert(groupMember).values({
			groupId: grupoAId,
			personId: menorDia15GrupoAId,
			roleKey: 'membro'
		});

		// 5. Segundo aniversariante no MESMO dia 15/05 (PG Falcão)
		const [m15b] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Mateus Quinze', birthDate: '1998-05-15' })
			.returning({ id: personTable.id });
		membroDia15GrupoBId = m15b!.id;
		await ctx.db.insert(personProfile).values({
			personId: membroDia15GrupoBId,
			birthDate: '1998-05-15',
			apelido: 'Mat'
		});
		await ctx.db.insert(userAccountTable).values({
			personId: membroDia15GrupoBId,
			email: 'mateus@eagles.test',
			phone: '11999990005',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: membroDia15GrupoBId,
			roleId: ctx.papeis.membro!,
			scopeType: 'self',
			scopeId: null
		});
		await ctx.db.insert(groupMember).values({
			groupId: grupoBId,
			personId: membroDia15GrupoBId,
			roleKey: 'membro'
		});

		// 6. Conta desativada em 15/05 — NÃO deve aparecer nem gerar notificação
		const [desat] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Inativo Quinze', birthDate: '1995-05-15' })
			.returning({ id: personTable.id });
		desativadoDia15Id = desat!.id;
		await ctx.db.insert(userAccountTable).values({
			personId: desativadoDia15Id,
			email: 'inativo@eagles.test',
			passwordHash: senhaHash,
			disabledAt: new Date()
		});

		// 7. Master em 15/05 — invisível para a equipe
		const [master] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Suporte Master', birthDate: '1990-05-15' })
			.returning({ id: personTable.id });
		masterDia15Id = master!.id;
		await ctx.db.insert(userAccountTable).values({
			personId: masterDia15Id,
			email: 'master@eagles.test',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: masterDia15Id,
			roleId: ctx.papeis.master!,
			scopeType: 'global',
			scopeId: null
		});

		// 8. Visitante
		const [vis] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Visitante Pedro' })
			.returning({ id: personTable.id });
		visitanteId = vis!.id;
		await ctx.db.insert(userAccountTable).values({
			personId: visitanteId,
			email: 'pedro@eagles.test',
			passwordHash: senhaHash
		});
		await ctx.db.insert(personRoleTable).values({
			personId: visitanteId,
			roleId: ctx.papeis.visitante!,
			scopeType: 'self',
			scopeId: null
		});

		tokenLider = await tokenPara(ctx.db, liderId);
		tokenConselheiroGrupoA = await tokenPara(ctx.db, conselheiroGrupoAId);
		tokenMembroDia1 = await tokenPara(ctx.db, membroDia1Id);
		tokenVisitante = await tokenPara(ctx.db, visitanteId);
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('bloqueia visitante em GET /api/calendario/aniversariantes (403)', async () => {
		const res = await aniversariantesRoute.GET({
			request: req('GET', '/api/calendario/aniversariantes?mes=5&ano=2026', tokenVisitante),
			url: new URL('https://app.eagles.test/api/calendario/aniversariantes?mes=5&ano=2026'),
			locals: {}
		} as never);
		expect(res.status).toBe(403);
	});

	it('lista aniversariantes do mês com dia 01 sem deslocamento de fuso, unindo person e person_profile e ocultando master/desativados', async () => {
		const res = await aniversariantesRoute.GET({
			request: req('GET', '/api/calendario/aniversariantes?mes=5&ano=2026', tokenLider),
			url: new URL('https://app.eagles.test/api/calendario/aniversariantes?mes=5&ano=2026'),
			locals: {}
		} as never);
		expect(res.status).toBe(200);
		const body = await res.json();

		expect(body.mes).toBe(5);
		expect(body.ano).toBe(2026);
		expect(body.total).toBe(3);

		const ids = body.aniversariantes.map((a: { id: string }) => a.id);
		expect(ids).toEqual([membroDia1Id, membroDia15GrupoBId, menorDia15GrupoAId]);
		expect(ids).not.toContain(desativadoDia15Id);
		expect(ids).not.toContain(masterDia15Id);

		// Dia 01/05 deve continuar no dia 1 de maio (sem shift UTC -> 30/04)
		const lucas = body.aniversariantes.find((a: { id: string }) => a.id === membroDia1Id);
		expect(lucas.dia).toBe(1);
		expect(lucas.mes).toBe(5);
		expect(lucas.idade).toBe(26);
		expect(lucas.dataNascimento).toBe('2000-05-01');
		expect(lucas.contato).toEqual({ email: 'lucas@eagles.test', phone: '11999990003' });
		expect(lucas.podeAbrirPerfil).toBe(true);

		// Pessoa só com `person_profile.birthDate` também entra
		const sofia = body.aniversariantes.find((a: { id: string }) => a.id === menorDia15GrupoAId);
		expect(sofia.dia).toBe(15);
		expect(sofia.apelido).toBe('Sofi');
		expect(sofia.idade).toBe(17);
		expect(sofia.contato).toEqual({ email: 'sofia@eagles.test', phone: '11999990004' });

		// Abril não pode receber indevidamente o aniversariante de 01/05
		const resAbril = await aniversariantesRoute.GET({
			request: req('GET', '/api/calendario/aniversariantes?mes=4&ano=2026', tokenLider),
			url: new URL('https://app.eagles.test/api/calendario/aniversariantes?mes=4&ano=2026'),
			locals: {}
		} as never);
		const abril = await resAbril.json();
		expect(abril.total).toBe(0);
	});

	it('respeita RBAC/LGPD por pessoa: membro vê sensíveis apenas de si mesmo; conselheiro de grupo vê apenas do próprio PG', async () => {
		// Membro comum
		const resMembro = await aniversariantesRoute.GET({
			request: req('GET', '/api/calendario/aniversariantes?mes=5&ano=2026', tokenMembroDia1),
			url: new URL('https://app.eagles.test/api/calendario/aniversariantes?mes=5&ano=2026'),
			locals: {}
		} as never);
		expect(resMembro.status).toBe(200);
		const dadosMembro = await resMembro.json();

		const proprio = dadosMembro.aniversariantes.find((a: { id: string }) => a.id === membroDia1Id);
		const sofiaComoMembro = dadosMembro.aniversariantes.find(
			(a: { id: string }) => a.id === menorDia15GrupoAId
		);
		const mateusComoMembro = dadosMembro.aniversariantes.find(
			(a: { id: string }) => a.id === membroDia15GrupoBId
		);

		expect(proprio.contato).toEqual({ email: 'lucas@eagles.test', phone: '11999990003' });
		expect(proprio.dataNascimento).toBe('2000-05-01');
		expect(proprio.idade).toBe(26);
		expect(proprio.podeAbrirPerfil).toBe(true);

		expect(sofiaComoMembro.contato).toBeNull();
		expect(sofiaComoMembro.dataNascimento).toBeNull();
		expect(sofiaComoMembro.idade).toBeNull();
		expect(sofiaComoMembro.podeAbrirPerfil).toBe(false);

		expect(mateusComoMembro.contato).toBeNull();
		expect(mateusComoMembro.dataNascimento).toBeNull();
		expect(mateusComoMembro.idade).toBeNull();
		expect(mateusComoMembro.podeAbrirPerfil).toBe(false);

		// Conselheiro com escopo restrito ao PG Águia
		const resCons = await aniversariantesRoute.GET({
			request: req('GET', '/api/calendario/aniversariantes?mes=5&ano=2026', tokenConselheiroGrupoA),
			url: new URL('https://app.eagles.test/api/calendario/aniversariantes?mes=5&ano=2026'),
			locals: {}
		} as never);
		expect(resCons.status).toBe(200);
		const dadosCons = await resCons.json();

		const sofiaComoCons = dadosCons.aniversariantes.find(
			(a: { id: string }) => a.id === menorDia15GrupoAId
		);
		const mateusComoCons = dadosCons.aniversariantes.find(
			(a: { id: string }) => a.id === membroDia15GrupoBId
		);

		// PG Águia: liberado
		expect(sofiaComoCons.contato).toEqual({ email: 'sofia@eagles.test', phone: '11999990004' });
		expect(sofiaComoCons.dataNascimento).toBe('2009-05-15');
		expect(sofiaComoCons.podeAbrirPerfil).toBe(true);

		// PG Falcão: bloqueado para o conselheiro do PG Águia
		expect(mateusComoCons.contato).toBeNull();
		expect(mateusComoCons.dataNascimento).toBeNull();
		expect(mateusComoCons.idade).toBeNull();
		expect(mateusComoCons.podeAbrirPerfil).toBe(false);
	});

	it('grava notificações kind="aniversario" no Postgres para 2 aniversariantes no mesmo dia, deduplica e filtra por tipo=aniversario', async () => {
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: ctx.teamId, key: 'notificacoes_ativas', enabled: true })
			.onConflictDoUpdate({
				target: [featureFlag.teamId, featureFlag.key],
				set: { enabled: true }
			});

		// 15/05/2026 às 08:30 BRT (= 11:30 UTC)
		const dia15Maio = new Date('2026-05-15T11:30:00Z');
		const criadas1 = await gerarLembretesAniversario(ctx.db, dia15Maio, { teamId: ctx.teamId });

		// 2 aniversariantes ativos no dia 15/05 (Sofia e Mateus).
		// Membros ativos (excluindo visitante, master e desativado):
		// líder, conselheiro, membroDia1, menorDia15GrupoA, membroDia15GrupoB = 5 membros.
		// Cada aniversariante recebe 1 self + 4 avisos aos outros membros = 5 * 2 = 10 notificações.
		expect(criadas1).toBe(10);

		const linhasLider = await ctx.db
			.select()
			.from(notification)
			.where(and(eq(notification.personId, liderId), eq(notification.kind, 'aniversario')));
		// O líder precisa receber aviso dos DOIS aniversariantes (Sofia E Mateus)
		expect(linhasLider).toHaveLength(2);
		expect(linhasLider.map((n) => n.title).sort()).toEqual([
			'Aniversário hoje: Mat',
			'Aniversário hoje: Sofi'
		]);

		// Idempotência: segunda execução no mesmo dia não cria duplicatas
		const criadas2 = await gerarLembretesAniversario(ctx.db, dia15Maio, { teamId: ctx.teamId });
		expect(criadas2).toBe(0);

		// Filtro `tipo=aniversario` na API de notificações funciona
		const resNotif = await notificacoesRoute.GET({
			request: req('GET', '/api/notificacoes?tipo=aniversario', tokenLider),
			url: new URL('https://app.eagles.test/api/notificacoes?tipo=aniversario'),
			locals: {}
		} as never);
		expect(resNotif.status).toBe(200);
		const corpoNotif = await resNotif.json();
		expect(corpoNotif.notificacoes).toHaveLength(2);
		expect(corpoNotif.notificacoes.every((n: { kind: string }) => n.kind === 'aniversario')).toBe(
			true
		);
	});

	it('em ano comum, quem nasceu em 29 de fevereiro é lembrado no dia 28', async () => {
		const [bissexta] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Fulana de Fevereiro', birthDate: '2000-02-29' })
			.returning({ id: personTable.id });
		const lembrados = async (dia: string) => {
			await gerarLembretesAniversario(ctx.db, new Date(`${dia}T15:00:00Z`), { teamId: ctx.teamId });
			const linhas = await ctx.db
				.select({ chave: notification.dedupeKey })
				.from(notification)
				.where(eq(notification.personId, bissexta!.id));
			return linhas.map((l) => l.chave);
		};
		const chave = (dia: string) => `aniversario:${ctx.teamId}:${dia}:self:${bissexta!.id}`;
		expect(await lembrados('2027-02-28')).toEqual([chave('2027-02-28')]);
		// Em ano bissexto, só no dia certo.
		expect(await lembrados('2028-02-28')).toEqual([chave('2027-02-28')]);
		expect(await lembrados('2028-02-29')).toContain(chave('2028-02-29'));
		await ctx.db.delete(personTable).where(eq(personTable.id, bissexta!.id));
	});

	it('restringe POST /api/calendario/aniversariantes/notificar à liderança e isola à equipe do ator', async () => {
		// Membro e visitante recebem 403
		const resMembro = await notificarRoute.POST({
			request: req('POST', '/api/calendario/aniversariantes/notificar', tokenMembroDia1),
			locals: {}
		} as never);
		expect(resMembro.status).toBe(403);

		const resVis = await notificarRoute.POST({
			request: req('POST', '/api/calendario/aniversariantes/notificar', tokenVisitante),
			locals: {}
		} as never);
		expect(resVis.status).toBe(403);

		// Cria uma segunda equipe com aniversariante hoje para provar isolamento de `teamId`
		const hojeIso = new Intl.DateTimeFormat('en-CA', {
			timeZone: 'America/Sao_Paulo',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit'
		}).format(new Date());
		const [, mesHoje, diaHoje] = hojeIso.split('-');

		const [outraEquipe] = await ctx.db
			.insert(teamTable)
			.values({ name: 'Outra Equipe', slug: 'outra-equipe' })
			.returning({ id: teamTable.id });
		await ctx.db
			.insert(featureFlag)
			.values({ teamId: outraEquipe!.id, key: 'notificacoes_ativas', enabled: true });
		const [pessoaOutraEquipe] = await ctx.db
			.insert(personTable)
			.values({
				teamId: outraEquipe!.id,
				fullName: 'Aniversariante Outra Equipe',
				birthDate: `2000-${mesHoje}-${diaHoje}`
			})
			.returning({ id: personTable.id });

		// Líder da equipe 1 dispara — não pode criar notificações na equipe 2
		const resLider = await notificarRoute.POST({
			request: req('POST', '/api/calendario/aniversariantes/notificar', tokenLider),
			locals: {}
		} as never);
		expect(resLider.status).toBe(200);

		const notifsOutraEquipe = await ctx.db
			.select()
			.from(notification)
			.where(eq(notification.personId, pessoaOutraEquipe!.id));
		expect(notifsOutraEquipe).toHaveLength(0);

		// Com flag desligada retorna 400
		await ctx.db
			.update(featureFlag)
			.set({ enabled: false })
			.where(and(eq(featureFlag.teamId, ctx.teamId), eq(featureFlag.key, 'notificacoes_ativas')));

		const resDesligada = await notificarRoute.POST({
			request: req('POST', '/api/calendario/aniversariantes/notificar', tokenLider),
			locals: {}
		} as never);
		expect(resDesligada.status).toBe(400);
	});
});
