import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '$server/db';
import { financeApproval, financeTransaction, setting } from '$server/db/schema';
import { can, type Actor } from '$server/policy/policy';

/**
 * Aprovação de despesas em etapas (ESCOPO §16) — Onda 4.
 *
 * Só vale com a flag `aprovacao_despesas` ligada (RN-23/RN-29). Etapas:
 *
 *   membro pede  →  conselheiro revisa  →  líder aprova  →  entra no saldo
 *
 * Cada etapa é configurável por valor: abaixo do limite ela não é exigida.
 * O plano de etapas de uma despesa é congelado no lançamento
 * (`finance_transaction.approval_levels`): mudar a configuração depois não
 * mexe no que já está na fila.
 *
 * O livro-caixa continua imutável: as decisões intermediárias ficam em
 * `finance_approval` (append-only); a despesa só muda de status na decisão
 * final, a transição `pendente_aprovacao → confirmada | rejeitada` que o
 * gatilho da 0005 já permite.
 *
 * Regras de quem decide:
 *   - etapa `conselheiro`: `finance.review` (ou `finance.approve`) no PG da despesa;
 *   - etapa `lider`: `finance.approve` no PG da despesa;
 *   - quem aprova com `finance.approve` conclui todas as etapas restantes;
 *   - ninguém decide a própria despesa (quem lançou ou quem recebe o reembolso).
 */

export const NIVEIS = ['conselheiro', 'lider'] as const;
export type Nivel = (typeof NIVEIS)[number];

export const ROTULO_NIVEL: Record<Nivel, string> = {
	conselheiro: 'Revisão do conselheiro',
	lider: 'Aprovação da liderança'
};

export const CHAVE_CONFIG = 'financeiro.etapas_aprovacao';

export const configSchema = z
	.object({
		conselheiro: z
			.object({
				ativa: z.boolean(),
				/** A etapa é exigida a partir deste valor (centavos, inclusive). */
				acimaDeCentavos: z.number().int().min(0).max(100_000_000)
			})
			.strict(),
		lider: z
			.object({
				acimaDeCentavos: z.number().int().min(0).max(100_000_000)
			})
			.strict()
	})
	.strict();

export type ConfigAprovacao = z.infer<typeof configSchema>;

/** Padrão: o comportamento de antes da Onda 4 — toda despesa passa pela liderança. */
export const CONFIG_PADRAO: ConfigAprovacao = {
	conselheiro: { ativa: false, acimaDeCentavos: 0 },
	lider: { acimaDeCentavos: 0 }
};

