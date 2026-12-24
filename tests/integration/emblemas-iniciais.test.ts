/**
 * Os emblemas com que a equipe começa. Duas portas, a mesma lista: a migração 0054 (equipes que já
 * existem) e o catálogo de fábrica (equipes novas). O que a liderança montou nunca é mexido.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asc, eq, sql } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { emblema, role, rolePermission, team } from '../../src/lib/server/db/schema';
import {
	EMBLEMAS_INICIAIS,
	garantirEmblemasIniciais
} from '../../src/lib/server/emblemas/iniciais';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';
import { emblemaEntrada } from '../../src/lib/shared/emblemas-esquemas';
import { REGRAS } from '../../src/lib/shared/emblemas';

let ctx: BancoDeTeste;

/** Os comandos da 0054 que gravam: os que criam as tabelas já rodaram. */
const gravacoes = readFileSync(
	join(process.cwd(), 'src/lib/server/db/migrations/0054_emblemas.sql'),
	'utf8'
)
	.split('--> statement-breakpoint')
	.filter((comando) => /^\s*(?:--[^\n]*\n\s*)*INSERT /.test(comando));

const rodarMigracao = async () => {
	for (const comando of gravacoes) await ctx.db.execute(sql.raw(comando));
};

async function novaEquipe(slug: string) {
	const [criada] = await ctx.db
		.insert(team)
		.values({ slug, name: slug })
		.returning({ id: team.id });
	return criada!.id;
}

const daEquipe = (teamId: string) =>
	ctx.db
		.select({
			nome: emblema.nome,
			descricao: emblema.descricao,
			simbolo: emblema.simbolo,
			forma: emblema.forma,
			cor: emblema.cor,
			regra: emblema.regra,
			meta: emblema.meta,
			ordem: emblema.ordem,
			ativo: emblema.ativo
		})
		.from(emblema)
		.where(eq(emblema.teamId, teamId))
		.orderBy(asc(emblema.ordem));

beforeAll(async () => {
	ctx = await criarBancoDeTeste();
});

afterAll(async () => {
	await ctx.fechar();
});

describe('emblemas iniciais', () => {
	it('a lista passa no mesmo crivo do formulário, sem nome nem desenho repetido', () => {
		for (const { ordem: _, ...inicial } of EMBLEMAS_INICIAIS)
			expect(emblemaEntrada.parse(inicial), inicial.nome).toEqual({ ...inicial, ativo: true });
		const nomes = EMBLEMAS_INICIAIS.map((e) => e.nome);
		expect(new Set(nomes).size).toBe(nomes.length);
		const desenhos = EMBLEMAS_INICIAIS.map((e) => `${e.simbolo} ${e.forma} ${e.cor}`);
		expect(new Set(desenhos).size).toBe(desenhos.length);
	});

	it('todo passo de quem chega tem o seu, e a liderança tem os que ela entrega', () => {
		const regras = EMBLEMAS_INICIAIS.map((e) => e.regra);
		for (const passo of ['foto', 'respostas', 'instalou', 'alertas', 'chegada', 'tour'] as const)
			expect(regras, REGRAS[passo].rotulo).toContain(passo);
		expect(regras.filter((r) => r === null).length).toBeGreaterThanOrEqual(2);
	});

	it('equipe nova começa com eles, e de novo não duplica', async () => {
		const teamId = await novaEquipe('equipe-nova');
		await garantirEmblemasIniciais(ctx.db, teamId);
		await garantirEmblemasIniciais(ctx.db, teamId);
		expect(await daEquipe(teamId)).toEqual(EMBLEMAS_INICIAIS.map((e) => ({ ...e, ativo: true })));
	});

	it('a migração dá os mesmos à equipe que já existia, e de novo não duplica', async () => {
		const teamId = await novaEquipe('equipe-antiga');
		await rodarMigracao();
		await rodarMigracao();
		expect(await daEquipe(teamId)).toEqual(EMBLEMAS_INICIAIS.map((e) => ({ ...e, ativo: true })));
	});

	it('quem já montou os seus não ganha os de fábrica', async () => {
		const teamId = await novaEquipe('equipe-montada');
		await ctx.db.insert(emblema).values({
			teamId,
			nome: 'Só este',
			descricao: 'Fazer.',
			simbolo: 'estrela',
			forma: 'redondo',
			cor: 'azul'
		});
		await garantirEmblemasIniciais(ctx.db, teamId);
		await rodarMigracao();
		expect((await daEquipe(teamId)).map((e) => e.nome)).toEqual(['Só este']);
	});

	it('a migração libera a gestão para os mesmos papéis de uma equipe nova', async () => {
		await ctx.db.delete(rolePermission).where(eq(rolePermission.permissionKey, 'emblem.manage'));
		await rodarMigracao();
		const comEle = await ctx.db
			.select({ papel: role.key })
			.from(rolePermission)
			.innerJoin(role, eq(role.id, rolePermission.roleId))
			.where(eq(rolePermission.permissionKey, 'emblem.manage'))
			.orderBy(asc(role.key));
		// O Master tem todas pelo código, sem linha no banco.
		const deFabrica = ROLE_SEEDS.filter(
			(r) => r.key !== 'master' && r.permissions.includes('emblem.manage')
		);
		expect(comEle.map((r) => r.papel)).toEqual(deFabrica.map((r) => r.key).sort());
		expect(comEle.map((r) => r.papel)).toContain('conselheiro');
	});
});
