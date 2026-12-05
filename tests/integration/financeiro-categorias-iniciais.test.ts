/**
 * Categorias iniciais do financeiro: sem nenhuma categoria, o botão "Novo
 * lançamento" não tinha o que oferecer e o módulo ficava só para ver.
 *
 * Duas portas: a migração 0029 (equipes que já existem em produção) e o
 * catálogo de fábrica (equipes novas). As duas só agem em equipe sem nenhuma
 * categoria: o que a liderança já montou nunca é mexido.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asc, eq, sql } from 'drizzle-orm';
import { criarBancoDeTeste, type BancoDeTeste } from './helpers/banco';
import { financeCategory, team } from '../../src/lib/server/db/schema';
import { garantirCategoriasIniciais } from '../../src/lib/server/financeiro/categorias-iniciais';

const ESPERADAS = [
	{ slug: 'contribuicoes', name: 'Contribuições', kind: 'entrada', isDonation: false },
	{
		slug: 'inscricoes-e-eventos',
		name: 'Inscrições e eventos',
		kind: 'entrada',
		isDonation: false
	},
	{ slug: 'ofertas-e-doacoes', name: 'Ofertas e doações', kind: 'entrada', isDonation: true },
	{ slug: 'eventos-e-atividades', name: 'Eventos e atividades', kind: 'saida', isDonation: false },
	{
		slug: 'lanches-e-alimentacao',
		name: 'Lanches e alimentação',
		kind: 'saida',
		isDonation: false
	},
	{ slug: 'materiais', name: 'Materiais', kind: 'saida', isDonation: false },
	{ slug: 'outras-despesas', name: 'Outras despesas', kind: 'saida', isDonation: false },
	{ slug: 'transporte', name: 'Transporte', kind: 'saida', isDonation: false }
];

let ctx: BancoDeTeste;

async function categoriasDa(teamId: string) {
	return ctx.db
		.select({
			slug: financeCategory.slug,
			name: financeCategory.name,
			kind: financeCategory.kind,
			isDonation: financeCategory.isDonation
		})
		.from(financeCategory)
		.where(eq(financeCategory.teamId, teamId))
		.orderBy(asc(financeCategory.kind), asc(financeCategory.slug));
}

async function novaEquipe(slug: string) {
	const [criada] = await ctx.db
		.insert(team)
		.values({ slug, name: slug })
		.returning({ id: team.id });
	return criada!.id;
}

/** Roda o SQL da migração como a produção roda: um comando por bloco. */
async function rodarMigracao0029() {
	const arquivo = join(process.cwd(), 'src/lib/server/db/migrations/0029_categorias_iniciais.sql');
	for (const comando of readFileSync(arquivo, 'utf8').split('--> statement-breakpoint')) {
		if (comando.trim()) await ctx.db.execute(sql.raw(comando));
	}
}

beforeAll(async () => {
	ctx = await criarBancoDeTeste();
});

afterAll(async () => {
	await ctx?.fechar?.();
});

describe('categorias iniciais do financeiro', () => {
	it('equipe nova ganha as 8 categorias, e de novo não duplica', async () => {
		const teamId = await novaEquipe('equipe-nova');
		await garantirCategoriasIniciais(ctx.db, teamId);
		await garantirCategoriasIniciais(ctx.db, teamId);
		expect(await categoriasDa(teamId)).toEqual(ESPERADAS);
	});

	it('equipe que já tem categoria própria não ganha nada', async () => {
		const teamId = await novaEquipe('equipe-com-categoria');
		await ctx.db
			.insert(financeCategory)
			.values({ teamId, name: 'Cantina', slug: 'cantina', kind: 'entrada' });
		await garantirCategoriasIniciais(ctx.db, teamId);
		expect((await categoriasDa(teamId)).map((c) => c.slug)).toEqual(['cantina']);
	});

	it('a migração 0029 dá as categorias às equipes existentes sem nenhuma, uma vez só', async () => {
		const semNada = await novaEquipe('existente-sem-categoria');
		const comPropria = await novaEquipe('existente-com-categoria');
		await ctx.db
			.insert(financeCategory)
			.values({ teamId: comPropria, name: 'Rifa', slug: 'rifa', kind: 'entrada' });

		await rodarMigracao0029();
		await rodarMigracao0029();

		expect(await categoriasDa(semNada)).toEqual(ESPERADAS);
		expect((await categoriasDa(comPropria)).map((c) => c.slug)).toEqual(['rifa']);
	});
});
