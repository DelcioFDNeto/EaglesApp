import { json } from '@sveltejs/kit';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import {
	escala,
	escalaHistorico,
	event as eventTable,
	eventRegistration,
	person as personTable,
	responsabilidade as responsabilidadeTable
} from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { formatarDataHoraCurta, notificarPessoa } from '$server/notificacoes/motor';
import {
	encontroAberto,
	pedidoDeResposta,
	presencaDeQuemEstaNaEscala,
	respostaDeQuemSeEscala
} from '$server/responsabilidades/resposta';
import { normalizarNomeLivre } from '$shared/categorias';
import { situacaoNaEscala } from '$shared/escala';

const PESSOA_OU_NOME = 'Informe uma pessoa do app ou um nome.';

const criarEscalaSchema = z.object({
	eventoId: z.string().uuid(),
	responsabilidadeId: z.string().uuid(),
	/** Pessoa do app OU nome digitado (para quem não tem cadastro), nunca os dois. */
	personId: z.string().uuid().optional(),
	nomeLivre: z.string().max(1000).optional(),
	ordem: z.number().int().min(0).default(0),
	observacoes: z.string().trim().max(500).optional()
});

/**
 * Lista escalas de um evento (?eventoId=...) ou da equipe. O texto para o
 * WhatsApp usa `pessoaNome`, o nome completo de todos (decisão de 10/12/2026).
 * `situacao` e `motivoResposta` só vão para quem cuida da escala e para a própria pessoa.
 */
