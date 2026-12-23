import { json } from '@sveltejs/kit';
import { and, asc, eq, ne } from 'drizzle-orm';
import { db } from '$server/db';
import {
	escala,
	event as eventTable,
	eventRegistration,
	responsabilidade as responsabilidadeTable
} from '$server/db/schema';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { eventoEncerrado, ordemDeAgenda } from '$server/eventos/regras';
import { comoMinhaFuncao, presencaDeQuemEstaNaEscala } from '$server/responsabilidades/resposta';

/**
 * Visão "Minhas responsabilidades" para o membro autenticado (RF-07.3), com a
 * próxima primeiro. `minha` traz a resposta da pessoa e se ainda dá para responder.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'responsibility.view', { personId: actor.personId })) {
		return json({ erro: 'Sem permissão para ver suas responsabilidades.' }, { status: 403 });
	}

	const itens = await banco
		.select({
			id: escala.id,
			eventId: escala.eventId,
			eventoTitulo: eventTable.title,
			eventoInicio: eventTable.startsAt,
			eventoFim: eventTable.endsAt,
			eventoLocal: eventTable.location,
			responsabilidadeId: escala.responsabilidadeId,
			responsabilidadeNome: responsabilidadeTable.nome,
			status: escala.status,
			origem: escala.origem,
			observacoes: escala.observacoes,
			eventoStatus: eventTable.status,
			personId: escala.personId,
			resposta: escala.resposta,
			motivoResposta: escala.motivoResposta,
			presenca: eventRegistration.option
		})
		.from(escala)
		.innerJoin(eventTable, eq(eventTable.id, escala.eventId))
		.innerJoin(responsabilidadeTable, eq(responsabilidadeTable.id, escala.responsabilidadeId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.where(
			and(
				eq(escala.personId, actor.personId),
				eq(eventTable.teamId, actor.teamId),
				ne(escala.status, 'trocada')
			)
		)
		.orderBy(asc(eventTable.startsAt));

	const escalas = ordemDeAgenda(
		itens.map(
			({ eventoFim, eventoStatus, personId, resposta, motivoResposta, presenca, ...item }) => {
				const encontro = { status: eventoStatus, startsAt: item.eventoInicio, endsAt: eventoFim };
				return {
					...item,
					encerrado: eventoEncerrado(encontro),
					cancelado: eventoStatus === 'cancelled',
					minha: comoMinhaFuncao(
						{ id: item.id, personId, status: item.status, resposta, motivoResposta },
						{ funcao: item.responsabilidadeNome, presenca, encontro }
					)
				};
			}
		)
	);
	return json({ escalas });
};
