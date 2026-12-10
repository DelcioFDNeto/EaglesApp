/**
 * Migração 0039: categorias do PG, nome digitado na escala, convite e momentos.
 * Testa as restrições do banco e a semente das categorias (migração e bootstrap).
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { tokenPara } from './helpers/token';
import { setTestDatabase } from '../../src/lib/server/db';
import { resetEnvCache } from '../../src/lib/server/env';
import { hashPassword } from '../../src/lib/server/auth/password';
import {
	escala,
	event as eventTable,
	eventoMidia,
	eventType,
	fileAsset,
	group as groupTable,
	groupMember,
	person as personTable,
	personRole as personRoleTable,
	responsabilidade,
	team,
	userAccount as userAccountTable
} from '../../src/lib/server/db/schema';
import { CATEGORIAS_PG, garantirCategoriasPg } from '../../src/lib/server/eventos/categorias';
import * as gerarEscalaRoute from '../../src/routes/api/escalas/gerar/+server';

let ctx: BancoDeTeste;
let contadorEquipes = 0;

async function novaEquipeComPg(): Promise<{ teamId: string; tipoPgId: string }> {
	contadorEquipes += 1;
	const [equipe] = await ctx.db
		.insert(team)
		.values({ slug: `equipe-${contadorEquipes}`, name: `Equipe ${contadorEquipes}` })
		.returning({ id: team.id });
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: equipe!.id, name: 'PG (Pequeno Grupo)', slug: 'pg' })
		.returning({ id: eventType.id });
	return { teamId: equipe!.id, tipoPgId: tipo!.id };
}

async function categoriasDaEquipe(teamId: string) {
	return ctx.db
		.select({
			id: responsabilidade.id,
			nome: responsabilidade.nome,
			ordem: responsabilidade.ordem,
			tipoEventoId: responsabilidade.tipoEventoId
		})
		.from(responsabilidade)
		.where(and(eq(responsabilidade.teamId, teamId), isNotNull(responsabilidade.tipoEventoId)))
		.orderBy(asc(responsabilidade.ordem));
}

/** Um evento, duas responsabilidades e uma pessoa, na equipe base. */
async function cenarioEscala() {
	const [tipo] = await ctx.db
		.insert(eventType)
		.values({ teamId: ctx.teamId, name: 'Culto', slug: `culto-${++contadorEquipes}` })
		.returning({ id: eventType.id });
	const [evento] = await ctx.db
		.insert(eventTable)
		.values({
			teamId: ctx.teamId,
			eventTypeId: tipo!.id,
			title: 'Encontro',
			startsAt: new Date(Date.now() + 86_400_000)
		})
		.returning({ id: eventTable.id });
	const [r1, r2] = await ctx.db
		.insert(responsabilidade)
		.values([
			{ teamId: ctx.teamId, nome: `Convite ${contadorEquipes}` },
			{ teamId: ctx.teamId, nome: `Comidas ${contadorEquipes}` }
		])
		.returning({ id: responsabilidade.id });
	const [pessoa] = await ctx.db
		.insert(personTable)
		.values({ teamId: ctx.teamId, fullName: 'Fulano de Tal' })
		.returning({ id: personTable.id });
	return { eventoId: evento!.id, r1: r1!.id, r2: r2!.id, pessoaId: pessoa!.id };
}

