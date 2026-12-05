/** A prestação de contas em texto, para o WhatsApp. Pura: o servidor e a tela usam. */
import { formatarCentavos } from './dinheiro';
import type { ResumoFinanceiro } from './tipos';

/**
 * Gera resumo enxuto de prestação de contas pronto para compartilhar no WhatsApp (F5).
 * Não inclui contatos nem dados sensíveis (RN-33).
 */
export function formatarPrestacaoWhatsapp(params: {
	titulo: string;
	resumo: ResumoFinanceiro;
	periodo?: string;
}): string {
	const linhas = [
		`*Prestação de contas — ${params.titulo}*`,
		params.periodo ? `Período: ${params.periodo}` : null,
		'',
		params.resumo.saldoInicialCents !== 0
			? `• Saldo inicial: ${formatarCentavos(params.resumo.saldoInicialCents)}`
			: null,
		`• Arrecadado: ${formatarCentavos(params.resumo.arrecadadoCents)}`,
		`• Despesas: ${formatarCentavos(params.resumo.despesasCents)}`,
		`• *Saldo: ${formatarCentavos(params.resumo.saldoCents)}*`,
		`(${params.resumo.totalMovimentacoes} movimentações confirmadas)`
	].filter((l) => l !== null);

	return linhas.join('\n');
}
