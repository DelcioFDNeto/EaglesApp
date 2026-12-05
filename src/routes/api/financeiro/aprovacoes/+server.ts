import { json } from '@sveltejs/kit';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '$server/db';
import {
	financeAccount,
	financeApproval,
	financeCategory,
	financeTransaction,
	group as groupTable,
	person as personTable
} from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import {
	ROTULO_NIVEL,
	configSchema,
	ehParteDaDespesa,
	etapaAtual,
	lerConfigAprovacao,
	lerPlano,
	podeDecidirEtapa,
	salvarConfigAprovacao
} from '$server/financeiro/aprovacao';
import { contasDoMetodo } from '$shared/financeiro/contas';

/**
 * Aprovação de despesas em etapas (Onda 4).
 *
 * GET — a fila de quem decide: despesas pendentes cuja etapa atual a pessoa
 *       pode decidir (no PG dela), sem as que ela mesma lançou ou pediu.
 *       Traz também a configuração das etapas.
 * PUT — `settings.manage`: configura as etapas (limites por valor).
 */

function revisaOuAprovaAlgo(actor: Parameters<typeof can>[0]): boolean {
	return (
		can(actor, 'finance.approve') ||
		can(actor, 'finance.review') ||
		groupsWhere(actor, 'finance.approve').length > 0 ||
		groupsWhere(actor, 'finance.review').length > 0
	);
}

export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	const podeConfigurar = can(actor, 'settings.manage');
	if (!revisaOuAprovaAlgo(actor) && !podeConfigurar) {
		return json({ erro: 'Sem permissão para a fila de aprovação.' }, { status: 403 });
	}

	const [ativa, config, contas] = await Promise.all([
		flagAtiva(banco, actor.teamId, 'aprovacao_despesas'),
		lerConfigAprovacao(banco, actor.teamId),
		banco
			.select({
				id: financeAccount.id,
				name: financeAccount.name,
				kind: financeAccount.kind,
				active: financeAccount.active
			})
			.from(financeAccount)
			.where(eq(financeAccount.teamId, actor.teamId))
	]);

	// Pedido sem conta sai da conta da forma de pagamento. Com mais de uma que serve,
	// quem conclui a aprovação escolhe (com uma, o servidor põe nela).
	const escolherConta = (t: { accountId: string | null; paymentMethod: string }) => {
		if (t.accountId !== null) return [];
		const candidatas = contasDoMetodo(contas, t.paymentMethod);
		return candidatas.length > 1 ? candidatas.map((c) => ({ id: c.id, nome: c.name })) : [];
	};

	const pendentes = await banco
		.select({
			t: financeTransaction,
			categoria: financeCategory.name,
			responsavel: personTable.fullName,
			grupo: groupTable.name
		})
		.from(financeTransaction)
		.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
		.innerJoin(personTable, eq(personTable.id, financeTransaction.responsiblePersonId))
		.leftJoin(groupTable, eq(groupTable.id, financeTransaction.groupId))
		.where(
			and(
				eq(financeTransaction.teamId, actor.teamId),
				eq(financeTransaction.status, 'pendente_aprovacao')
			)
		)
		.orderBy(asc(financeTransaction.createdAt))
		.limit(200);

	const ids = pendentes.map((p) => p.t.id);
	const decisoes =
		ids.length === 0
			? []
			: await banco
					.select()
					.from(financeApproval)
					.where(inArray(financeApproval.transactionId, ids));

	const fila = pendentes
		.map((p) => {
			const plano = lerPlano(p.t.approvalLevels);
			const daDespesa = decisoes.filter((d) => d.transactionId === p.t.id);
			const etapa = etapaAtual(plano, daDespesa);
			return { p, plano, daDespesa, etapa };
		})
		.filter(
			({ p, etapa }) =>
				etapa !== null &&
				podeDecidirEtapa(actor, etapa, p.t.groupId) &&
				!ehParteDaDespesa(actor, p.t)
		)
		.map(({ p, plano, daDespesa, etapa }) => ({
			id: p.t.id,
			descricao: p.t.description,
			valorCentavos: p.t.amountCents,
			categoria: p.categoria,
			lancadaPor: p.responsavel,
			pedidoDeReembolso: p.t.personId !== null && p.t.personId === p.t.responsiblePersonId,
			grupo: p.grupo,
			comprovanteUrl: p.t.receiptUrl,
			criadaEm: p.t.createdAt,
			etapaAtual: etapa,
			etapaRotulo: ROTULO_NIVEL[etapa!],
			etapas: plano.map((n) => ({
				nivel: n,
				rotulo: ROTULO_NIVEL[n],
				decidida: daDespesa.some((d) => d.level === n)
			})),
			// Quem aprova com `finance.approve` conclui as etapas restantes de uma vez.
			aprovacaoConclui: can(actor, 'finance.approve', { groupId: p.t.groupId }),
			escolherConta: escolherConta(p.t)
		}));

	return json({ ativa, config, podeConfigurar, fila });
};

export const PUT = async ({ request, locals, getClientAddress }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	const { actor } = auth;

	if (!can(actor, 'settings.manage')) {
		return json({ erro: 'Só a liderança configura as etapas de aprovação.' }, { status: 403 });
	}

	const parsed = configSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return json({ erro: 'Configuração inválida.' }, { status: 400 });

	const antes = await lerConfigAprovacao(banco, actor.teamId);
	await salvarConfigAprovacao(banco, actor.teamId, parsed.data, actor.personId);

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'finance.aprovacao_configurada',
		entity: 'setting',
		before: antes,
		after: parsed.data,
		ip: getClientAddress(),
		userAgent: request.headers.get('user-agent')
	});

	return json({
		ok: true,
		config: parsed.data,
		mensagem: 'Etapas de aprovação atualizadas. Valem para as próximas despesas.'
	});
};
