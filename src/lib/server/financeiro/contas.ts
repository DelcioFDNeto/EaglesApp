/** Contas do caixa: a conta ativa da equipe e o saldo inicial de cada uma. */
import { and, eq } from 'drizzle-orm';
import type { Database } from '$server/db';
import { financeAccount, financeCategory, financeTransaction } from '$server/db/schema';

export type SaldoInicialDaConta = {
	movimentacaoId: string;
	amountCents: number;
	occurredAt: Date;
};

/** A conta, se for da equipe e estiver ativa. */
export async function contaAtivaDaEquipe(banco: Database, teamId: string, id: string) {
	const [conta] = await banco
		.select()
		.from(financeAccount)
		.where(
			and(
				eq(financeAccount.id, id),
				eq(financeAccount.teamId, teamId),
				eq(financeAccount.active, true)
			)
		)
		.limit(1);
	return conta;
}

/**
 * O saldo inicial que vale em cada conta: a entrada confirmada na categoria de saldo
 * inicial que ainda não foi estornada. Uma por conta (a API não deixa lançar outra).
 */
export async function saldosIniciaisVigentes(
	banco: Database,
	teamId: string
): Promise<Map<string, SaldoInicialDaConta>> {
	const linhas = await banco
		.select({
			id: financeTransaction.id,
			accountId: financeTransaction.accountId,
			amountCents: financeTransaction.amountCents,
			occurredAt: financeTransaction.occurredAt,
			reversesTransactionId: financeTransaction.reversesTransactionId,
			status: financeTransaction.status
		})
		.from(financeTransaction)
		.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
		// Originais e estornos juntos: os estornos dizem quais originais caíram.
		.where(
			and(eq(financeTransaction.teamId, teamId), eq(financeCategory.systemKind, 'saldo_inicial'))
		);
	const estornadas = new Set(
		linhas.map((l) => l.reversesTransactionId).filter((id): id is string => Boolean(id))
	);
	const vigentes = new Map<string, SaldoInicialDaConta>();
	for (const l of linhas) {
		if (l.reversesTransactionId || estornadas.has(l.id) || l.status !== 'confirmada') continue;
		if (!l.accountId) continue;
		vigentes.set(l.accountId, {
			movimentacaoId: l.id,
			amountCents: l.amountCents,
			occurredAt: l.occurredAt
		});
	}
	return vigentes;
}
