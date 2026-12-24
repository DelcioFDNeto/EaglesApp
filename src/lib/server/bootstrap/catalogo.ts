import { and, eq } from 'drizzle-orm';
import type { Database } from '../db';
import { eventType, featureFlag, permission, role, rolePermission, team } from '../db/schema';
import { ALL_PERMISSIONS, PERMISSIONS } from '../policy/permissions';
import { ROLE_SEEDS } from '../policy/roles';
import { CATALOGO_FEATURE_FLAGS } from '../admin/flags';
import { garantirEstagiosPadrao } from '../pessoas/jornada';
import { garantirCategoriasPg } from '../eventos/categorias';
import { garantirEmblemasIniciais } from '../emblemas/iniciais';
import {
	garantirCategoriasIniciais,
	garantirDadosFinanceiros
} from '../financeiro/categorias-iniciais';

/**
 * O mínimo para um banco recém-migrado funcionar: a equipe, o catálogo de
 * permissões, os papéis do sistema, o tipo de evento padrão (PG — Pequeno
 * Grupo), os estágios de sistema da jornada, os emblemas iniciais e as funcionalidades opcionais
 * (todas DESLIGADAS, RN-29).
 *
 * As migrações criam só a estrutura; sem isto ninguém tem papel, e sem papel
 * todo acesso é negado. Usado pelo primeiro acesso em produção
 * (`deploy/primeiro-master.ts`).
 *
 * IDEMPOTENTE: rodar de novo não duplica nada nem desfaz ajustes que a
 * liderança tenha feito nos papéis pela tela de administração — só acrescenta
 * o que falta.
 */

export const TIPO_EVENTO_PG = {
	slug: 'pg',
	name: 'PG (Pequeno Grupo)',
	description: 'Reunião de membros e visitantes para mensagem bíblica, comida e confraternização.',
	color: '#A91825'
} as const;

export const TIPOS_EVENTO_PADRAO = [TIPO_EVENTO_PG] as const;

/**
 * Funcionalidades opcionais semeadas desligadas. Vêm do MESMO catálogo que a
 * tela de Administração mostra (`admin/flags.ts`): duas listas divergiam — a
 * semente criava `notificacoes_push`, que nenhum código lia, enquanto as
 * notificações dependem de `notificacoes_ativas` (corrigido na migração 0018).
 */
export const FUNCIONALIDADES: ReadonlyArray<readonly [string, string]> = CATALOGO_FEATURE_FLAGS.map(
	(f) => [f.key, f.nome] as const
);

export type Catalogo = {
	teamId: string;
	/** id do papel por chave (`lider`, `conselheiro`, ...). */
	papeis: Record<string, string>;
};

export async function garantirCatalogo(
	db: Database,
	equipe: { slug: string; nome: string } = { slug: 'eagles', nome: 'Eagles' }
): Promise<Catalogo> {
	let [linhaEquipe] = await db
		.select({ id: team.id })
		.from(team)
		.where(eq(team.slug, equipe.slug))
		.limit(1);

	if (!linhaEquipe) {
		[linhaEquipe] = await db
			.insert(team)
			.values({ slug: equipe.slug, name: equipe.nome })
			.returning({ id: team.id });
	}
	if (!linhaEquipe) throw new Error('não foi possível criar a equipe');
	const teamId = linhaEquipe.id;

	await db
		.insert(permission)
		.values(ALL_PERMISSIONS.map((key) => ({ key, description: PERMISSIONS[key] })))
		.onConflictDoNothing();

	const papeis: Record<string, string> = {};

	for (const semente of ROLE_SEEDS) {
		let [existente] = await db
			.select({ id: role.id })
			.from(role)
			.where(and(eq(role.teamId, teamId), eq(role.key, semente.key)))
			.limit(1);

		if (!existente) {
			[existente] = await db
				.insert(role)
				.values({
					teamId,
					key: semente.key,
					name: semente.name,
					description: semente.description,
					isSystem: semente.isSystem
				})
				.returning({ id: role.id });

			if (!existente) throw new Error(`não foi possível criar o papel ${semente.key}`);

			// Permissões só na criação: depois o papel é da liderança, que pode
			// ter tirado alguma de propósito (seção 11.3).
			await db
				.insert(rolePermission)
				.values(semente.permissions.map((p) => ({ roleId: existente!.id, permissionKey: p })))
				.onConflictDoNothing();
		}

		papeis[semente.key] = existente.id;
	}

	await db
		.insert(eventType)
		.values(
			TIPOS_EVENTO_PADRAO.map((t) => ({
				teamId,
				slug: t.slug,
				name: t.name,
				description: t.description,
				color: t.color,
				active: true
			}))
		)
		.onConflictDoNothing();

	// Categorias do PG (Convite, Dinâmica…): o PG não usa responsável geral.
	await garantirCategoriasPg(db, teamId);

	await db
		.insert(featureFlag)
		.values(
			FUNCIONALIDADES.map(([key, description]) => ({ teamId, key, description, enabled: false }))
		)
		.onConflictDoNothing();

	// Estágios de sistema da jornada (visitante, recorrente, membro) — Onda 3.
	await garantirEstagiosPadrao(db, teamId);

	// Categorias do financeiro: sem elas, não há como lançar nada.
	await garantirCategoriasIniciais(db, teamId);
	// Depois delas: Vendas, as categorias de sistema e as contas Conta e Espécie.
	await garantirDadosFinanceiros(db, teamId);

	await garantirEmblemasIniciais(db, teamId);

	return { teamId, papeis };
}
