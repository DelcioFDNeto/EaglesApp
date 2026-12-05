/**
 * Lançar no livro-caixa (RN-20, RN-22, RN-23, RN-25, RN-28) com o financeiro em painel:
 *
 *   - a conta vem da forma de pagamento: dinheiro vai para a espécie, o resto para a
 *     conta; com mais de uma candidata, quem lança escolhe;
 *   - a contribuição mensal leva o mês de referência, um lançamento por mês, e aceita
 *     valor abaixo do mínimo (o mês fica parcial);
 *   - a venda pode vir em duas partes (Pix e dinheiro), um lançamento em cada conta;
 *   - a descrição em branco é escrita aqui.
 *
 * Tudo o que um pedido cria entra numa transação só, com auditoria por linha.
 */
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '$server/db';
import {
	auditLog,
	contributionRule,
	event as eventTable,
	financeAccount,
	financeCategory,
	financeTransaction,
	group as groupTable,
	groupMember,
	person as personTable,
	personRole as personRoleTable,
	role as roleTable
} from '$server/db/schema';
import { flagAtiva } from '../auth/middleware';
import { can, type Actor } from '../policy/policy';
import { notificarAprovadoresDespesa, notificarPessoa } from '../notificacoes/motor';
import { formatarCentavos } from '$shared/financeiro/dinheiro';
import { ehMes, mesDe, rotuloMes } from '$shared/financeiro/meses';
import type { Mes } from '$shared/financeiro/tipos';
import { lerConfigAprovacao, planoDeEtapas } from './aprovacao';
import { lerConfigContribuicao } from './config-contribuicao';

const RECEIPT_ARQUIVO_RE =
	/^\/api\/arquivos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function receiptUrlValida(valor: string): boolean {
	if (valor === '') return true;
	if (RECEIPT_ARQUIVO_RE.test(valor)) return true;
	try {
		const parsed = new URL(valor);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:';
	} catch {
		return false;
	}
}

const METODOS = ['pix', 'especie', 'cartao', 'transferencia', 'outro'] as const;
const valorSchema = z.number().int().positive('O valor deve ser maior que zero.');

export const lancamentoSchema = z
	.object({
		kind: z.enum(['entrada', 'saida']),
		categoryId: z.string().uuid(),
		accountId: z.string().uuid().optional().nullable(),
		/** Valor de cada linha; na contribuição mensal, o valor de cada mês. */
		amountCents: valorSchema.optional(),
		/** Venda em duas partes: no lugar de `amountCents` e `paymentMethod`. */
		partes: z
			.array(z.object({ paymentMethod: z.enum(METODOS), amountCents: valorSchema }).strict())
			.min(1)
			.max(2)
			.optional(),
		occurredAt: z.string().datetime().optional(),
		paymentMethod: z.enum(METODOS).default('pix'),
		/** Em branco, o servidor escreve (`descricaoAutomatica`). */
		description: z.string().trim().max(400).default(''),
		personId: z.string().uuid().optional().nullable(),
		eventId: z.string().uuid().optional().nullable(),
		groupId: z.string().uuid().optional().nullable(),
		receiptUrl: z
			.string()
			.trim()
			.max(2048)
			.refine(receiptUrlValida, {
				message: 'Informe uma URL http(s) válida ou anexe um comprovante.'
			})
			.optional()
			.nullable(),
		referenceMonths: z
			.array(z.string().refine(ehMes, 'Informe o mês no formato AAAA-MM.'))
			.min(1)
			.max(24)
			.optional()
	})
	.superRefine((d, ctx) => {
		if ((d.amountCents === undefined) === (d.partes === undefined)) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['amountCents'],
				message: 'Informe o valor ou as partes da venda, um dos dois.'
			});
		}
		if (d.partes && d.kind !== 'entrada') {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['partes'],
				message: 'Só entradas se dividem em partes.'
			});
		}
		if (d.partes && new Set(d.partes.map((p) => p.paymentMethod)).size !== d.partes.length) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['partes'],
				message: 'Cada parte vai numa forma de pagamento diferente.'
			});
		}
		if (d.referenceMonths && new Set(d.referenceMonths).size !== d.referenceMonths.length) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['referenceMonths'],
				message: 'Há mês repetido.'
			});
		}
	});

export type DadosLancamento = z.output<typeof lancamentoSchema>;

export type FinanceTransactionRow = typeof financeTransaction.$inferSelect;

export type ResultadoLancamento =
	| { ok: true; movimentacoes: FinanceTransactionRow[]; mensagem: string }
	| { ok: false; status: 400 | 403 | 404 | 409; erro: string };

