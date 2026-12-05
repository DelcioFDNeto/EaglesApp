/**
 * A folha de lançamento rápido sem a tela: o estado dos campos e o pedido em que ele
 * vira (spec do painel, seção 4). Puro, para testar sem navegador.
 *
 *   - Campo escondido não vai no pedido: o evento só em Vendas e saídas, o comprovante
 *     só em saídas, quem pagou e os meses só na contribuição mensal.
 *   - A data de hoje não vai (o servidor usa o instante do lançamento); as outras vão
 *     ao meio-dia de Brasília, para não trocar de dia em fuso nenhum.
 */
import { formatarCentavos, reaisParaCentavos } from '$shared/financeiro/dinheiro';
import type { Mes } from '$shared/financeiro/tipos';

export type TipoFolha = 'entrada' | 'saida' | 'entre_contas';
export type MetodoFolha = 'pix' | 'especie' | 'cartao' | 'transferencia';

export type EstadoFolha = {
	tipo: TipoFolha;
	valorTexto: string;
	categoriaId: string | null;
	metodo: MetodoFolha;
	contaId: string | null;
	/** `AAAA-MM-DD`, no calendário de Brasília. */
	data: string;
	// Contribuição mensal
	pessoaId: string | null;
	meses: readonly Mes[];
	// Vendas
	eventoId: string | null;
	pixTexto: string;
	dinheiroTexto: string;
	// "Mais detalhes"
	grupoId: string | null;
	descricao: string;
	comprovanteUrl: string | null;
	// Entre contas
	deContaId: string | null;
	paraContaId: string | null;
};

export type ContextoFolha = {
	/** A categoria da contribuição mensal (`null` sem a configuração ligada). */
	categoriaMensalId: string | null;
	/** A categoria de slug `vendas`. */
	categoriaVendasId: string | null;
	/** Hoje, `AAAA-MM-DD`, em Brasília. */
	hoje: string;
};

export type RotaFolha = '/api/financeiro/movimentacoes' | '/api/financeiro/transferencias';

export type PedidoFolha =
	{ ok: true; rota: RotaFolha; corpo: Record<string, unknown> } | { ok: false; erro: string };

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Entrada, Pix, hoje e, na contribuição mensal, o mês de hoje. */
export function estadoInicial(ctx: ContextoFolha, parcial: Partial<EstadoFolha> = {}): EstadoFolha {
	return {
		tipo: 'entrada',
		valorTexto: '',
		categoriaId: null,
		metodo: 'pix',
		contaId: null,
		data: ctx.hoje,
		pessoaId: null,
		meses: [ctx.hoje.slice(0, 7)],
		eventoId: null,
		pixTexto: '',
		dinheiroTexto: '',
		grupoId: null,
		descricao: '',
		comprovanteUrl: null,
		deContaId: null,
		paraContaId: null,
		...parcial
	};
}

export function ehMensal(e: EstadoFolha, ctx: ContextoFolha): boolean {
	return e.tipo === 'entrada' && e.categoriaId !== null && e.categoriaId === ctx.categoriaMensalId;
}

export function ehVendas(e: EstadoFolha, ctx: ContextoFolha): boolean {
	return e.tipo === 'entrada' && e.categoriaId !== null && e.categoriaId === ctx.categoriaVendasId;
}

/** As formas de pagamento que o pedido usa (para saber se a conta precisa ser escolhida). */
export function metodosDoPedido(e: EstadoFolha, ctx: ContextoFolha): MetodoFolha[] {
	if (e.tipo === 'entre_contas') return [];
	if (!ehVendas(e, ctx)) return [e.metodo];
	const metodos: MetodoFolha[] = [];
	if (e.pixTexto.trim()) metodos.push('pix');
	if (e.dinheiroTexto.trim()) metodos.push('especie');
	return metodos;
}

/** O `occurredAt` da data escolhida: nenhum para hoje; meio-dia de Brasília para as outras. */
export function instanteDaData(
	data: string,
	hoje: string
): { erro: string } | { occurredAt?: string } {
	if (!DATA_RE.test(data)) return { erro: 'Informe a data.' };
	if (data > hoje) return { erro: 'A data não pode ser no futuro.' };
	if (data === hoje) return {};
	const instante = new Date(`${data}T12:00:00-03:00`);
	if (Number.isNaN(instante.getTime())) return { erro: 'Informe a data.' };
	return { occurredAt: instante.toISOString() };
}

