import { and, eq, isNotNull } from 'drizzle-orm';
import type { Database } from '../db';
import { financeAccount, financeCategory } from '../db/schema';

/**
 * Categorias com que o financeiro já nasce. Sem nenhuma, o "Novo lançamento"
 * não tinha o que oferecer e o módulo ficava só para ver.
 *
 * A mesma lista está na migração 0029 (equipes que já existiam). A liderança
 * renomeia, desativa ou cria outras em "Categorias e regras".
 */
export const CATEGORIAS_INICIAIS = [
	{ name: 'Contribuições', slug: 'contribuicoes', kind: 'entrada', isDonation: false },
	{ name: 'Ofertas e doações', slug: 'ofertas-e-doacoes', kind: 'entrada', isDonation: true },
	{
		name: 'Inscrições e eventos',
		slug: 'inscricoes-e-eventos',
		kind: 'entrada',
		isDonation: false
	},
	{
		name: 'Lanches e alimentação',
		slug: 'lanches-e-alimentacao',
		kind: 'saida',
		isDonation: false
	},
	{ name: 'Materiais', slug: 'materiais', kind: 'saida', isDonation: false },
	{ name: 'Transporte', slug: 'transporte', kind: 'saida', isDonation: false },
	{ name: 'Eventos e atividades', slug: 'eventos-e-atividades', kind: 'saida', isDonation: false },
	{ name: 'Outras despesas', slug: 'outras-despesas', kind: 'saida', isDonation: false }
] as const;

/** Cria as categorias iniciais só se a equipe não tiver nenhuma: o que já existe nunca é mexido. */
export async function garantirCategoriasIniciais(db: Database, teamId: string): Promise<void> {
	const [existente] = await db
		.select({ id: financeCategory.id })
		.from(financeCategory)
		.where(eq(financeCategory.teamId, teamId))
		.limit(1);
	if (existente) return;

	await db
		.insert(financeCategory)
		.values(CATEGORIAS_INICIAIS.map((c) => ({ ...c, teamId })))
		.onConflictDoNothing();
}

/**
 * Vendas nos eventos da igreja (spec 2026-12-05). Fica fora de CATEGORIAS_INICIAIS
 * porque aquela lista é a mesma da migração 0029; entra por `garantirDadosFinanceiros`,
 * como na 0030.
 */
export const CATEGORIA_VENDAS = {
	name: 'Vendas',
	slug: 'vendas',
	kind: 'entrada',
	isDonation: false
} as const;

/**
 * Categorias de sistema: não aparecem nos botões, não se editam e ficam fora de
 * arrecadado e despesas. Mesma lista da migração 0030.
 */
export const CATEGORIAS_DE_SISTEMA = [
	{
		name: 'Saldo inicial',
		slug: 'saldo-inicial',
		kind: 'entrada',
		isDonation: false,
		systemKind: 'saldo_inicial'
	},
	{
		name: 'Entre contas',
		slug: 'entre-contas-entrada',
		kind: 'entrada',
		isDonation: false,
		systemKind: 'transferencia'
	},
	{
		name: 'Entre contas',
		slug: 'entre-contas-saida',
		kind: 'saida',
		isDonation: false,
		systemKind: 'transferencia'
	}
] as const;

export type SlugDeSistema = (typeof CATEGORIAS_DE_SISTEMA)[number]['slug'];

/** Conta do banco (renomeada quando escolherem o banco) e o dinheiro em espécie. */
export const CONTAS_INICIAIS = [
	{ name: 'Conta', kind: 'banco' },
	{ name: 'Espécie', kind: 'especie' }
] as const;

/**
 * Completa o financeiro com painel: Vendas e as categorias de sistema que faltarem
 * (pelo slug) e, só para equipe sem nenhuma conta, Conta e Espécie. Chamar depois
 * de `garantirCategoriasIniciais`, que só age em equipe sem nenhuma categoria.
 */
export async function garantirDadosFinanceiros(db: Database, teamId: string): Promise<void> {
	await db
		.insert(financeCategory)
		.values([CATEGORIA_VENDAS, ...CATEGORIAS_DE_SISTEMA].map((c) => ({ ...c, teamId })))
		.onConflictDoNothing();

	const [conta] = await db
		.select({ id: financeAccount.id })
		.from(financeAccount)
		.where(eq(financeAccount.teamId, teamId))
		.limit(1);
	if (conta) return;

	await db
		.insert(financeAccount)
		.values(CONTAS_INICIAIS.map((c) => ({ ...c, teamId })))
		.onConflictDoNothing();
}

/** O id de uma categoria de sistema da equipe; sem ela, o financeiro está incompleto. */
export async function idCategoriaDeSistema(
	db: Database,
	teamId: string,
	slug: SlugDeSistema
): Promise<string> {
	const [categoria] = await db
		.select({ id: financeCategory.id })
		.from(financeCategory)
		.where(
			and(
				eq(financeCategory.teamId, teamId),
				eq(financeCategory.slug, slug),
				isNotNull(financeCategory.systemKind)
			)
		)
		.limit(1);
	if (!categoria) throw new Error(`Categoria de sistema "${slug}" não encontrada na equipe.`);
	return categoria.id;
}
