/** A prestação de contas em texto, para o WhatsApp. Pura: o servidor e a tela usam. */
import { formatarCentavos } from './dinheiro';
import type { ResumoFinanceiro } from './tipos';

/**
 * Gera resumo enxuto de prestação de contas pronto para compartilhar no WhatsApp (F5).
 * Não inclui contatos nem dados sensíveis (RN-33). Com o mês (`periodo`), traz o
 * resultado do mês, como a tela: arrecadado menos despesas. O resultado de um mês não é
 * o saldo da equipe, e o saldo inicial não é dinheiro arrecadado.
 */
export function formatarPrestacaoWhatsapp(params: {
	titulo: string;
	resumo: ResumoFinanceiro;
	/** O mês da prestação, por extenso. Sem ele, a prestação é de todo o período. */
	periodo?: string;
}): string {
	const { resumo } = params;
	const doMes = Boolean(params.periodo);
	const linhas = [
		`*Prestação de contas — ${params.titulo}*`,
		doMes ? `Período: ${params.periodo}` : null,
		'',
		!doMes && resumo.saldoInicialCents !== 0
			? `• Saldo inicial: ${formatarCentavos(resumo.saldoInicialCents)}`
			: null,
		`• Arrecadado: ${formatarCentavos(resumo.arrecadadoCents)}`,
		`• Despesas: ${formatarCentavos(resumo.despesasCents)}`,
		doMes
			? `• *Resultado do mês: ${formatarCentavos(resumo.arrecadadoCents - resumo.despesasCents)}*`
			: `• *Saldo: ${formatarCentavos(resumo.saldoCents)}*`,
		`(${resumo.totalMovimentacoes} movimentações confirmadas)`
	].filter((l) => l !== null);

	return linhas.join('\n');
}
