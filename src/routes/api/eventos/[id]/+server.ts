import { json } from '@sveltejs/kit';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import {
	event,
	eventRegistration,
	eventSeries,
	eventType,
	group,
	person,
	personProfile,
	presence
} from '$server/db/schema';
import { autenticarAtor, flagAtiva, isUuid } from '$lib/server/auth/middleware';
import { categoriasDoEvento } from '$server/eventos/categorias';
import { minhasFuncoesNoEncontro } from '$server/responsabilidades/resposta';
import { avisarMudanca } from '$server/eventos/aviso-mudanca';
import { quemFaltaResponder } from '$server/eventos/convidados';
import { MAX_LOCAL_URL, validarUrlLocal } from '$shared/local-evento';
import { can } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import {
	STATUS_EVENTO,
	eventoEncerrado,
	lerOpcoes,
	opcoesRsvpSchema,
	validarPeriodo,
	validarReferencias,
	validarTrocaDeOpcoes
} from '$server/eventos/regras';
import {
	PUBLICO_PADRAO,
	carregarPublico,
	grupoAtualDaPessoa,
	normalizarPublico,
	podeVerEvento,
	podeResponderPresenca,
	publicoSchema,
	resumoPublico,
	salvarPublico,
	validarPublico,
	type PublicoSalvo
} from '$server/eventos/publico';
import {
	ROTULO_FREQUENCIA,
	contarProximas,
	ocorrenciasDesde,
	type Frequencia
} from '$server/eventos/recorrencia';