/** Tipos de conta que recebem cada forma de pagamento. */
function tiposDeContaDoMetodo(metodo: string): readonly string[] {
	return metodo === 'especie' ? ['especie', 'caixa'] : ['banco', 'pix'];
}

/**
 * A conta de uma forma de pagamento: dinheiro vai para a espécie (ou caixa); as
 * outras formas, para o banco. Só contas ativas. Nenhuma: sem conta. Mais de uma:
 * quem lança escolhe.
 */
export function contaPorMetodo(
	contas: readonly { id: string; kind: string; active: boolean }[],
	metodo: string
): { contaId: string | null } | { erro: 'ambigua' } {
	const tipos = tiposDeContaDoMetodo(metodo);
	const candidatas = contas.filter((c) => c.active && tipos.includes(c.kind));
	if (candidatas.length === 0) return { contaId: null };
	if (candidatas.length === 1) return { contaId: candidatas[0]!.id };
	return { erro: 'ambigua' };
}

/** A descrição que o servidor escreve quando quem lança deixa em branco. */
export function descricaoAutomatica(a: {
	categoriaNome: string;
	mensal: boolean;
	mes?: Mes;
	eventoTitulo?: string | null;
}): string {
	if (a.mensal && a.mes) return `Contribuição de ${rotuloMes(a.mes)}`;
	if (a.eventoTitulo) return `${a.categoriaNome}: ${a.eventoTitulo}`;
	return a.categoriaNome;
}

/** Relógio de celular um pouco adiantado não é "no futuro". */
const FOLGA_FUTURO_MS = 60_000;

/** Nenhum lançamento é no futuro: o saldo é o de hoje. */
export function ehNoFuturo(data: Date, agora = new Date()): boolean {
	return data.getTime() > agora.getTime() + FOLGA_FUTURO_MS;
}

function falha(status: 400 | 403 | 404 | 409, erro: string): ResultadoLancamento {
	return { ok: false, status, erro };
}

