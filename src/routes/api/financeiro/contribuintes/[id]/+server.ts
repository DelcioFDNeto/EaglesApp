import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { auditLog, financeContributor } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMes, somarMeses } from '$shared/financeiro/meses';

const mesSchema = z.string().refine(ehMes, 'Informe o mês no formato AAAA-MM.');
const editarSchema = z
	.object({ inicio: mesSchema.optional(), fim: mesSchema.nullable().optional() })
	.strict();

/** Muda o início ou o fim de quem contribui (o fim tira a pessoa da lista daí em diante). */
export const PATCH = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'finance.approve') && !can(actor, 'settings.manage')) {
		return json(
			{ erro: 'Só quem gerencia o financeiro mexe na lista de contribuintes.' },
			{ status: 403 }
		);
	}
	if (!isUuid(params.id)) {
		return json({ erro: 'Identificador inválido.' }, { status: 400 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}
	const resultado = editarSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}
	const dados = resultado.data;

	const [atual] = await banco
		.select()
		.from(financeContributor)
		.where(and(eq(financeContributor.id, params.id), eq(financeContributor.teamId, actor.teamId)))
		.limit(1);
	if (!atual) return json({ erro: 'Contribuinte não encontrado.' }, { status: 404 });

	const inicio = dados.inicio ?? atual.startMonth;
	const fim = dados.fim !== undefined ? dados.fim : atual.endMonth;
	// Um mês antes do início é "saiu antes de começar" (tirar alguém no mês em que entrou).
	if (fim !== null && fim < somarMeses(inicio, -1)) {
		return json({ erro: 'O fim não pode ser antes do início.' }, { status: 400 });
	}

	const [contribuinte] = await banco
		.update(financeContributor)
		.set({ startMonth: inicio, endMonth: fim, updatedAt: new Date() })
		.where(eq(financeContributor.id, atual.id))
		.returning();

	await banco.insert(auditLog).values({
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: 'finance.contributor_updated',
		entity: 'finance_contributor',
		entityId: atual.id,
		before: { startMonth: atual.startMonth, endMonth: atual.endMonth },
		after: { startMonth: inicio, endMonth: fim }
	});

	return json({ ok: true, contribuinte });
};
