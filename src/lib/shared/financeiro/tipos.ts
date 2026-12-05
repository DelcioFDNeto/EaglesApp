/** Tipos do financeiro que a API e a tela compartilham. */

/** Um mês no formato `AAAA-MM`, no fuso de Brasília. */
export type Mes = string;

/** Situação de quem contribui num mês: `fora` é antes do início ou depois do fim. */
export type SituacaoMes = 'pago' | 'parcial' | 'falta' | 'fora';

export type ResumoContribuinte = {
	situacao: SituacaoMes;
	pagoCents: number;
	faltaCents: number;
	/** Meses já acabados, dentro da janela da pessoa, sem chegar ao mínimo. */
	mesesAtrasados: number;
};

/** O que a pessoa pode fazer no financeiro; a tela só esconde o que a API já nega. */
export type PermissoesFinanceiro = {
	/** Vê todos os lançamentos e o saldo da equipe (líder e conselheiro com escopo global). */
	veTudo: boolean;
	podeLancar: boolean;
	/** Pede reembolso (com a aprovação de despesas ligada e sem poder lançar). */
	podePedir: boolean;
	podeEstornar: boolean;
	/** Mexe em contas, categorias, saldo inicial e contribuição mensal. */
	podeGerenciar: boolean;
	podeRevisar: boolean;
	podeAprovar: boolean;
	aprovacaoDespesasAtiva: boolean;
	/** Muda as etapas da aprovação de despesas (`settings.manage`). */
	podeConfigurarAprovacao: boolean;
};

/** Uma linha de GET /api/financeiro/movimentacoes, como chega à tela. */
export type LinhaMovimentacao = {
	id: string;
	kind: 'entrada' | 'saida';
	amountCents: number;
	occurredAt: string;
	paymentMethod: string;
	description: string;
	status: string;
	receiptUrl: string | null;
	reversesTransactionId: string | null;
	rejectionReason: string | null;
	categoryId: string;
	categoryName: string;
	accountId: string | null;
	accountName: string | null;
	responsiblePersonId: string;
	responsibleName: string;
	personId: string | null;
	contributorName: string | null;
	eventId: string | null;
	eventTitle: string | null;
	groupId: string | null;
	groupName: string | null;
	createdAt: string;
	systemKind: 'saldo_inicial' | 'transferencia' | null;
	referenceMonth: Mes | null;
	transferId: string | null;
	jaEstornada: boolean;
};

/** A contribuição mensal da equipe: a categoria (uma só) e o mês em que começa a contar. */
export type ConfigContribuicao = { categoriaId: string; inicio: Mes };

/** Um mês na grade de contribuições. */
export type CelulaMes = { pagoCents: number; situacao: SituacaoMes };

/** Uma pessoa da lista de contribuintes, no mês pedido. */
export type LinhaContribuinte = ResumoContribuinte & {
	contribuinteId: string;
	personId: string;
	nome: string;
	/** O início que vale: o maior entre o geral (configuração) e o da pessoa. */
	inicio: Mes;
	fim: Mes | null;
	minimoCents: number | null;
	/** Meses acabados, desde o início, sem chegar ao mínimo (os que `mesesAtrasados` conta). */
	mesesEmAberto: Mes[];
	/** Os 12 meses do ano do mês pedido. */
	meses: Record<Mes, CelulaMes>;
};

export type ContribuicoesDoMes = {
	config: ConfigContribuicao | null;
	mes: Mes;
	mesAtual: Mes;
	/** Quem tem janela no ano do mês pedido, em ordem de nome. */
	linhas: LinhaContribuinte[];
	/** Líderes e conselheiros que ainda não estão na lista (só para quem vê tudo). */
	foraDaLista: { personId: string; nome: string }[];
	podeGerenciar: boolean;
	podeLancar: boolean;
};
