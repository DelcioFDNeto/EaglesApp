import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '$server/db';
import { event as eventTable } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { resultadosPorEvento } from '$server/financeiro/painel';
import { podeLancarNoFinanceiro } from '$server/financeiro/visibilidade';

/**
 * O resultado de um evento (com zeros se ainda não tem lançamentos). A lista dos
 * lançamentos do evento vem de GET /api/financeiro/movimentacoes?eventoId=.
 */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'finance.view_all') && !can(actor, 'finance.view_group')) {
		return json({ erro: 'Sem permissão para ver o resultado dos eventos.' }, { status: 403 });
	}
	if (!isUuid(params.id)) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}

	const [evento] = await banco
		.select({ id: eventTable.id, titulo: eventTable.title, inicio: eventTable.startsAt })
		.from(eventTable)
		.where(and(eq(eventTable.id, params.id), eq(eventTable.teamId, actor.teamId)))
		.limit(1);
	if (!evento) return json({ erro: 'Evento não encontrado.' }, { status: 404 });

	const [resultado] = await resultadosPorEvento(banco, actor.teamId, evento.id);
	return json({
		evento: resultado ?? {
			eventoId: evento.id,
			titulo: evento.titulo,
			inicio: evento.inicio.toISOString(),
			entradasCents: 0,
			saidasCents: 0,
			resultadoCents: 0
		},
		podeLancar: podeLancarNoFinanceiro(actor)
	});
};
