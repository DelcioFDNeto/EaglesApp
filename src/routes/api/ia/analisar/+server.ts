import { json } from '@sveltejs/kit';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import {
	aiInteractionLog,
	aiSuggestion,
	financeCategory,
	financeTransaction,
	group as groupTable,
	groupMember,
	person as personTable,
	personProfile
} from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { calcularResumoFinanceiro } from '$server/financeiro/calculos';
import { naoEhMaster } from '$server/lideranca/regras';
import { acompanhar, noAlcance } from '$server/presenca/acompanhamento';
import {
	detectarSinaisDeAtencao,
	resumirFinanceiroEmTexto,
	sugerirDivisaoGrupos
} from '$server/ia/motor';

const analisarSchema = z.object({
	tipo: z.enum(['sinais_atencao', 'divisao_grupos', 'resumo_financeiro']),
	criterios: z
		.object({
			agruparVinculosFamiliares: z.boolean().optional(),
			equilibrarFaixaEtaria: z.boolean().optional(),
			equilibrarFrequencia: z.boolean().optional()
		})
		.optional()
});

/**
 * Análises assistidas rigorosamente escopadas por permissão (RN-26, RN-27, RN-29):
 *   - `sinais_atencao` → `ai.use_analytics` (global ou escopo de grupo)
 *   - `divisao_grupos` → `ai.use_analytics` + `group.manage` (gera PROPOSTA pendente)
 *   - `resumo_financeiro` → `ai.use_finance` + `finance.view_all`
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!(await flagAtiva(banco, actor.teamId, 'ia_assistente'))) {
		return json(
			{ erro: 'O assistente de IA está desligado nas configurações da equipe.' },
			{ status: 403 }
		);
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = analisarSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Tipo de análise inválido.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const { tipo, criterios } = resultado.data;
	const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

	if (tipo === 'resumo_financeiro') {
		if (!can(actor, 'ai.use_finance') || !can(actor, 'finance.view_all')) {
			return json(
				{ erro: 'Você não tem permissão para usar IA sobre dados financeiros.' },
				{ status: 403 }
			);
		}

		const txs = await banco
			.select({
				kind: financeTransaction.kind,
				amountCents: financeTransaction.amountCents,
				status: financeTransaction.status,
				reversesTransactionId: financeTransaction.reversesTransactionId,
				categoryName: financeCategory.name,
				systemKind: financeCategory.systemKind
			})
			.from(financeTransaction)
			.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
			.where(eq(financeTransaction.teamId, actor.teamId));

		const resumo = calcularResumoFinanceiro(txs);
		const porCat = new Map<string, number>();
		for (const t of txs) {
			// Saldo inicial e "entre contas" não são despesa (spec do painel, seção 8).
			if (t.status !== 'confirmada' || t.kind !== 'saida' || t.reversesTransactionId) continue;
			if (t.systemKind) continue;
			porCat.set(t.categoryName, (porCat.get(t.categoryName) ?? 0) + t.amountCents);
		}
		const topCategoriasSaida = [...porCat.entries()]
			.map(([nome, totalCents]) => ({ nome, totalCents }))
			.sort((a, b) => b.totalCents - a.totalCents)
			.slice(0, 3);

		const saida = resumirFinanceiroEmTexto({ resumo, topCategoriasSaida });

		const [sugestao] = await banco
			.insert(aiSuggestion)
			.values({
				teamId: actor.teamId,
				kind: 'resumo_financeiro',
				requestedByPersonId: actor.personId,
				inputSnapshot: { totalTransacoes: txs.length },
				output: saida,
				status: 'pendente',
				expiresAt
			})
			.returning();

		await banco.insert(aiInteractionLog).values({
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			kind: 'resumo_financeiro',
			permissionUsed: 'ai.use_finance',
			provider: 'deterministico',
			promptSummary: 'Resumo financeiro da equipe',
			tokensEstimated: txs.length * 8
		});

		return json({ ok: true, sugestao, resultado: saida }, { status: 201 });
	}

	// Análises de pessoas / participação / grupos
	const analyticsGlobal = can(actor, 'ai.use_analytics');
	const gruposAnalytics = groupsWhere(actor, 'ai.use_analytics');
	if (!analyticsGlobal && gruposAnalytics.length === 0) {
		return json(
			{ erro: 'Você não tem permissão para análises assistidas de participação.' },
			{ status: 403 }
		);
	}

	// ADR 0003 (emenda de 10/12/2026): o menor entra nas duas análises sem pedir
	// consentimento, sempre pseudonimizado pelo motor.
	const equipe = await acompanhar(banco, actor.teamId);

	if (tipo === 'sinais_atencao') {
		// RN-26: conselheiro vê apenas pessoas dos próprios grupos.
		const pessoas = noAlcance(actor, 'ai.use_analytics', equipe);
		const saida = detectarSinaisDeAtencao(pessoas);

		const [sugestao] = await banco
			.insert(aiSuggestion)
			.values({
				teamId: actor.teamId,
				kind: 'sinais_atencao',
				requestedByPersonId: actor.personId,
				inputSnapshot: {
					pessoasAvaliadas: pessoas.length,
					janelaDias: 60
				},
				output: saida,
				status: 'pendente',
				expiresAt
			})
			.returning();

		await banco.insert(aiInteractionLog).values({
			teamId: actor.teamId,
			actorPersonId: actor.personId,
			kind: 'sinais_atencao',
			permissionUsed: 'ai.use_analytics',
			provider: 'deterministico',
			promptSummary: `Sinais de atenção (${pessoas.length} pessoas no escopo)`,
			tokensEstimated: pessoas.length * 6
		});

		return json({ ok: true, sugestao, resultado: saida }, { status: 201 });
	}

	// divisao_grupos (RF-10.4 / F4 / RN-09 / RN-27)
	if (!can(actor, 'group.manage')) {
		return json(
			{
				erro: 'Apenas líderes com permissão de gestão de subgrupos podem gerar proposta de divisão.'
			},
			{ status: 403 }
		);
	}

	const pessoasRaw = await banco
		.select({
			id: personTable.id,
			nome: personTable.fullName,
			birthDate: personTable.birthDate,
			profileBirthDate: personProfile.birthDate,
			relationshipStatus: personProfile.relationshipStatus,
			siblings: personProfile.siblings,
			familyTies: personProfile.familyTies,
			groupId: groupMember.groupId
		})
		.from(personTable)
		.leftJoin(personProfile, eq(personProfile.personId, personTable.id))
		.leftJoin(groupMember, eq(groupMember.personId, personTable.id))
		.where(
			and(
				eq(personTable.teamId, actor.teamId),
				isNull(personTable.deletedAt),
				naoEhMaster(personTable.id)
			)
		)
		.orderBy(asc(personTable.fullName));

	// RN-26: conselheiro vê apenas pessoas dos próprios grupos
	const pessoasVisiveis = analyticsGlobal
		? pessoasRaw
		: pessoasRaw.filter((p) => p.groupId !== null && gruposAnalytics.includes(p.groupId));

	const grupos = await banco
		.select({ id: groupTable.id, name: groupTable.name })
		.from(groupTable)
		// PG arquivado não recebe ninguém, então também não entra na proposta.
		.where(and(eq(groupTable.teamId, actor.teamId), isNull(groupTable.archivedAt)))
		.orderBy(asc(groupTable.name));

	const vezes = new Map(equipe.map((p) => [p.id, p.vezes]));
	const saida = sugerirDivisaoGrupos({
		grupos,
		pessoas: pessoasVisiveis.map((p) => ({
			id: p.id,
			nome: p.nome,
			birthDate: p.birthDate ?? p.profileBirthDate,
			frequencia: vezes.get(p.id) ?? 0,
			grupoAtualId: p.groupId,
			relationshipStatus: p.relationshipStatus,
			siblings: p.siblings,
			familyTies: p.familyTies
		})),
		criterios
	});

	const [sugestao] = await banco
		.insert(aiSuggestion)
		.values({
			teamId: actor.teamId,
			kind: 'divisao_grupos',
			requestedByPersonId: actor.personId,
			inputSnapshot: {
				totalGrupos: grupos.length,
				totalPessoas: pessoasVisiveis.length,
				criterios: criterios ?? null
			},
			output: saida,
			status: 'pendente',
			expiresAt
		})
		.returning();

	await banco.insert(aiInteractionLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		kind: 'divisao_grupos',
		permissionUsed: 'ai.use_analytics',
		provider: 'deterministico',
		promptSummary: `Proposta de divisão para ${grupos.length} grupos e ${pessoasVisiveis.length} pessoas`,
		tokensEstimated: pessoasVisiveis.length * 10
	});

	return json({ ok: true, sugestao, resultado: saida }, { status: 201 });
};
