/**
 * Quem vê e quem mexe no financeiro (RN-24), num lugar só: as rotas do financeiro
 * perguntam aqui em vez de repetir a regra.
 *
 *   - Vê tudo: `finance.view_all`, ou `finance.view_group` com escopo global (o
 *     conselheiro padrão, que já vê todos os lançamentos).
 *   - Conselheiro com escopo de grupo: os lançamentos dos grupos dele e os próprios.
 *   - Membro (`finance.view_own`): só os próprios (`personId` é ele).
 */
import { eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../db';
import { financeTransaction } from '../db/schema';
import { flagAtiva } from '../auth/middleware';
import { can, groupsWhere, type Actor } from '../policy/policy';
import type { PermissoesFinanceiro } from '$shared/financeiro/tipos';

export type EscopoFinanceiro = { veTudo: boolean; grupos: string[]; proprio: boolean };

export function escopoFinanceiro(actor: Actor): EscopoFinanceiro {
	return {
		veTudo: can(actor, 'finance.view_all') || can(actor, 'finance.view_group'),
		grupos: groupsWhere(actor, 'finance.view_group'),
		proprio: can(actor, 'finance.view_own', { personId: actor.personId })
	};
}

/** Sem nenhuma das três, a pessoa não tem acesso ao financeiro (403). */
export function semAcessoAoFinanceiro(escopo: EscopoFinanceiro): boolean {
	return !escopo.veTudo && escopo.grupos.length === 0 && !escopo.proprio;
}

export function podeVerMovimentacao(
	escopo: EscopoFinanceiro,
	mov: { groupId: string | null; personId: string | null },
	personId: string
): boolean {
	if (escopo.veTudo) return true;
	if (mov.groupId !== null && escopo.grupos.includes(mov.groupId)) return true;
	return (escopo.proprio || escopo.grupos.length > 0) && mov.personId === personId;
}

/**
 * A mesma regra de `podeVerMovimentacao`, como condição do SQL: o escopo precisa ir
 * para a consulta, antes do `limit`, ou o membro perderia o que é dele quando a equipe
 * tem mais lançamentos novos do que a página. `undefined` quando vê tudo.
 */
export function condicaoDeEscopo(escopo: EscopoFinanceiro, personId: string): SQL | undefined {
	if (escopo.veTudo) return undefined;
	if (escopo.grupos.length > 0) {
		return or(
			inArray(financeTransaction.groupId, escopo.grupos),
			eq(financeTransaction.personId, personId)
		);
	}
	if (escopo.proprio) return eq(financeTransaction.personId, personId);
	return sql`false`;
}

/** Quem lança no livro-caixa (em todo o financeiro ou em algum subgrupo). */
export function podeLancarNoFinanceiro(actor: Actor): boolean {
	return can(actor, 'finance.create') || groupsWhere(actor, 'finance.create').length > 0;
}

/** Quem gerencia o financeiro: contas, categorias, saldo inicial e contribuição mensal. */
export function podeGerenciarFinanceiro(actor: Actor): boolean {
	return can(actor, 'finance.approve') || can(actor, 'settings.manage');
}

export async function permissoesFinanceiro(
	banco: Database,
	actor: Actor
): Promise<PermissoesFinanceiro> {
	const aprovacaoDespesasAtiva = await flagAtiva(banco, actor.teamId, 'aprovacao_despesas');
	const podeLancar = podeLancarNoFinanceiro(actor);
	return {
		veTudo: escopoFinanceiro(actor).veTudo,
		podeLancar,
		// Onda 4: pedir reembolso (membro), revisar (conselheiro) e configurar etapas.
		podePedir:
			aprovacaoDespesasAtiva &&
			!podeLancar &&
			can(actor, 'finance.request', { personId: actor.personId }),
		podeEstornar: can(actor, 'finance.reverse'),
		podeGerenciar: podeGerenciarFinanceiro(actor),
		podeRevisar:
			can(actor, 'finance.review') ||
			groupsWhere(actor, 'finance.review').length > 0 ||
			can(actor, 'finance.approve') ||
			groupsWhere(actor, 'finance.approve').length > 0,
		podeAprovar: can(actor, 'finance.approve'),
		aprovacaoDespesasAtiva,
		podeConfigurarAprovacao: can(actor, 'settings.manage')
	};
}