export async function registrarLancamento(
	banco: Database,
	actor: Actor,
	entrada: DadosLancamento
): Promise<ResultadoLancamento> {
	const dados = { ...entrada };
	const agora = new Date();
	const ocorreuEm = dados.occurredAt ? new Date(dados.occurredAt) : agora;
	if (ehNoFuturo(ocorreuEm, agora)) return falha(400, 'A data não pode ser no futuro.');

	const aprovacaoLigada = await flagAtiva(banco, actor.teamId, 'aprovacao_despesas');

	// Onda 4: quem não lança (membro) pode PEDIR uma despesa/reembolso, que
	// entra pendente na fila de aprovação. Só com o fluxo de aprovação ligado,
	// só saída, no próprio nome e no próprio subgrupo (ou sem subgrupo).
	const pedido =
		!can(actor, 'finance.create', { groupId: dados.groupId ?? null }) &&
		can(actor, 'finance.request', { personId: actor.personId });

	if (pedido) {
		if (!aprovacaoLigada) {
			return falha(409, 'Pedidos de reembolso dependem do fluxo de aprovação de despesas ligado.');
		}
		if (dados.kind !== 'saida') {
			return falha(400, 'Só despesas podem ser pedidas para aprovação.');
		}
		if (dados.personId && dados.personId !== actor.personId) {
			return falha(403, 'O pedido é sempre em seu nome.');
		}
		if (dados.groupId) {
			const [meu] = await banco
				.select({ id: groupMember.id })
				.from(groupMember)
				.where(
					and(eq(groupMember.personId, actor.personId), eq(groupMember.groupId, dados.groupId))
				)
				.limit(1);
			if (!meu) return falha(403, 'Peça só para o seu subgrupo.');
		}
		dados.personId = actor.personId;
		dados.accountId = null;
	} else if (!can(actor, 'finance.create', { groupId: dados.groupId ?? null })) {
		return falha(403, 'Você não tem permissão para lançar movimentações neste escopo.');
	}

	const [categoria] = await banco
		.select()
		.from(financeCategory)
		.where(
			and(
				eq(financeCategory.id, dados.categoryId),
				eq(financeCategory.teamId, actor.teamId),
				eq(financeCategory.active, true)
			)
		)
		.limit(1);

	if (!categoria) return falha(404, 'Categoria financeira não encontrada.');
	if (categoria.systemKind) {
		return falha(400, 'Esta categoria é do sistema: use o saldo inicial ou o entre contas.');
	}
	if (categoria.kind !== dados.kind) {
		return falha(
			400,
			`A categoria "${categoria.name}" é de ${categoria.kind}, não de ${dados.kind}.`
		);
	}

	const config = await lerConfigContribuicao(banco, actor.teamId);
	const mensal = config?.categoriaId === categoria.id;
	if (dados.referenceMonths && !mensal) {
		return falha(400, 'Mês de referência só vale para a contribuição mensal.');
	}
	if (mensal && !dados.personId) return falha(400, 'Informe quem pagou.');

	if (dados.groupId) {
		const [g] = await banco
			.select({ id: groupTable.id })
			.from(groupTable)
			.where(and(eq(groupTable.id, dados.groupId), eq(groupTable.teamId, actor.teamId)))
			.limit(1);
		if (!g) return falha(404, 'Grupo não encontrado.');
	}

	let eventoTitulo: string | null = null;
	if (dados.eventId) {
		const [e] = await banco
			.select({ id: eventTable.id, title: eventTable.title })
			.from(eventTable)
			.where(and(eq(eventTable.id, dados.eventId), eq(eventTable.teamId, actor.teamId)))
			.limit(1);
		if (!e) return falha(404, 'Evento não encontrado.');
		eventoTitulo = e.title;
	}

	if (dados.personId) {
		const [p] = await banco
			.select({ id: personTable.id })
			.from(personTable)
			.where(and(eq(personTable.id, dados.personId), eq(personTable.teamId, actor.teamId)))
			.limit(1);
		if (!p) return falha(404, 'Pessoa não encontrada.');
	}

	const partes = dados.partes ?? [
		{ paymentMethod: dados.paymentMethod, amountCents: dados.amountCents! }
	];
	const totalPorMes = partes.reduce((soma, p) => soma + p.amountCents, 0);

	// RN-22: valor mínimo nas entradas (doação nunca tem mínimo). Na contribuição
	// mensal, abaixo do mínimo é aceito: o mês fica parcial (spec, seção 9).
	if (!mensal && dados.kind === 'entrada' && !categoria.isDonation) {
		const regras = await banco
			.select()
			.from(contributionRule)
			.where(
				and(
					eq(contributionRule.teamId, actor.teamId),
					eq(contributionRule.categoryId, categoria.id),
					eq(contributionRule.active, true)
				)
			);

		if (regras.length > 0) {
			let papeisContribuinte = new Set<string>();
			if (dados.personId) {
				const papeis = await banco
					.select({ key: roleTable.key })
					.from(personRoleTable)
					.innerJoin(roleTable, eq(roleTable.id, personRoleTable.roleId))
					.where(eq(personRoleTable.personId, dados.personId));
				papeisContribuinte = new Set(papeis.map((p) => p.key));
			}

			const regraAplicavel =
				regras.find((r) => r.roleKey !== null && papeisContribuinte.has(r.roleKey)) ??
				regras.find((r) => r.roleKey === null);

			if (regraAplicavel && totalPorMes < regraAplicavel.minAmountCents) {
				return falha(
					400,
					`O valor mínimo para "${categoria.name}" é ${formatarCentavos(regraAplicavel.minAmountCents)}.`
				);
			}
		}
	}

	// A conta de cada parte. Pedido de membro fica sem conta, como antes. A conta
	// escolhida vale para o lançamento único; numa venda em partes, só para a parte
	// do mesmo tipo (a escolha aparece quando o Pix tem mais de uma conta possível).
	const contaDaParte: (string | null)[] = pedido ? partes.map(() => null) : [];
	if (!pedido) {
		const contas = await banco
			.select({ id: financeAccount.id, kind: financeAccount.kind, active: financeAccount.active })
			.from(financeAccount)
			.where(eq(financeAccount.teamId, actor.teamId));
		const escolhida = dados.accountId
			? contas.find((c) => c.id === dados.accountId && c.active)
			: undefined;
		if (dados.accountId && !escolhida) return falha(404, 'Conta não encontrada.');

		for (const parte of partes) {
			if (
				escolhida &&
				(!dados.partes || tiposDeContaDoMetodo(parte.paymentMethod).includes(escolhida.kind))
			) {
				contaDaParte.push(escolhida.id);
				continue;
			}
			const achada = contaPorMetodo(contas, parte.paymentMethod);
			if ('erro' in achada) return falha(400, 'Escolha a conta.');
			contaDaParte.push(achada.contaId);
		}
	}

	// RN-23 & RN-29: aprovação de despesas nasce desligada. Ligada, a despesa
	// recebe o plano de etapas (Onda 4), congelado no lançamento. Partes e meses
	// são só de entrada: uma despesa é sempre uma linha.
	const plano =
		dados.kind === 'saida' && aprovacaoLigada
			? planoDeEtapas(
					await lerConfigAprovacao(banco, actor.teamId),
					totalPorMes,
					{
						revisa: !pedido && can(actor, 'finance.review', { groupId: dados.groupId ?? null }),
						aprova: !pedido && can(actor, 'finance.approve', { groupId: dados.groupId ?? null })
					},
					pedido
				)
			: [];
	const precisaAprovacao = plano.length > 0;
	const statusInicial = precisaAprovacao ? 'pendente_aprovacao' : 'confirmada';

	const meses: (Mes | null)[] = mensal ? (dados.referenceMonths ?? [mesDe(ocorreuEm)]) : [null];
	const linhas = meses.flatMap((mes) =>
		partes.map((parte, i) => ({
			teamId: actor.teamId,
			accountId: contaDaParte[i] ?? null,
			categoryId: categoria.id,
			kind: dados.kind,
			amountCents: parte.amountCents,
			occurredAt: ocorreuEm,
			paymentMethod: parte.paymentMethod,
			description:
				dados.description ||
				descricaoAutomatica({
					categoriaNome: categoria.name,
					mensal,
					mes: mes ?? undefined,
					eventoTitulo
				}),
			responsiblePersonId: actor.personId,
			personId: dados.personId ?? null,
			eventId: dados.eventId ?? null,
			groupId: dados.groupId ?? null,
			receiptUrl: dados.receiptUrl ? dados.receiptUrl : null,
			status: statusInicial,
			approvalLevels: precisaAprovacao ? plano : null,
			referenceMonth: mes
		}))
	);

	const criadas = await banco.transaction(async (tx) => {
		const inseridas: FinanceTransactionRow[] = [];
		// Uma de cada vez, para a resposta sair na ordem dos meses e das partes.
		for (const linha of linhas) {
			const [criada] = await tx.insert(financeTransaction).values(linha).returning();
			if (!criada) throw new Error('lançamento não gravado');
			inseridas.push(criada);
			await tx.insert(auditLog).values({
				teamId: actor.teamId,
				actorPersonId: actor.personId,
				action: 'finance.transaction_created',
				entity: 'finance_transaction',
				entityId: criada.id,
				after: {
					kind: criada.kind,
					amountCents: criada.amountCents,
					status: criada.status,
					categoryId: criada.categoryId,
					groupId: criada.groupId,
					eventId: criada.eventId,
					...(criada.referenceMonth && { referenceMonth: criada.referenceMonth }),
					...(precisaAprovacao && { etapas: plano, pedido })
				}
			});
		}
		return inseridas;
	});

	const primeira = criadas[0]!;
	if (primeira.personId && primeira.status === 'confirmada' && primeira.kind === 'entrada') {
		// Um aviso por registro, mesmo com vários meses (spec, seção 2).
		const total = criadas.reduce((soma, m) => soma + m.amountCents, 0);
		const mesesDoAviso = [
			...new Set(criadas.map((m) => m.referenceMonth).filter((m): m is Mes => Boolean(m)))
		].sort();
		const detalhe =
			mesesDoAviso.length > 1
				? `${rotuloMes(mesesDoAviso[0]!)} a ${rotuloMes(mesesDoAviso.at(-1)!)}`
				: primeira.description;
		try {
			await notificarPessoa(banco, {
				teamId: actor.teamId,
				personId: primeira.personId,
				kind: 'financeiro',
				title: 'Contribuição registrada',
				body: `${categoria.name}: ${formatarCentavos(total)} (${detalhe}).`,
				href: '/financeiro',
				dedupeKey: `financeiro:mov:${primeira.id}`
			});
		} catch {
			// Melhor esforço: nunca desfaz o lançamento financeiro.
		}
	} else if (primeira.status === 'pendente_aprovacao' && precisaAprovacao) {
		await notificarAprovadoresDespesa(banco, {
			teamId: actor.teamId,
			transactionId: primeira.id,
			descricao: primeira.description,
			valorFormatado: formatarCentavos(primeira.amountCents),
			groupId: primeira.groupId,
			solicitantePersonId: actor.personId,
			primeiraEtapa: plano[0]!
		});
	}

	const mensagem =
		criadas.length > 1
			? `${criadas.length} lançamentos registrados no livro-caixa.`
			: statusInicial === 'pendente_aprovacao'
				? pedido
					? 'Pedido enviado para aprovação. Você será avisado da decisão.'
					: 'Despesa registrada e enviada para aprovação.'
				: 'Movimentação registrada no livro-caixa.';

	return { ok: true, movimentacoes: criadas, mensagem };
}