/**
 * Retorna o detalhe de um evento com rsvpOptions, inscrições e contexto da pessoa autenticada.
 */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const eventoId = params.id;
	if (!isUuid(eventoId)) {
		return json({ erro: 'Identificador de evento inválido.' }, { status: 400 });
	}

	const [evento] = await banco
		.select({
			id: event.id,
			teamId: event.teamId,
			title: event.title,
			description: event.description,
			startsAt: event.startsAt,
			endsAt: event.endsAt,
			location: event.location,
			locationUrl: event.locationUrl,
			status: event.status,
			cancelledAt: event.cancelledAt,
			cancelledByPersonId: event.cancelledByPersonId,
			cancelReason: event.cancelReason,
			rsvpEnabled: event.rsvpEnabled,
			rsvpOptions: event.rsvpOptions,
			eventTypeId: event.eventTypeId,
			groupId: event.groupId,
			audienceScope: event.audienceScope,
			responsiblePersonId: event.responsiblePersonId,
			seriesId: event.seriesId,
			seriesIndex: event.seriesIndex,
			conviteTexto: event.conviteTexto,
			conviteArquivoId: event.conviteArquivoId,
			createdAt: event.createdAt
		})
		.from(event)
		.where(and(eq(event.id, eventoId), eq(event.teamId, actor.teamId)))
		.limit(1);

	if (!evento) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}

	const publico = await carregarPublico(banco, evento);
	if (!(await podeVerEvento(banco, actor, evento, publico))) {
		return json({ erro: 'Sem permissão para ver este evento.' }, { status: 403 });
	}

	const [[tipo], grupoRow, checkinQrAtivo, iaAtiva, avisaMudancas, [minhaPresenca]] =
		await Promise.all([
			banco
				.select({
					id: eventType.id,
					name: eventType.name,
					slug: eventType.slug,
					color: eventType.color
				})
				.from(eventType)
				.where(eq(eventType.id, evento.eventTypeId))
				.limit(1),
			evento.groupId
				? banco
						.select({ id: group.id, name: group.name })
						.from(group)
						.where(eq(group.id, evento.groupId))
						.limit(1)
						.then((rows) => rows[0] ?? null)
				: Promise.resolve(null),
			flagAtiva(banco, actor.teamId, 'checkin_qrcode'),
			flagAtiva(banco, actor.teamId, 'ia_assistente'),
			flagAtiva(banco, actor.teamId, 'notificacoes_ativas'),
			banco
				.select({
					id: presence.id,
					status: presence.status,
					registrationMethod: presence.registrationMethod,
					registeredAt: presence.registeredAt
				})
				.from(presence)
				.where(and(eq(presence.eventId, eventoId), eq(presence.personId, actor.personId)))
				.limit(1)
		]);

	// Tipos com categorias (ex.: PG): cada categoria com quem foi atribuído.
	const podeGerenciarEscala = can(actor, 'responsibility.manage', { groupId: evento.groupId });
	const categorias = await categoriasDoEvento(
		banco,
		actor.teamId,
		evento,
		(personId) => podeGerenciarEscala || personId === actor.personId
	);

	const minhasFuncoes = await minhasFuncoesNoEncontro(banco, actor.personId, evento);

	const meuCheckin =
		minhaPresenca && (minhaPresenca.status === 'present' || minhaPresenca.status === 'late')
			? {
					id: minhaPresenca.id,
					status: minhaPresenca.status,
					metodo: minhaPresenca.registrationMethod,
					registradoEm: minhaPresenca.registeredAt
				}
			: null;

	const podeVerSensivel = can(actor, 'person.view_sensitive', { groupId: evento.groupId });
	const podeGerenciar = can(actor, 'event.manage', { groupId: evento.groupId });
	// Quem abre o evento só pela escala vê, mas não confirma presença nem faz check-in.
	const responde = podeResponderPresenca(
		actor,
		evento,
		publico,
		await grupoAtualDaPessoa(banco, actor.personId)
	);
	const resumoDoPublico = resumoPublico(publico, podeGerenciar);

	const idsComNome = [evento.responsiblePersonId, evento.cancelledByPersonId].filter(
		(id): id is string => id !== null
	);
	const nomes = new Map(
		idsComNome.length === 0
			? []
			: (
					await banco
						.select({ id: person.id, nome: person.fullName })
						.from(person)
						.where(inArray(person.id, idsComNome))
				).map((p) => [p.id, p.nome])
	);
	const nomeDe = (id: string | null) => (id ? (nomes.get(id) ?? null) : null);

	const inscricoes = await banco
		.select({
			id: eventRegistration.id,
			option: eventRegistration.option,
			guests: eventRegistration.guests,
			notes: eventRegistration.notes,
			createdAt: eventRegistration.createdAt,
			updatedAt: eventRegistration.updatedAt,
			personId: person.id,
			nome: person.fullName,
			telefone: personProfile.phone,
			whatsapp: personProfile.whatsapp,
			status: personProfile.status
		})
		.from(eventRegistration)
		.innerJoin(person, eq(person.id, eventRegistration.personId))
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.where(eq(eventRegistration.eventId, eventoId))
		.orderBy(asc(person.fullName));

	const minha = inscricoes.find((i) => i.personId === actor.personId) ?? null;

	// Quem falta responder: só para quem organiza, e só enquanto ainda dá para responder.
	const encerrado = eventoEncerrado(evento);
	const semResposta =
		podeGerenciar && evento.rsvpEnabled && evento.status !== 'cancelled' && !encerrado
			? await quemFaltaResponder(banco, {
					teamId: actor.teamId,
					publico,
					responderam: inscricoes.map((i) => i.personId),
					verContatos: podeVerSensivel
				})
			: null;

	// Série recorrente (Onda 4): a tela oferece "só esta" ou "esta e as próximas".
	let serie = null;
	if (evento.seriesId) {
		const [s] = await banco
			.select()
			.from(eventSeries)
			.where(eq(eventSeries.id, evento.seriesId))
			.limit(1);
		if (s) {
			serie = {
				id: s.id,
				frequencia: s.frequency,
				frequenciaRotulo: ROTULO_FREQUENCIA[s.frequency as Frequencia] ?? s.frequency,
				ate: s.untilDate,
				encerrada: s.endedAt !== null,
				posicao: evento.seriesIndex,
				proximas: await contarProximas(banco, s.id, evento.startsAt)
			};
		}
	}

	return json({
		evento: {
			id: evento.id,
			title: evento.title,
			description: evento.description,
			startsAt: evento.startsAt,
			endsAt: evento.endsAt,
			location: evento.location,
			locationUrl: evento.locationUrl,
			status: evento.status,
			encerrado,
			cancelamento: evento.cancelledAt
				? {
						em: evento.cancelledAt,
						por: nomeDe(evento.cancelledByPersonId),
						motivo: evento.cancelReason
					}
				: null,
			rsvpEnabled: evento.rsvpEnabled,
			rsvpOptions: evento.rsvpOptions,
			eventTypeId: evento.eventTypeId,
			eventType: tipo ?? null,
			groupId: evento.groupId,
			grupoNome: grupoRow?.name ?? null,
			audienceScope: evento.audienceScope,
			publico: {
				escopo: publico.scope,
				titulo: resumoDoPublico.titulo,
				detalhe: resumoDoPublico.detalhe,
				grupos: publico.grupos,
				pessoas: podeGerenciar ? publico.pessoas : []
			},
			responsiblePersonId: evento.responsiblePersonId,
			responsavelNome: nomeDe(evento.responsiblePersonId),
			usaCategorias: categorias !== null,
			ehPg: tipo?.slug === 'pg',
			// Texto próprio (null = padrão gerado na tela) e a arte, que abre para quem vê o evento.
			convite: {
				texto: evento.conviteTexto,
				arteUrl: evento.conviteArquivoId ? `/api/arquivos/${evento.conviteArquivoId}` : null
			},
			serie,
			createdAt: evento.createdAt
		},
		categorias,
		// Só as da própria pessoa: quem está na escala responde por elas, mesmo visitante.
		minhasFuncoes,
		minhaInscricao: minha
			? {
					id: minha.id,
					option: minha.option,
					guests: minha.guests,
					notes: minha.notes,
					updatedAt: minha.updatedAt
				}
			: null,
		checkinQrAtivo,
		iaAtiva,
		// Mudar dia, hora ou local, ou cancelar, avisa as pessoas: a tela diz antes de salvar.
		avisaMudancas,
		meuCheckin,
		permissoesEvento: {
			podeGerenciarEvento: podeGerenciar,
			podeRegistrarPresenca: can(actor, 'attendance.record', { groupId: evento.groupId }),
			podeVerRelatorio: can(actor, 'attendance.report', { groupId: evento.groupId }),
			podeGerenciarEscala,
			podeResponderPresenca: responde
		},
		inscricoes: inscricoes.map((i) => ({
			id: i.id,
			option: i.option,
			guests: i.guests,
			notes: i.notes,
			createdAt: i.createdAt,
			person: {
				id: i.personId,
				nome: i.nome,
				telefone: podeVerSensivel || i.personId === actor.personId ? i.telefone : null,
				whatsapp: podeVerSensivel || i.personId === actor.personId ? i.whatsapp : null,
				status: i.status
			}
		})),
		semResposta
	});
};

