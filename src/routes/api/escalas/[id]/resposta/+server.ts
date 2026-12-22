import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import {
	escala,
	event as eventTable,
	eventRegistration,
	responsabilidade as responsabilidadeTable
} from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import {
	atualizarAvisosDaEscala,
	gravarResposta,
	porQueNaoResponde,
	presencaDeQuemEstaNaEscala
} from '$server/responsabilidades/resposta';
import {
	MAX_MOTIVO,
	RESPOSTAS_DA_ESCALA,
	situacaoNaEscala,
	type MinhaFuncao
} from '$shared/escala';

const respostaSchema = z.object({
	resposta: z.enum(RESPOSTAS_DA_ESCALA),
	/** Ausente: fica o motivo que havia. Vazio ou nulo: apaga. */
	motivo: z.string().trim().max(MAX_MOTIVO).nullish()
});

/**
 * A própria pessoa diz se pode fazer a função que recebeu. Não tira ninguém da escala: trocar e
 * remover continuam com a liderança.
 */
export const POST = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const escalaId = params.id;
	if (!isUuid(escalaId)) {
		return json({ erro: 'Identificador de escala inválido.' }, { status: 400 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = respostaSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const [registro] = await banco
		.select({
			escala,
			evento: {
				status: eventTable.status,
				startsAt: eventTable.startsAt,
				endsAt: eventTable.endsAt
			},
			funcao: responsabilidadeTable.nome,
			presenca: eventRegistration.option
		})
		.from(escala)
		.innerJoin(eventTable, eq(eventTable.id, escala.eventId))
		.innerJoin(responsabilidadeTable, eq(responsabilidadeTable.id, escala.responsabilidadeId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.where(and(eq(escala.id, escalaId), eq(eventTable.teamId, actor.teamId)))
		.limit(1);

	if (!registro) {
		return json({ erro: 'Escala não encontrada.' }, { status: 404 });
	}

	// Quem está na escala abre o encontro, mesmo visitante ou de outro grupo, e responde por ela.
	const veEncontros =
		can(actor, 'event.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'event.view').length > 0;
	if (!veEncontros || registro.escala.personId !== actor.personId) {
		return json({ erro: 'Só a pessoa escalada responde por esta função.' }, { status: 403 });
	}

	const agora = new Date();
	const impedimento = porQueNaoResponde(registro.escala.status, registro.evento, agora);
	if (impedimento) {
		return json({ erro: impedimento }, { status: 400 });
	}

	const { resposta } = resultado.data;
	const motivo = await gravarResposta(banco, registro.escala, resultado.data, agora);
	await atualizarAvisosDaEscala(banco, {
		teamId: actor.teamId,
		eventId: registro.escala.eventId,
		personId: actor.personId
	});

	const funcao: MinhaFuncao = {
		escalaId,
		funcao: registro.funcao,
		status: registro.escala.status,
		resposta,
		motivo,
		situacao: situacaoNaEscala({ ...registro.escala, resposta }, registro.presenca),
		podeResponder: true
	};
	return json({ ok: true, funcao });
};