function comOpcionais(
	corpo: Record<string, unknown>,
	opcionais: Record<string, string | null | undefined>
): Record<string, unknown> {
	for (const [chave, valor] of Object.entries(opcionais)) {
		const limpo = valor?.trim();
		if (limpo) corpo[chave] = limpo;
	}
	return corpo;
}

/** O pedido à API, ou o primeiro erro na ordem em que os campos aparecem. */
export function montarPedido(e: EstadoFolha, ctx: ContextoFolha): PedidoFolha {
	const falha = (erro: string): PedidoFolha => ({ ok: false, erro });

	if (e.tipo === 'entre_contas') {
		const amountCents = reaisParaCentavos(e.valorTexto);
		if (amountCents === null) return falha('Informe um valor maior que zero.');
		if (!e.deContaId || !e.paraContaId) return falha('Escolha as duas contas.');
		if (e.deContaId === e.paraContaId) return falha('Escolha duas contas diferentes.');
		const data = instanteDaData(e.data, ctx.hoje);
		if ('erro' in data) return falha(data.erro);
		return {
			ok: true,
			rota: '/api/financeiro/transferencias',
			corpo: comOpcionais(
				{ deContaId: e.deContaId, paraContaId: e.paraContaId, amountCents },
				{ occurredAt: data.occurredAt, description: e.descricao }
			)
		};
	}

	const vendas = ehVendas(e, ctx);
	const mensal = ehMensal(e, ctx);
	const corpo: Record<string, unknown> = { kind: e.tipo, categoryId: e.categoriaId };

	if (vendas) {
		const partes: { paymentMethod: MetodoFolha; amountCents: number }[] = [];
		for (const [texto, metodo] of [
			[e.pixTexto, 'pix'],
			[e.dinheiroTexto, 'especie']
		] as const) {
			if (!texto.trim()) continue;
			const amountCents = reaisParaCentavos(texto);
			if (amountCents === null) return falha('Informe um valor maior que zero.');
			partes.push({ paymentMethod: metodo, amountCents });
		}
		if (partes.length === 0) return falha('Informe o valor em Pix ou em dinheiro.');
		corpo.partes = partes;
	} else {
		const amountCents = reaisParaCentavos(e.valorTexto);
		if (amountCents === null) return falha('Informe um valor maior que zero.');
		corpo.amountCents = amountCents;
		corpo.paymentMethod = e.metodo;
	}

	if (!e.categoriaId) return falha('Escolha uma categoria.');
	if (mensal) {
		if (!e.pessoaId) return falha('Informe quem pagou.');
		if (e.meses.length === 0) return falha('Marque pelo menos um mês.');
		corpo.personId = e.pessoaId;
		corpo.referenceMonths = [...e.meses].sort();
	}

	const data = instanteDaData(e.data, ctx.hoje);
	if ('erro' in data) return falha(data.erro);

	return {
		ok: true,
		rota: '/api/financeiro/movimentacoes',
		corpo: comOpcionais(corpo, {
			occurredAt: data.occurredAt,
			accountId: e.contaId,
			eventId: vendas || e.tipo === 'saida' ? e.eventoId : null,
			receiptUrl: e.tipo === 'saida' ? e.comprovanteUrl : null,
			groupId: e.grupoId,
			description: e.descricao
		})
	};
}

/** `30,00`: o valor como a pessoa digita, sem o "R$". */
function centavosParaTexto(cents: number): string {
	return formatarCentavos(cents).replace(/^R\$\s*/, '');
}

/**
 * O Valor ao escolher quem pagou: o mínimo da pessoa entra só no campo vazio ou no valor
 * que a própria folha pôs antes (`preenchidoAntes`). O que a pessoa digitou nunca muda.
 */
export function valorComMinimo(
	atual: string,
	preenchidoAntes: string | null,
	minimoCents: number | null | undefined
): { valorTexto: string; preenchido: string | null } {
	const daFolha = preenchidoAntes !== null && atual === preenchidoAntes;
	if (atual.trim() && !daFolha) return { valorTexto: atual, preenchido: null };
	if (!minimoCents) return { valorTexto: daFolha ? '' : atual, preenchido: null };
	const texto = centavosParaTexto(minimoCents);
	return { valorTexto: texto, preenchido: texto };
}
