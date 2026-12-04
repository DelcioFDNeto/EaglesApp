import { eq } from 'drizzle-orm';
import type { Database } from '../db';
import { financeCategory } from '../db/schema';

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