describe('migração 0039 — categorias, nome digitado, convite e momentos', () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = 'postgres://teste@localhost:5432/teste';
		process.env.PUBLIC_ORIGIN = 'https://app.eagles.test';
		process.env.NODE_ENV = 'test';
		resetEnvCache();
		ctx = await criarBancoDeTeste();
		setTestDatabase(ctx.db);
	}, 60_000);

	afterAll(async () => {
		setTestDatabase(null);
		await ctx?.fechar();
	});

	it('garantirCategoriasPg cria as cinco categorias ligadas ao PG, em ordem', async () => {
		const { teamId, tipoPgId } = await novaEquipeComPg();
		await garantirCategoriasPg(ctx.db, teamId);

		const categorias = await categoriasDaEquipe(teamId);
		expect(categorias.map((c) => c.nome)).toEqual([...CATEGORIAS_PG]);
		expect(categorias.map((c) => c.ordem)).toEqual([1, 2, 3, 4, 5]);
		expect(categorias.every((c) => c.tipoEventoId === tipoPgId)).toBe(true);
	});

	it('garantirCategoriasPg liga a responsabilidade de mesmo nome e não duplica', async () => {
		const { teamId, tipoPgId } = await novaEquipeComPg();
		const [mensagem] = await ctx.db
			.insert(responsabilidade)
			.values({ teamId, nome: 'Mensagem' })
			.returning({ id: responsabilidade.id });

		await garantirCategoriasPg(ctx.db, teamId);
		await garantirCategoriasPg(ctx.db, teamId);

		const categorias = await categoriasDaEquipe(teamId);
		expect(categorias).toHaveLength(5);
		const ligada = categorias.find((c) => c.nome === 'Mensagem');
		expect(ligada?.id).toBe(mensagem!.id);
		expect(ligada?.tipoEventoId).toBe(tipoPgId);
	});

	it('a semente da migração faz o mesmo numa equipe que já existia', async () => {
		const { teamId, tipoPgId } = await novaEquipeComPg();
		const [dinamica] = await ctx.db
			.insert(responsabilidade)
			.values({ teamId, nome: 'Dinâmica' })
			.returning({ id: responsabilidade.id });

		const sql = readFileSync(
			join(process.cwd(), 'src/lib/server/db/migrations/0039_eventos_convite_momentos.sql'),
			'utf8'
		);
		const trechos = sql.split('--> statement-breakpoint').filter((t) => t.includes('-- semente'));
		expect(trechos.length).toBeGreaterThanOrEqual(2);

		for (let vez = 0; vez < 2; vez++) {
			for (const trecho of trechos) await ctx.cliente.exec(trecho);
		}

		const categorias = await categoriasDaEquipe(teamId);
		expect(categorias.map((c) => c.nome)).toEqual([...CATEGORIAS_PG]);
		expect(categorias.every((c) => c.tipoEventoId === tipoPgId)).toBe(true);
		expect(categorias.find((c) => c.nome === 'Dinâmica')?.id).toBe(dinamica!.id);
	});

	it('escala exige pessoa ou nome digitado, nunca os dois nem nenhum', async () => {
		const { eventoId, r1, r2, pessoaId } = await cenarioEscala();

		await expect(
			ctx.db.insert(escala).values({ eventId: eventoId, responsabilidadeId: r1 })
		).rejects.toThrow();
		await expect(
			ctx.db
				.insert(escala)
				.values({
					eventId: eventoId,
					responsabilidadeId: r1,
					personId: pessoaId,
					nomeLivre: 'todos'
				})
		).rejects.toThrow();

		await ctx.db
			.insert(escala)
			.values({ eventId: eventoId, responsabilidadeId: r1, personId: pessoaId });
		await ctx.db
			.insert(escala)
			.values({ eventId: eventoId, responsabilidadeId: r2, nomeLivre: 'todos' });
	});

	it('nome digitado com espaço nas pontas é recusado pelo banco', async () => {
		const { eventoId, r1 } = await cenarioEscala();
		for (const nomeLivre of [' todos', 'todos ', '', 'x'.repeat(81)]) {
			await expect(
				ctx.db.insert(escala).values({ eventId: eventoId, responsabilidadeId: r1, nomeLivre })
			).rejects.toThrow();
		}
		await ctx.db
			.insert(escala)
			.values({ eventId: eventoId, responsabilidadeId: r1, nomeLivre: 'x'.repeat(80) });
	});

	it('nome digitado não repete na mesma categoria do evento, sem diferença de maiúsculas', async () => {
		const { eventoId, r1, r2 } = await cenarioEscala();
		await ctx.db
			.insert(escala)
			.values({ eventId: eventoId, responsabilidadeId: r1, nomeLivre: 'Todos' });
		await expect(
			ctx.db
				.insert(escala)
				.values({ eventId: eventoId, responsabilidadeId: r1, nomeLivre: 'todos' })
		).rejects.toThrow();
		await ctx.db
			.insert(escala)
			.values({ eventId: eventoId, responsabilidadeId: r2, nomeLivre: 'todos' });
	});

	it('evento_midia recusa tipo fora de foto e vídeo', async () => {
		const { eventoId } = await cenarioEscala();
		const base = { teamId: ctx.teamId, eventId: eventoId, partesEsperadas: 1, bytesDeclarados: 10 };
		await expect(
			ctx.db.insert(eventoMidia).values({ ...base, tipo: 'audio' as never })
		).rejects.toThrow();
		const [criada] = await ctx.db
			.insert(eventoMidia)
			.values({ ...base, tipo: 'foto' })
			.returning();
		expect(criada?.situacao).toBe('enviando');
	});

	it('file_asset aceita o escopo evento_convite', async () => {
		const { pessoaId } = await cenarioEscala();
		const [arquivo] = await ctx.db
			.insert(fileAsset)
			.values({
				teamId: ctx.teamId,
				scope: 'evento_convite',
				filename: 'arte.jpg',
				mimeType: 'image/jpeg',
				sizeBytes: 3,
				dataBase64: 'AAAA',
				uploadedByPersonId: pessoaId
			})
			.returning({ id: fileAsset.id });
		expect(arquivo?.id).toBeTruthy();
	});

	it('gerar não propõe ninguém para responsabilidade preenchida com nome digitado', async () => {
		const [grupo] = await ctx.db
			.insert(groupTable)
			.values({ teamId: ctx.teamId, name: 'PG Verde', slug: 'pg-verde' })
			.returning({ id: groupTable.id });

		const [lider] = await ctx.db
			.insert(personTable)
			.values({ teamId: ctx.teamId, fullName: 'Líder Ciclano' })
			.returning({ id: personTable.id });
		await ctx.db.insert(userAccountTable).values({
			personId: lider!.id,
			email: 'ciclano@eagles.test',
			passwordHash: await hashPassword('senha12345')
		});
		await ctx.db.insert(personRoleTable).values({
			personId: lider!.id,
			roleId: ctx.papeis.lider!,
			scopeType: 'global',
			scopeId: null
		});
		const membros = await ctx.db
			.insert(personTable)
			.values([
				{ teamId: ctx.teamId, fullName: 'Membro Beltrano' },
				{ teamId: ctx.teamId, fullName: 'Membro Beltrana' }
			])
			.returning({ id: personTable.id });
		await ctx.db
			.insert(groupMember)
			.values(membros.map((m) => ({ groupId: grupo!.id, personId: m.id, roleKey: 'membro' })));

		const { eventoId, r1, r2 } = await cenarioEscala();
		await ctx.db.update(eventTable).set({ groupId: grupo!.id }).where(eq(eventTable.id, eventoId));
		await ctx.db
			.insert(escala)
			.values({ eventId: eventoId, responsabilidadeId: r2, nomeLivre: 'todos' });

		const token = await tokenPara(ctx.db, lider!.id);
		const res = await gerarEscalaRoute.POST({
			request: new Request('https://app.eagles.test/api/escalas/gerar', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
				body: JSON.stringify({ eventoId, responsabilidadeIds: [r1, r2] })
			}),
			locals: {}
		} as never);
		expect(res.status).toBe(201);
		const corpo = (await res.json()) as { itens: Array<{ responsabilidadeId: string }> };
		expect(corpo.itens.map((i) => i.responsabilidadeId)).toEqual([r1]);
	});
});