export async function lerConfigAprovacao(
	banco: Database,
	teamId: string
): Promise<ConfigAprovacao> {
	const [linha] = await banco
		.select({ value: setting.value })
		.from(setting)
		.where(
			and(
				eq(setting.teamId, teamId),
				eq(setting.key, CHAVE_CONFIG),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);
	const parsed = configSchema.safeParse(linha?.value);
	return parsed.success ? parsed.data : CONFIG_PADRAO;
}

export async function salvarConfigAprovacao(
	banco: Database,
	teamId: string,
	config: ConfigAprovacao,
	porPersonId: string
): Promise<void> {
	const [existente] = await banco
		.select({ id: setting.id })
		.from(setting)
		.where(
			and(
				eq(setting.teamId, teamId),
				eq(setting.key, CHAVE_CONFIG),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);
	if (existente) {
		await banco
			.update(setting)
			.set({ value: config, updatedByPersonId: porPersonId, updatedAt: new Date() })
			.where(eq(setting.id, existente.id));
	} else {
		await banco.insert(setting).values({
			teamId,
			key: CHAVE_CONFIG,
			value: config,
			scopeType: 'global',
			scopeId: null,
			updatedByPersonId: porPersonId
		});
	}
}

/**
 * Etapas exigidas para uma despesa, na ordem. `criador` diz o que quem lança
 * já cobre: o conselheiro não revisa a si mesmo; quem aprova não precisa de
 * aprovação (era assim antes da Onda 4). `pedido` = pedido de membro: sempre
 * passa por ao menos uma etapa, mesmo abaixo dos limites.
 */
export function planoDeEtapas(
	config: ConfigAprovacao,
	valorCentavos: number,
	criador: { revisa: boolean; aprova: boolean },
	pedido = false
): Nivel[] {
	if (criador.aprova && !pedido) return [];
	const plano: Nivel[] = [];
	if (
		config.conselheiro.ativa &&
		!criador.revisa &&
		valorCentavos >= config.conselheiro.acimaDeCentavos
	) {
		plano.push('conselheiro');
	}
	if (valorCentavos >= config.lider.acimaDeCentavos) plano.push('lider');

	if (pedido && plano.length === 0) {
		plano.push(config.conselheiro.ativa ? 'conselheiro' : 'lider');
	}
	return plano;
}

/** Lê o plano congelado (despesas pendentes de antes da Onda 4 = só liderança). */
export function lerPlano(valor: unknown): Nivel[] {
	if (!Array.isArray(valor)) return ['lider'];
	const plano = valor.filter((v): v is Nivel => (NIVEIS as readonly string[]).includes(v));
	return plano.length > 0 ? plano : ['lider'];
}

export type Decisao = typeof financeApproval.$inferSelect;

/** Próxima etapa sem decisão, ou null se todas foram aprovadas. */
export function etapaAtual(plano: Nivel[], decisoes: readonly Decisao[]): Nivel | null {
	return plano.find((n) => !decisoes.some((d) => d.level === n)) ?? null;
}

export function podeDecidirEtapa(actor: Actor, nivel: Nivel, groupId: string | null): boolean {
	if (can(actor, 'finance.approve', { groupId })) return true;
	return nivel === 'conselheiro' && can(actor, 'finance.review', { groupId });
}

/** Quem é parte interessada na despesa não decide sobre ela. */
export function ehParteDaDespesa(
	actor: Actor,
	despesa: { responsiblePersonId: string; personId: string | null }
): boolean {
	return despesa.responsiblePersonId === actor.personId || despesa.personId === actor.personId;
}

/**
 * Etapas que uma aprovação deste ator cobre a partir de `atual`: quem tem
 * `finance.approve` conclui todas as restantes; o conselheiro, só a sua.
 */
export function etapasCobertas(
	actor: Actor,
	plano: Nivel[],
	atual: Nivel,
	groupId: string | null
): Nivel[] {
	const restantes = plano.slice(plano.indexOf(atual));
	return can(actor, 'finance.approve', { groupId }) ? restantes : [atual];
}

/**
 * Quantas despesas pendentes aguardam decisão deste ator agora, respeitando
 * etapa atual, escopo de subgrupo e proibição de decidir a própria despesa.
 * Bate com o que aparece em `GET /api/financeiro/aprovacoes`.
 */
export async function contarAprovacoesPendentes(banco: Database, actor: Actor): Promise<number> {
	const pendentes = await banco
		.select({
			id: financeTransaction.id,
			groupId: financeTransaction.groupId,
			responsiblePersonId: financeTransaction.responsiblePersonId,
			personId: financeTransaction.personId,
			approvalLevels: financeTransaction.approvalLevels
		})
		.from(financeTransaction)
		.where(
			and(
				eq(financeTransaction.teamId, actor.teamId),
				eq(financeTransaction.status, 'pendente_aprovacao')
			)
		);
	if (pendentes.length === 0) return 0;

	const decisoes = await banco
		.select()
		.from(financeApproval)
		.where(
			inArray(
				financeApproval.transactionId,
				pendentes.map((p) => p.id)
			)
		);
	const porTx = new Map<string, Decisao[]>();
	for (const d of decisoes) {
		const lista = porTx.get(d.transactionId) ?? [];
		lista.push(d);
		porTx.set(d.transactionId, lista);
	}

	let total = 0;
	for (const t of pendentes) {
		if (ehParteDaDespesa(actor, t)) continue;
		const etapa = etapaAtual(lerPlano(t.approvalLevels), porTx.get(t.id) ?? []);
		if (etapa && podeDecidirEtapa(actor, etapa, t.groupId)) total++;
	}
	return total;
}