const editarEventoSchema = z
	.object({
		eventTypeId: z.string().uuid(),
		title: z.string().trim().min(1).max(200),
		description: z.string().trim().max(2000).nullable(),
		startsAt: z.string().datetime(),
		endsAt: z.string().datetime().nullable(),
		location: z.string().trim().max(200).nullable(),
		locationUrl: z
			.string()
			.trim()
			.max(MAX_LOCAL_URL)
			.refine((v) => v === '' || validarUrlLocal(v) !== null, 'Informe um link válido (https://…).')
			.nullable(),
		responsiblePersonId: z.string().uuid().nullable(),
		groupId: z.string().uuid().nullable(),
		audience: publicoSchema.optional(),
		status: z.enum(STATUS_EVENTO),
		motivoCancelamento: z.string().trim().max(500).nullable(),
		rsvpEnabled: z.boolean(),
		rsvpOptions: opcoesRsvpSchema,
		/**
		 * Onda 4, só para ocorrência de série: `futuras` aplica a mudança nesta
		 * e em todas as que vêm depois. As passadas (e seus RSVPs) ficam.
		 */
		escopo: z.enum(['ocorrencia', 'futuras'])
	})
	.partial()
	.strict();

/** Campos comparados para a auditoria: só o que mudou entra em before/after. */
const CAMPOS_AUDITADOS = [
	'eventTypeId',
	'title',
	'description',
	'startsAt',
	'endsAt',
	'location',
	'locationUrl',
	'responsiblePersonId',
	'groupId',
	'audienceScope',
	'status',
	'cancelReason',
	'rsvpEnabled',
	'rsvpOptions'
] as const;