export const GET = async ({ request, url, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const podeVer =
		can(actor, 'responsibility.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'responsibility.view').length > 0;
	if (!podeVer) {
		return json({ erro: 'Sem permissão para ver escalas.' }, { status: 403 });
	}

	const eventoId = url.searchParams.get('eventoId');
	const filtros = [eq(eventTable.teamId, actor.teamId)];
	if (eventoId) {
		if (!isUuid(eventoId)) {
			return json({ erro: 'Identificador de evento inválido.' }, { status: 400 });
		}
		filtros.push(eq(escala.eventId, eventoId));
	}

	const linhas = await banco
		.select({
			id: escala.id,
			eventId: escala.eventId,
			eventoTitulo: eventTable.title,
			eventoInicio: eventTable.startsAt,
			responsabilidadeId: escala.responsabilidadeId,
			personId: escala.personId,
			nomeLivre: escala.nomeLivre,
			status: escala.status,
			origem: escala.origem,
			propostaId: escala.propostaId,
			substituidoPorPersonId: escala.substituidoPorPersonId,
			ordem: escala.ordem,
			observacoes: escala.observacoes,
			createdAt: escala.createdAt,
			// Nome completo da pessoa do app ou o nome digitado.
			pessoaNome: sql<string>`coalesce(${personTable.fullName}, ${escala.nomeLivre})`,
			responsabilidadeNome: responsabilidadeTable.nome,
			encontro: {
				status: eventTable.status,
				startsAt: eventTable.startsAt,
				endsAt: eventTable.endsAt
			},
			groupId: eventTable.groupId,
			resposta: escala.resposta,
			motivoResposta: escala.motivoResposta,
			presenca: eventRegistration.option
		})
		.from(escala)
		.innerJoin(eventTable, eq(eventTable.id, escala.eventId))
		.leftJoin(personTable, eq(personTable.id, escala.personId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.innerJoin(responsabilidadeTable, eq(responsabilidadeTable.id, escala.responsabilidadeId))
		.where(and(...filtros))
		.orderBy(asc(eventTable.startsAt), asc(escala.ordem), asc(responsabilidadeTable.nome));

	const escalas = linhas.map((linha) => {
		const { encontro, groupId, resposta, motivoResposta, presenca, ...item } = linha;
		const veResposta =
			item.personId === actor.personId || can(actor, 'responsibility.manage', { groupId });
		if (!veResposta) return item;
		const situacao = situacaoNaEscala(linha, presenca, encontroAberto(encontro));
		return { ...item, situacao, motivoResposta };
	});
	return json({ escalas });
};

/**
 * Atribui manualmente uma responsabilidade a uma pessoa em um evento (RN-17 / RF-07.2).
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = criarEscalaSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}

	const {
		eventoId,
		responsabilidadeId,
		personId: pessoaAlvoId,
		nomeLivre: nomeDigitado,
		ordem,
		observacoes
	} = resultado.data;

	const nomeLivre = nomeDigitado === undefined ? null : normalizarNomeLivre(nomeDigitado);
	if (
		Boolean(pessoaAlvoId) === (nomeDigitado !== undefined) ||
		(nomeDigitado !== undefined && !nomeLivre)
	) {
		return json({ erro: PESSOA_OU_NOME }, { status: 400 });
	}

	const [evento] = await banco
		.select({
			id: eventTable.id,
			groupId: eventTable.groupId,
			title: eventTable.title,
			startsAt: eventTable.startsAt,
			endsAt: eventTable.endsAt,
			status: eventTable.status
		})
		.from(eventTable)
		.where(and(eq(eventTable.id, eventoId), eq(eventTable.teamId, actor.teamId)))
		.limit(1);

	if (!evento) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}

	if (!can(actor, 'responsibility.manage', { groupId: evento.groupId })) {
		return json(
			{ erro: 'Apenas líderes e conselheiros autorizados podem gerenciar escalas.' },
			{ status: 403 }
		);
	}

	const [respEncontrada] = await banco
		.select({ id: responsabilidadeTable.id, nome: responsabilidadeTable.nome })
		.from(responsabilidadeTable)
		.where(
			and(
				eq(responsabilidadeTable.id, responsabilidadeId),
				eq(responsabilidadeTable.teamId, actor.teamId)
			)
		)
		.limit(1);

	if (!respEncontrada) {
		return json({ erro: 'Responsabilidade não encontrada.' }, { status: 404 });
	}

	if (nomeLivre) {
		return atribuirNomeDigitado({
			eventoId,
			responsabilidadeId,
			nomeLivre,
			ordem,
			observacoes,
			atorId: actor.personId
		});
	}
	if (!pessoaAlvoId) {
		return json({ erro: PESSOA_OU_NOME }, { status: 400 });
	}

	const [pessoaAlvo] = await banco
		.select({ id: personTable.id })
		.from(personTable)
		.where(and(eq(personTable.id, pessoaAlvoId), eq(personTable.teamId, actor.teamId)))
		.limit(1);

	if (!pessoaAlvo) {
		return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
	}

	const [escalaExistente] = await banco
		.select({ id: escala.id })
		.from(escala)
		.where(
			and(
				eq(escala.eventId, eventoId),
				eq(escala.responsabilidadeId, responsabilidadeId),
				eq(escala.personId, pessoaAlvoId),
				ne(escala.status, 'trocada')
			)
		)
		.limit(1);

	if (escalaExistente) {
		return json(
			{ erro: 'Esta pessoa já está escalada para esta responsabilidade neste evento.' },
			{ status: 400 }
		);
	}

	const agora = new Date();
	const [novaEscala] = await banco
		.insert(escala)
		.values({
			eventId: eventoId,
			responsabilidadeId,
			personId: pessoaAlvoId,
			status: 'confirmada',
			origem: 'manual',
			confirmadoPorPersonId: actor.personId,
			confirmadoEm: agora,
			...respostaDeQuemSeEscala(pessoaAlvoId, actor.personId, agora),
			ordem,
			observacoes: observacoes || null
		})
		.returning();

	if (!novaEscala) {
		return json({ erro: 'Não foi possível criar a escala.' }, { status: 500 });
	}

	await banco.insert(escalaHistorico).values({
		escalaId: novaEscala.id,
		acao: 'adicionada',
		pessoaAlvoId,
		alteradoPorPersonId: actor.personId,
		observacoes: observacoes || 'Atribuição manual'
	});

	if (pessoaAlvoId !== actor.personId) {
		// Melhor esforço (nunca lança): não desfaz a atribuição.
		await notificarPessoa(banco, {
			teamId: actor.teamId,
			personId: pessoaAlvoId,
			kind: 'escala',
			title: `Nova responsabilidade: ${respEncontrada.nome}`,
			body: `Você foi escalado para "${respEncontrada.nome}" em ${evento.title} (${formatarDataHoraCurta(evento.startsAt)}).${pedidoDeResposta(evento)}`,
			href: `/eventos/${evento.id}`,
			dedupeKey: `escala:atribuida:${novaEscala.id}`
		});
	}

	return json(
		{
			ok: true,
			escala: {
				id: novaEscala.id,
				eventoId: novaEscala.eventId,
				responsabilidadeId: novaEscala.responsabilidadeId,
				personId: novaEscala.personId,
				nomeLivre: null,
				status: novaEscala.status,
				origem: novaEscala.origem,
				ordem: novaEscala.ordem,
				observacoes: novaEscala.observacoes,
				criadaEm: novaEscala.createdAt
			}
		},
		{ status: 201 }
	);
};

/**
 * Nome digitado à mão (quem não tem cadastro, ou "todos"): entra confirmado e
 * manual, sem notificação, confirmação, troca, "Minhas escalas" nem gerador.
 */
async function atribuirNomeDigitado(d: {
	eventoId: string;
	responsabilidadeId: string;
	nomeLivre: string;
	ordem: number;
	observacoes: string | undefined;
	atorId: string;
}) {
	const banco = db();
	const [repetido] = await banco
		.select({ id: escala.id })
		.from(escala)
		.where(
			and(
				eq(escala.eventId, d.eventoId),
				eq(escala.responsabilidadeId, d.responsabilidadeId),
				eq(escala.nomeLivreChave, sql`lower(${d.nomeLivre})`),
				ne(escala.status, 'trocada')
			)
		)
		.limit(1);
	if (repetido) {
		return json(
			{ erro: 'Este nome já está nesta responsabilidade neste evento.' },
			{ status: 400 }
		);
	}

	const agora = new Date();
	const [nova] = await banco
		.insert(escala)
		.values({
			eventId: d.eventoId,
			responsabilidadeId: d.responsabilidadeId,
			personId: null,
			nomeLivre: d.nomeLivre,
			status: 'confirmada',
			origem: 'manual',
			confirmadoPorPersonId: d.atorId,
			confirmadoEm: agora,
			ordem: d.ordem,
			observacoes: d.observacoes || null
		})
		.returning();
	if (!nova) {
		return json({ erro: 'Não foi possível criar a escala.' }, { status: 500 });
	}

	await banco.insert(escalaHistorico).values({
		escalaId: nova.id,
		acao: 'adicionada',
		pessoaAlvoId: null,
		alteradoPorPersonId: d.atorId,
		observacoes: `Nome digitado: ${d.nomeLivre}`
	});

	return json(
		{
			ok: true,
			escala: {
				id: nova.id,
				eventoId: nova.eventId,
				responsabilidadeId: nova.responsabilidadeId,
				personId: null,
				nomeLivre: nova.nomeLivre,
				status: nova.status,
				origem: nova.origem,
				ordem: nova.ordem,
				observacoes: nova.observacoes,
				criadaEm: nova.createdAt
			}
		},
		{ status: 201 }
	);
}
