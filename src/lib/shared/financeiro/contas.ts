/**
 * Que conta recebe cada forma de pagamento (spec do painel, seção 4). Puro: o servidor
 * usa ao lançar e a folha usa para saber quando a escolha da conta aparece.
 */

/** Uma conta do caixa, só com o que a regra olha. */
export type ContaParaMetodo = { id: string; kind: string; active: boolean };

/** Tipos de conta que recebem cada forma de pagamento. */
export function tiposDeContaDoMetodo(metodo: string): readonly string[] {
	return metodo === 'especie' ? ['especie', 'caixa'] : ['banco', 'pix'];
}

/** As contas ativas que podem receber a forma de pagamento. */
export function contasDoMetodo<C extends ContaParaMetodo>(
	contas: readonly C[],
	metodo: string
): C[] {
	const tipos = tiposDeContaDoMetodo(metodo);
	return contas.filter((c) => c.active && tipos.includes(c.kind));
}

/**
 * A conta de uma forma de pagamento: dinheiro vai para a espécie (ou caixa); as
 * outras formas, para o banco. Só contas ativas. Nenhuma: sem conta. Mais de uma:
 * quem lança escolhe.
 */
export function contaPorMetodo(
	contas: readonly ContaParaMetodo[],
	metodo: string
): { contaId: string | null } | { erro: 'ambigua' } {
	const candidatas = contasDoMetodo(contas, metodo);
	if (candidatas.length === 0) return { contaId: null };
	if (candidatas.length === 1) return { contaId: candidatas[0]!.id };
	return { erro: 'ambigua' };
}