function comparavel(v: unknown): string {
	return JSON.stringify(v instanceof Date ? v.toISOString() : (v ?? null));
}

/**
 * Edita, cancela ou reativa um evento.
 *
 * Exige `event.manage` no grupo atual do evento e, se ele mudar de grupo,
 * também no grupo de destino: um conselheiro não tira um evento do PG de
 * outro, nem põe um evento seu no PG de outro.
 *
 * Cancelar (`status: 'cancelled'`) não apaga nada: as respostas de presença
 * continuam no histórico. Por isso não existe DELETE de evento.
 */
export const PATCH = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const eventoId = params.id;
	if (!isUuid(eventoId)) {
		return json({ erro: 'Identificador de evento inválido.' }, { status: 400 });
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return json({ erro: 'Corpo da requisição inválido.' }, { status: 400 });
	}

	const resultado = editarEventoSchema.safeParse(corpo);
	if (!resultado.success) {
		return json(
			{ erro: 'Dados inválidos.', detalhes: resultado.error.flatten().fieldErrors },
			{ status: 400 }
		);
	}
	const dados = resultado.data;

	const [atual] = await banco
		.select()
		.from(event)
		.where(and(eq(event.id, eventoId), eq(event.teamId, actor.teamId)))
		.limit(1);

	if (!atual) {
		return json({ erro: 'Evento não encontrado.' }, { status: 404 });
	}

	const mudaGrupo = dados.groupId !== undefined && dados.groupId !== atual.groupId;
	if (
		!can(actor, 'event.manage', { groupId: atual.groupId }) ||
		(mudaGrupo && !can(actor, 'event.manage', { groupId: dados.groupId ?? null }))
	) {
		return json({ erro: 'Sem permissão para editar este evento.' }, { status: 403 });
	}

	const inicio = dados.startsAt !== undefined ? new Date(dados.startsAt) : atual.startsAt;
	const fim =
		dados.endsAt !== undefined ? (dados.endsAt ? new Date(dados.endsAt) : null) : atual.endsAt;

	const mudaTipo = dados.eventTypeId !== undefined && dados.eventTypeId !== atual.eventTypeId;
	const mudaResponsavel =
		dados.responsiblePersonId !== undefined &&
		dados.responsiblePersonId !== atual.responsiblePersonId;

	const publicoAtual = dados.audience ? await carregarPublico(banco, atual) : null;
	const publicoNovo = dados.audience ? normalizarPublico(dados.audience) : null;
	const mudaPublico =
		publicoNovo !== null &&
		publicoAtual !== null &&
		(publicoNovo.scope !== publicoAtual.scope ||
			[...publicoNovo.groupIds].sort().join(',') !== [...publicoAtual.groupIds].sort().join(',') ||
			[...publicoNovo.personIds].sort().join(',') !== [...publicoAtual.personIds].sort().join(','));

	const erroRegra =
		validarPeriodo(inicio, fim) ??
		(await validarReferencias(banco, actor.teamId, {
			eventTypeId: mudaTipo ? dados.eventTypeId : undefined,
			exigirTipoAtivo: true,
			groupId: mudaGrupo ? dados.groupId : undefined,
			responsiblePersonId: mudaResponsavel ? dados.responsiblePersonId : undefined
		})) ??
		(publicoNovo ? await validarPublico(banco, actor.teamId, publicoNovo) : null) ??
		(dados.rsvpOptions
			? await validarTrocaDeOpcoes(banco, atual.id, lerOpcoes(atual.rsvpOptions), dados.rsvpOptions)
			: null);
	if (erroRegra) {
		return json({ erro: erroRegra.erro }, { status: erroRegra.status });
	}

	const novoStatus = dados.status ?? atual.status;
	const cancelando = novoStatus === 'cancelled' && atual.status !== 'cancelled';
	const reativando = novoStatus !== 'cancelled' && atual.status === 'cancelled';
	const ajustandoMotivo =
		!cancelando && novoStatus === 'cancelled' && dados.motivoCancelamento !== undefined;

	const mudancas: Partial<typeof event.$inferInsert> = { status: novoStatus };
	if (dados.eventTypeId !== undefined) mudancas.eventTypeId = dados.eventTypeId;
	if (dados.title !== undefined) mudancas.title = dados.title;
	if (dados.description !== undefined) mudancas.description = dados.description || null;
	if (dados.startsAt !== undefined) mudancas.startsAt = inicio;
	if (dados.endsAt !== undefined) mudancas.endsAt = fim;
	if (dados.location !== undefined) mudancas.location = dados.location || null;
	if (dados.locationUrl !== undefined)
		mudancas.locationUrl = validarUrlLocal(dados.locationUrl) ?? null;
	if (dados.responsiblePersonId !== undefined)
		mudancas.responsiblePersonId = dados.responsiblePersonId;
	if (dados.groupId !== undefined) mudancas.groupId = dados.groupId;
	if (publicoNovo) mudancas.audienceScope = publicoNovo.scope;
	if (dados.rsvpEnabled !== undefined) mudancas.rsvpEnabled = dados.rsvpEnabled;
	if (dados.rsvpOptions !== undefined) mudancas.rsvpOptions = dados.rsvpOptions;
	if (cancelando) {
		mudancas.cancelledAt = new Date();
		mudancas.cancelledByPersonId = actor.personId;
		mudancas.cancelReason = dados.motivoCancelamento || null;
	}
	if (reativando) {
		mudancas.cancelledAt = null;
		mudancas.cancelledByPersonId = null;
		mudancas.cancelReason = null;
	}
	if (ajustandoMotivo) mudancas.cancelReason = dados.motivoCancelamento || null;

	const antes: Record<string, unknown> = {};
	const depois: Record<string, unknown> = {};
	for (const campo of CAMPOS_AUDITADOS) {
		if (!(campo in mudancas)) continue;
		const valorNovo = mudancas[campo];
		if (comparavel(atual[campo]) !== comparavel(valorNovo)) {
			antes[campo] = atual[campo];
			depois[campo] = valorNovo;
		}
	}

	if (mudaPublico && publicoAtual && publicoNovo) {
		antes.publico = {
			escopo: publicoAtual.scope,
			grupos: publicoAtual.groupIds,
			pessoas: publicoAtual.personIds
		};
		depois.publico = {
			escopo: publicoNovo.scope,
			grupos: publicoNovo.groupIds,
			pessoas: publicoNovo.personIds
		};
	}

	if (Object.keys(depois).length === 0) {
		return json({ ok: true, alterado: false, mensagem: 'Nada mudou.' });
	}

	// "Esta e as próximas": as ocorrências seguintes recebem a mesma mudança.
	const emSerie = dados.escopo === 'futuras' && atual.seriesId !== null;
	const seguintes = emSerie
		? (await ocorrenciasDesde(banco, atual.seriesId!, atual.startsAt)).filter(
				(o) => o.id !== atual.id
			)
		: [];

	if (seguintes.length > 0) {
		const grupos = [...new Set(seguintes.map((o) => o.groupId))];
		if (grupos.some((g) => !can(actor, 'event.manage', { groupId: g }))) {
			return json(
				{ erro: 'Sem permissão para editar todas as próximas ocorrências.' },
				{ status: 403 }
			);
		}
		if (dados.rsvpOptions) {
			for (const o of seguintes) {
				const erroOpcoes = await validarTrocaDeOpcoes(
					banco,
					o.id,
					lerOpcoes(o.rsvpOptions),
					dados.rsvpOptions
				);
				if (erroOpcoes) return json({ erro: erroOpcoes.erro }, { status: erroOpcoes.status });
			}
		}
	}

	/** A mesma mudança, adaptada a outra ocorrência (horário desloca igual). */
	const inicioAtual = atual.startsAt;
	function mudancasPara(o: typeof event.$inferSelect): Partial<typeof event.$inferInsert> {
		const m: Partial<typeof event.$inferInsert> = {};
		for (const campo of [
			'eventTypeId',
			'title',
			'description',
			'location',
			'locationUrl',
			'responsiblePersonId',
			'groupId',
			'audienceScope',
			'rsvpEnabled',
			'rsvpOptions'
		] as const) {
			if (campo in mudancas) (m as Record<string, unknown>)[campo] = mudancas[campo];
		}
		if (dados.startsAt !== undefined || dados.endsAt !== undefined) {
			const desvio = inicio.getTime() - inicioAtual.getTime();
			const novoInicio = new Date(o.startsAt.getTime() + desvio);
			m.startsAt = novoInicio;
			m.endsAt = fim ? new Date(novoInicio.getTime() + (fim.getTime() - inicio.getTime())) : null;
		}
		if (cancelando && o.status !== 'cancelled') {
			m.status = 'cancelled';
			m.cancelledAt = mudancas.cancelledAt;
			m.cancelledByPersonId = actor.personId;
			m.cancelReason = mudancas.cancelReason;
		}
		if (reativando && o.status === 'cancelled') {
			m.status = 'scheduled';
			m.cancelledAt = null;
			m.cancelledByPersonId = null;
			m.cancelReason = null;
		}
		return m;
	}

	const agoraEdicao = new Date();
	const atualizado = await banco.transaction(async (tx) => {
		const [salvo] = await tx
			.update(event)
			.set({ ...mudancas, updatedAt: agoraEdicao })
			.where(eq(event.id, atual.id))
			.returning();

		if (publicoNovo && mudaPublico) await salvarPublico(tx, atual.id, publicoNovo);

		for (const o of seguintes) {
			const m = mudancasPara(o);
			if (Object.keys(m).length === 0) continue;
			await tx
				.update(event)
				.set({ ...m, updatedAt: agoraEdicao })
				.where(eq(event.id, o.id));
			if (publicoNovo && mudaPublico) await salvarPublico(tx, o.id, publicoNovo);
		}
		// Cancelar "desta em diante" encerra a série: nada novo nasce depois.
		if (emSerie && (cancelando || reativando)) {
			await tx
				.update(eventSeries)
				.set({ endedAt: cancelando ? agoraEdicao : null, updatedAt: agoraEdicao })
				.where(eq(eventSeries.id, atual.seriesId!));
		}
		return salvo;
	});

	if (!atualizado) {
		return json({ erro: 'Não foi possível salvar o evento.' }, { status: 500 });
	}

	await audit(banco, {
		teamId: actor.teamId,
		actorPersonId: actor.personId,
		action: cancelando ? 'event.cancelado' : reativando ? 'event.reativado' : 'event.atualizado',
		entity: 'event',
		entityId: atual.id,
		before: antes,
		after: {
			...depois,
			...(emSerie && { escopo: 'futuras', ocorrenciasSeguintes: seguintes.length })
		}
	});

	const mudanca = await avisarMudanca(banco, {
		teamId: actor.teamId,
		autorId: actor.personId,
		alteracoes: [
			{ antes: atual, depois: atualizado },
			...seguintes.map((o) => ({ antes: o, depois: { ...o, ...mudancasPara(o) } }))
		],
		agora: agoraEdicao
	});

	const extra = seguintes.length > 0 ? ` (e mais ${seguintes.length} ocorrência(s) seguintes)` : '';
	return json({
		ok: true,
		alterado: true,
		ocorrenciasAlteradas: 1 + seguintes.length,
		mensagem: cancelando
			? `Evento cancelado${extra}. As respostas de presença continuam guardadas.`
			: reativando
				? `Evento reativado${extra}.`
				: `Evento atualizado${extra}.`,
		evento: {
			id: atualizado.id,
			title: atualizado.title,
			startsAt: atualizado.startsAt,
			endsAt: atualizado.endsAt,
			status: atualizado.status,
			cancelReason: atualizado.cancelReason
		},
		mudanca
	});
};
