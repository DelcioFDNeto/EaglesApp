import { json } from '@sveltejs/kit';
import { temPapel } from '$server/comunicacao/publico';
import { chegadaDaPessoa } from '$server/pessoas/chegada';
import { listarEstagios } from '$server/pessoas/jornada';
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, ne, or } from 'drizzle-orm';
import { db } from '$server/db';
import {
	aiSuggestion,
	announcement,
	escala,
	event,
	eventRegistration,
	eventType,
	financeCategory,
	financeTransaction,
	group,
	groupMember,
	invite,
	notification,
	person,
	personProfile,
	personRole,
	responsabilidade,
	role,
	userAccount
} from '$server/db/schema';
import { autenticarAtor, flagAtiva } from '$lib/server/auth/middleware';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import type { Database } from '$server/db';
import { naoEhMaster } from '$server/lideranca/regras';
import { avisoDeLideranca } from '$server/lideranca/mandatos';
import {
	carregarPublico,
	filtroVisibilidadeEventos,
	grupoAtualDaPessoa,
	podeResponderPresenca
} from '$server/eventos/publico';
import {
	estagiosQueSaoMembro,
	carregarDados,
	frequenciaDaEquipe,
	frequenciaDaPessoa
} from '$server/presenca/frequencia';
import { momentosNovos } from '$server/midias/novos';
import { calcularResumoFinanceiro } from '$server/financeiro/calculos';
import { contarAprovacoesPendentes } from '$server/financeiro/aprovacao';
import { contarFichasPendentes } from '$server/cadastro/fila';
import { contarPedidos } from '$server/cadastro/pedidos';
import { pedidosDeSenha } from '$server/contas/recuperacao';
import {
	minhasFuncoesNoEncontro,
	naoVaiFazer,
	presencaDeQuemEstaNaEscala
} from '$server/responsabilidades/resposta';
import { obrigadoDaPessoa } from '$server/responsabilidades/servico';
import { situacaoNaEscala, type SituacaoNaEscala } from '$shared/escala';

const DIA_MS = 86_400_000;

/** As opções e a resposta da própria pessoa; `null` para quem só vê o encontro. */
async function respostaAoEncontro(
	banco: Database,
	actor: Actor,
	evento: {
		id: string;
		groupId: string | null;
		audienceScope: string;
		rsvpEnabled: boolean;
		rsvpOptions: unknown;
	}
) {
	if (!evento.rsvpEnabled) return null;
	const [publico, meuGrupoId, [minha]] = await Promise.all([
		carregarPublico(banco, evento),
		grupoAtualDaPessoa(banco, actor.personId),
		banco
			.select({ option: eventRegistration.option, guests: eventRegistration.guests })
			.from(eventRegistration)
			.where(
				and(
					eq(eventRegistration.eventId, evento.id),
					eq(eventRegistration.personId, actor.personId)
				)
			)
			.limit(1)
	]);
	if (!podeResponderPresenca(actor, evento, publico, meuGrupoId)) return null;
	return { opcoes: evento.rsvpOptions, minha: minha ?? null };
}

/**
 * Dados iniciais da tela /inicio para a pessoa autenticada.
 * Retorna nome, próximo encontro e próximas responsabilidades atribuídas.
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (
		!can(actor, 'event.view', { personId: actor.personId }) &&
		!can(actor, 'person.view', { personId: actor.personId })
	) {
		return json({ erro: 'Sem permissão para acessar o início.' }, { status: 403 });
	}

	const [[pessoa], [contaPropria]] = await Promise.all([
		banco
			.select({ id: person.id, fullName: person.fullName })
			.from(person)
			.where(eq(person.id, actor.personId))
			.limit(1),
		banco
			.select({ trocarSenha: userAccount.mustChangePassword })
			.from(userAccount)
			.where(eq(userAccount.personId, actor.personId))
			.limit(1)
	]);

	if (!pessoa) {
		return json({ erro: 'Pessoa não encontrada.' }, { status: 404 });
	}

	const agora = new Date();
	const visibilidade = await filtroVisibilidadeEventos(banco, actor);
	const [proximo] = await banco
		.select({
			id: event.id,
			title: event.title,
			startsAt: event.startsAt,
			endsAt: event.endsAt,
			location: event.location,
			status: event.status,
			tipoNome: eventType.name,
			groupId: event.groupId,
			audienceScope: event.audienceScope,
			rsvpEnabled: event.rsvpEnabled,
			rsvpOptions: event.rsvpOptions
		})
		.from(event)
		.leftJoin(eventType, eq(eventType.id, event.eventTypeId))
		.where(
			and(
				eq(event.teamId, actor.teamId),
				ne(event.status, 'cancelled'),
				gte(event.startsAt, agora),
				visibilidade
			)
		)
		.orderBy(asc(event.startsAt))
		.limit(1);
	const proximoEvento = proximo && {
		id: proximo.id,
		title: proximo.title,
		startsAt: proximo.startsAt,
		location: proximo.location,
		status: proximo.status,
		tipoNome: proximo.tipoNome,
		resposta: await respostaAoEncontro(banco, actor, proximo),
		funcoes: await minhasFuncoesNoEncontro(banco, actor.personId, proximo)
	};

	let proximasResponsabilidades: Array<{
		id: string;
		eventId: string;
		eventoTitulo: string;
		eventoInicio: Date;
		responsabilidadeNome: string;
		status: string;
		situacao: SituacaoNaEscala | null;
	}> = [];

	if (can(actor, 'responsibility.view', { personId: actor.personId })) {
		try {
			const itens = await banco
				.select({
					id: escala.id,
					eventId: escala.eventId,
					eventoTitulo: event.title,
					eventoInicio: event.startsAt,
					responsabilidadeNome: responsabilidade.nome,
					status: escala.status,
					personId: escala.personId,
					resposta: escala.resposta,
					presenca: eventRegistration.option
				})
				.from(escala)
				.innerJoin(event, eq(event.id, escala.eventId))
				.innerJoin(responsabilidade, eq(responsabilidade.id, escala.responsabilidadeId))
				.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
				.where(
					and(
						eq(escala.personId, actor.personId),
						eq(event.teamId, actor.teamId),
						ne(event.status, 'cancelled'),
						ne(escala.status, 'trocada'),
						gte(event.startsAt, agora)
					)
				)
				.orderBy(asc(event.startsAt))
				.limit(3);
			proximasResponsabilidades = itens.map(({ personId, resposta, presenca, ...item }) => ({
				...item,
				situacao: situacaoNaEscala({ status: item.status, personId, resposta }, presenca)
			}));
		} catch {
			// Tabela M07 ainda não migrada em ambiente legado: degrada com segurança
			proximasResponsabilidades = [];
		}
	}

	let ultimoAviso: { id: string; title: string; body: string; publishedAt: Date | null } | null =
		null;
	try {
		const [vinculo] = await banco
			.select({ groupId: groupMember.groupId })
			.from(groupMember)
			.where(eq(groupMember.personId, actor.personId))
			.limit(1);
		const [perfil] = await banco
			.select({ status: personProfile.status })
			.from(personProfile)
			.where(eq(personProfile.personId, actor.personId))
			.limit(1);

		const publicados = await banco
			.select({
				id: announcement.id,
				title: announcement.title,
				body: announcement.body,
				audienceScope: announcement.audienceScope,
				groupId: announcement.groupId,
				targetStatus: announcement.targetStatus,
				targetRoleKey: announcement.targetRoleKey,
				status: announcement.status,
				authorPersonId: announcement.authorPersonId,
				publishedAt: announcement.publishedAt
			})
			.from(announcement)
			.where(and(eq(announcement.teamId, actor.teamId), eq(announcement.status, 'published')))
			.orderBy(desc(announcement.publishedAt))
			.limit(10);

		const meuGrupoId = vinculo?.groupId ?? null;
		const meuStatus = perfil?.status ?? 'visitante';
		// "Último aviso para mim": o público do aviso, sem o alcance de quem
		// cria avisos. Aviso por papel: só de quem tem o papel (não vaza).
		const visivel = publicados.find(
			(a) =>
				a.audienceScope === 'all' ||
				(a.audienceScope === 'group' && meuGrupoId !== null && a.groupId === meuGrupoId) ||
				(a.audienceScope === 'status' && a.targetStatus === meuStatus) ||
				(a.audienceScope === 'role' && a.targetRoleKey !== null && temPapel(actor, a.targetRoleKey))
		);
		if (visivel) {
			ultimoAviso = {
				id: visivel.id,
				title: visivel.title,
				body: visivel.body,
				publishedAt: visivel.publishedAt
			};
		}
	} catch {
		ultimoAviso = null;
	}

	let notificacoesNaoLidas = 0;
	try {
		const [row] = await banco
			.select({ total: count() })
			.from(notification)
			.where(
				and(
					eq(notification.teamId, actor.teamId),
					eq(notification.personId, actor.personId),
					isNull(notification.readAt)
				)
			);
		notificacoesNaoLidas = Number(row?.total ?? 0);
	} catch {
		// Tabela ainda não migrada em ambiente legado: degrada com segurança
		notificacoesNaoLidas = 0;
	}

	const papeis = [...new Set(actor.assignments.map((a) => a.roleKey))];
	const permissoes = [...new Set(actor.assignments.flatMap((a) => [...a.permissions]))];

	const [avisoLideranca, passos, chegada, obrigado, novos, dashboard] = await Promise.all([
		avisoDeLideranca(banco, actor),
		primeirosPassos(banco, actor),
		chegadaDaPessoa(banco, actor, agora, Boolean(proximoEvento?.resposta)),
		obrigadoDaPessoa(banco, actor, agora),
		momentosNovos(banco, actor, visibilidade, agora),
		montarDashboard(banco, actor, agora)
	]);

	return json({
		pessoaId: pessoa.id,
		nome: pessoa.fullName,
		papeis,
		permissoes,
		notificacoesNaoLidas,
		proximoEvento: proximoEvento ?? null,
		proximasResponsabilidades,
		ultimoAviso,
		// Só para Master e líderes: mandato vencendo/vencido ou vaga aberta.
		avisoLideranca,
		primeirosPassos: passos,
		chegada,
		obrigado,
		momentosNovos: novos,
		dashboard,
		// Senha provisória do suporte: a moldura lembra de criar a própria.
		trocarSenha: contaPropria?.trocarSenha ?? false
	});
};

type DashboardPendencias = PendenciasDaEscala & {
	pedidosDeSenha?: number;
	pedidosDeAcesso?: number;
	fichasParaRevisar?: number;
	convitesAbertos?: number;
	despesasPendentes?: number;
	sugestoesIaPendentes?: number;
};

/**
 * Pendências de quem cuida de pessoas e de escalas, na equipe toda ou num subgrupo só: quem cuida
 * de um subgrupo tem o painel de membro, mas responde por elas.
 */
async function pendenciasDeQuemCuida(
	banco: Database,
	actor: Actor,
	agora: Date
): Promise<DashboardPendencias | undefined> {
	const [cadastros, daEscala] = await Promise.all([
		pendenciasDeCadastro(banco, actor),
		pendenciasDaEscala(banco, actor, agora)
	]);
	return cadastros || daEscala ? { ...cadastros, ...daEscala } : undefined;
}

/** O que espera resposta em Pessoas › Cadastros: os mesmos pedidos e fichas para todos. */
async function pendenciasDeCadastro(
	banco: Database,
	actor: Actor
): Promise<DashboardPendencias | undefined> {
	if (!can(actor, 'person.create') && groupsWhere(actor, 'person.create').length === 0) return;
	try {
		const [pedidosDeAcesso, fichasParaRevisar] = await Promise.all([
			contarPedidos(banco),
			contarFichasPendentes(banco, actor.teamId)
		]);
		return { pedidosDeAcesso, fichasParaRevisar };
	} catch {
		return { pedidosDeAcesso: 0, fichasParaRevisar: 0 };
	}
}

type PendenciasDaEscala = {
	escalasPropostas?: number;
	/** Funções confirmadas que ficaram sem ninguém, e o encontro mais perto entre elas. */
	escalasParaTrocar?: { total: number; eventoId: string };
};

/**
 * O que a escala dos próximos encontros espera de quem cuida dela, na equipe toda ou no próprio
 * subgrupo. `escalasParaTrocar` só aparece quando existe: ao contrário das propostas, cada uma tem
 * alguém contando com a troca.
 */
async function pendenciasDaEscala(
	banco: Database,
	actor: Actor,
	agora: Date
): Promise<PendenciasDaEscala | undefined> {
	const todas = can(actor, 'responsibility.manage');
	const grupos = groupsWhere(actor, 'responsibility.manage');
	if (!todas && grupos.length === 0) return;
	try {
		const itens = await banco
			.select({ status: escala.status, eventoId: escala.eventId })
			.from(escala)
			.innerJoin(event, eq(event.id, escala.eventId))
			.innerJoin(
				person,
				and(eq(person.id, escala.personId), isNull(person.deletedAt), naoEhMaster(person.id))
			)
			.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
			.where(
				and(
					eq(event.teamId, actor.teamId),
					ne(event.status, 'cancelled'),
					gte(event.startsAt, agora),
					todas ? undefined : inArray(event.groupId, grupos),
					or(eq(escala.status, 'proposta'), and(eq(escala.status, 'confirmada'), naoVaiFazer))
				)
			)
			.orderBy(asc(event.startsAt), asc(event.id));
		const trocar = itens.filter((i) => i.status === 'confirmada');
		return {
			escalasPropostas: itens.length - trocar.length,
			...(trocar[0]
				? { escalasParaTrocar: { total: trocar.length, eventoId: trocar[0].eventoId } }
				: {})
		};
	} catch {
		return { escalasPropostas: 0 };
	}
}

/**
 * Monta o resumo do dashboard por perfil (§22), filtrando cada indicador
 * individualmente via `can(...)` para nunca vazar métricas financeiras ou
 * pastorais a papéis sem permissão. O Master nunca entra nas contagens da equipe.
 */
async function montarDashboard(banco: Database, actor: Actor, agora: Date) {
	const perfil: 'lider' | 'conselheiro' | 'membro' | 'visitante' =
		can(actor, 'rbac.manage') || can(actor, 'finance.view_all')
			? 'lider'
			: can(actor, 'attendance.report') || can(actor, 'person.create')
				? 'conselheiro'
				: can(actor, 'group.view', { personId: actor.personId }) ||
					  can(actor, 'finance.view_own', { personId: actor.personId })
					? 'membro'
					: 'visitante';

	if (perfil === 'visitante') {
		const pendencias = await pendenciasDeQuemCuida(banco, actor, agora);
		return { perfil: 'visitante' as const, ...(pendencias ? { pendencias } : {}) };
	}

	if (perfil === 'membro') {
		const [pendencias, meuSubgrupo, minhaFrequencia90d, minhasContribuicoes] = await Promise.all([
			pendenciasDeQuemCuida(banco, actor, agora),

			can(actor, 'group.view', { personId: actor.personId })
				? (async () => {
						try {
							const [g] = await banco
								.select({ id: group.id, nome: group.name })
								.from(groupMember)
								.innerJoin(
									group,
									and(
										eq(group.id, groupMember.groupId),
										eq(group.teamId, actor.teamId),
										isNull(group.archivedAt)
									)
								)
								.where(eq(groupMember.personId, actor.personId))
								.limit(1);
							return g ?? null;
						} catch {
							return null;
						}
					})()
				: Promise.resolve(null),

			can(actor, 'attendance.view', { personId: actor.personId })
				? (async () => {
						try {
							const de90 = new Date(agora.getTime() - 90 * DIA_MS);
							const dados = await carregarDados(banco, actor.teamId, { de: de90, ate: agora });
							const res = frequenciaDaPessoa(actor.personId, dados);
							return {
								taxa: res.pg.taxa,
								presencas: res.pg.presencas,
								esperados: res.pg.esperados
							};
						} catch {
							return { taxa: null, presencas: 0, esperados: 0 };
						}
					})()
				: Promise.resolve(undefined),

			can(actor, 'finance.view_own', { personId: actor.personId })
				? (async () => {
						try {
							const entradas = await banco
								.select({ amountCents: financeTransaction.amountCents })
								.from(financeTransaction)
								.where(
									and(
										eq(financeTransaction.teamId, actor.teamId),
										eq(financeTransaction.personId, actor.personId),
										eq(financeTransaction.kind, 'entrada'),
										eq(financeTransaction.status, 'confirmada'),
										isNull(financeTransaction.reversesTransactionId)
									)
								);
							return {
								totalCents: entradas.reduce((soma, r) => soma + Math.trunc(r.amountCents), 0),
								quantidade: entradas.length
							};
						} catch {
							return { totalCents: 0, quantidade: 0 };
						}
					})()
				: Promise.resolve(undefined)
		]);

		return {
			perfil: 'membro' as const,
			meuSubgrupo,
			...(pendencias ? { pendencias } : {}),
			...(minhaFrequencia90d !== undefined ? { minhaFrequencia90d } : {}),
			...(minhasContribuicoes !== undefined ? { minhasContribuicoes } : {})
		};
	}

	// Líder e Conselheiro — cada bloco depende explicitamente da sua permissão.
	const de30 = new Date(agora.getTime() - 30 * DIA_MS);
	const podeFrequencia = can(actor, 'attendance.report');
	const podePessoas = can(actor, 'person.view');
	const podeSubgrupos = can(actor, 'group.view');
	const podeConvites = can(actor, 'person.invite');
	const podeFinanceiroTotal = can(actor, 'finance.view_all');
	const podeDespesasPendentes = can(actor, 'finance.approve') || podeFinanceiroTotal;
	const podeIaAnalise = can(actor, 'ai.use_analytics');
	const podeIaFinanceiro = can(actor, 'ai.use_finance') && podeFinanceiroTotal;

	const [
		frequenciaPg30d,
		pessoasNovas30d,
		subgrupos,
		deQuemCuida,
		pediramSenha,
		convitesAbertos,
		despesasPendentes,
		sugestoesIaPendentes,
		financeiro
	] = await Promise.all([
		podeFrequencia
			? (async () => {
					try {
						const [[tipoPg], dados] = await Promise.all([
							banco
								.select({ id: eventType.id })
								.from(eventType)
								.where(and(eq(eventType.teamId, actor.teamId), eq(eventType.slug, 'pg')))
								.limit(1),
							carregarDados(banco, actor.teamId, { de: de30, ate: agora })
						]);
						const res = frequenciaDaEquipe(dados, undefined, tipoPg ? { tipoId: tipoPg.id } : {});
						return {
							taxaPresenca: res.taxaPresenca,
							chamadas: res.chamadas,
							mediaPresentes: res.presencaMedia
						};
					} catch {
						return { taxaPresenca: null, chamadas: 0, mediaPresentes: null };
					}
				})()
			: Promise.resolve(undefined),

		podePessoas
			? (async () => {
					try {
						const [row] = await banco
							.select({ total: count() })
							.from(person)
							.innerJoin(personProfile, eq(personProfile.personId, person.id))
							.where(
								and(
									eq(person.teamId, actor.teamId),
									isNull(person.deletedAt),
									naoEhMaster(person.id),
									gte(person.createdAt, de30),
									inArray(personProfile.status, await estagiosDeVisitante(banco, actor.teamId))
								)
							);
						return Number(row?.total ?? 0);
					} catch {
						return 0;
					}
				})()
			: Promise.resolve(undefined),

		podeSubgrupos
			? (async () => {
					try {
						const [ativosRows, alocadosRows, pessoasEquipe, papeisMembro] = await Promise.all([
							banco
								.select({ total: count() })
								.from(group)
								.where(and(eq(group.teamId, actor.teamId), isNull(group.archivedAt))),
							banco
								.select({ personId: groupMember.personId })
								.from(groupMember)
								.innerJoin(
									group,
									and(
										eq(group.id, groupMember.groupId),
										eq(group.teamId, actor.teamId),
										isNull(group.archivedAt)
									)
								)
								.innerJoin(
									person,
									and(
										eq(person.id, groupMember.personId),
										eq(person.teamId, actor.teamId),
										isNull(person.deletedAt),
										naoEhMaster(person.id)
									)
								),
							banco
								.select({ id: person.id, status: personProfile.status })
								.from(person)
								.leftJoin(personProfile, eq(personProfile.personId, person.id))
								.where(
									and(
										eq(person.teamId, actor.teamId),
										isNull(person.deletedAt),
										naoEhMaster(person.id)
									)
								),
							banco
								.select({ personId: personRole.personId })
								.from(personRole)
								.innerJoin(role, eq(role.id, personRole.roleId))
								.where(
									and(
										eq(role.teamId, actor.teamId),
										inArray(role.key, ['membro', 'conselheiro', 'lider'])
									)
								)
						]);

						const alocados = new Set(alocadosRows.map((r) => r.personId));
						const comPapelMembro = new Set(papeisMembro.map((r) => r.personId));
						const deMembro = await estagiosQueSaoMembro(banco, actor.teamId);
						const membrosSemSubgrupo = pessoasEquipe.filter((p) => {
							const ehMembro = p.status ? deMembro.has(p.status) : comPapelMembro.has(p.id);
							return ehMembro && !alocados.has(p.id);
						}).length;

						return {
							ativos: Number(ativosRows[0]?.total ?? 0),
							pessoasAlocadas: alocados.size,
							membrosSemSubgrupo
						};
					} catch {
						return { ativos: 0, pessoasAlocadas: 0, membrosSemSubgrupo: 0 };
					}
				})()
			: Promise.resolve(undefined),

		pendenciasDeQuemCuida(banco, actor, agora),

		can(actor, 'account.manage')
			? pedidosDeSenha(banco, actor).then(
					(pedidos) => pedidos.size,
					() => 0
				)
			: Promise.resolve(undefined),

		podeConvites
			? (async () => {
					try {
						const [row] = await banco
							.select({ total: count() })
							.from(invite)
							.innerJoin(person, eq(person.id, invite.personId))
							.where(
								and(
									eq(invite.teamId, actor.teamId),
									isNull(invite.usedAt),
									isNull(invite.revokedAt),
									gt(invite.expiresAt, agora),
									isNull(person.deletedAt),
									naoEhMaster(person.id)
								)
							);
						return Number(row?.total ?? 0);
					} catch {
						return 0;
					}
				})()
			: Promise.resolve(undefined),

		podeDespesasPendentes
			? (async () => {
					try {
						return await contarAprovacoesPendentes(banco, actor);
					} catch {
						return 0;
					}
				})()
			: Promise.resolve(undefined),

		podeIaAnalise
			? (async () => {
					try {
						const ativa = await flagAtiva(banco, actor.teamId, 'ia_assistente');
						if (!ativa) return undefined;
						const [row] = await banco
							.select({ total: count() })
							.from(aiSuggestion)
							.where(
								and(
									eq(aiSuggestion.teamId, actor.teamId),
									eq(aiSuggestion.status, 'pendente'),
									podeIaFinanceiro ? undefined : ne(aiSuggestion.kind, 'resumo_financeiro')
								)
							);
						return Number(row?.total ?? 0);
					} catch {
						return undefined;
					}
				})()
			: Promise.resolve(undefined),

		podeFinanceiroTotal
			? (async () => {
					try {
						const movs = await banco
							.select({
								kind: financeTransaction.kind,
								amountCents: financeTransaction.amountCents,
								status: financeTransaction.status,
								reversesTransactionId: financeTransaction.reversesTransactionId,
								systemKind: financeCategory.systemKind
							})
							.from(financeTransaction)
							.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
							.where(eq(financeTransaction.teamId, actor.teamId));
						const resumo = calcularResumoFinanceiro(movs);
						return {
							arrecadadoCents: resumo.arrecadadoCents,
							despesasCents: resumo.despesasCents,
							saldoCents: resumo.saldoCents
						};
					} catch {
						return { arrecadadoCents: 0, despesasCents: 0, saldoCents: 0 };
					}
				})()
			: Promise.resolve(undefined)
	]);

	const pendencias: DashboardPendencias = { ...deQuemCuida };
	if (pediramSenha !== undefined) pendencias.pedidosDeSenha = pediramSenha;
	if (convitesAbertos !== undefined) pendencias.convitesAbertos = convitesAbertos;
	if (despesasPendentes !== undefined) pendencias.despesasPendentes = despesasPendentes;
	if (sugestoesIaPendentes !== undefined) pendencias.sugestoesIaPendentes = sugestoesIaPendentes;

	return {
		perfil,
		...(frequenciaPg30d !== undefined ? { frequenciaPg30d } : {}),
		...(pessoasNovas30d !== undefined ? { pessoasNovas30d } : {}),
		...(subgrupos !== undefined ? { subgrupos } : {}),
		pendencias,
		...(financeiro !== undefined ? { financeiro } : {})
	};
}

/**
 * Para quem organiza, o que ainda falta para o app servir à comunidade:
 * um app recém-instalado não tem PG, pessoas nem encontros, e a tela inicial
 * vazia não diz por onde começar.
 *
 * Cada passo só vem para quem pode fazê-lo (`null` = não se aplica). Some da
 * tela quando tudo estiver feito. Só diz "feito ou não": nada de contagens.
 */
async function primeirosPassos(banco: Database, actor: Actor) {
	const podeOuEmAlgumPg = (p: Parameters<typeof can>[1]) =>
		can(actor, p) || groupsWhere(actor, p).length > 0;

	const existe = async (consulta: Promise<unknown[]>) => (await consulta).length > 0;

	const [subgrupo, tipoEvento, pessoas, evento] = await Promise.all([
		can(actor, 'group.manage')
			? existe(
					banco
						.select({ id: group.id })
						.from(group)
						.where(and(eq(group.teamId, actor.teamId), isNull(group.archivedAt)))
						.limit(1)
				)
			: null,
		podeOuEmAlgumPg('event.manage')
			? existe(
					banco
						.select({ id: eventType.id })
						.from(eventType)
						.where(and(eq(eventType.teamId, actor.teamId), eq(eventType.active, true)))
						.limit(1)
				)
			: null,
		podeOuEmAlgumPg('person.create')
			? existe(
					banco
						.select({ id: person.id })
						.from(person)
						.where(
							and(
								eq(person.teamId, actor.teamId),
								ne(person.id, actor.personId),
								isNull(person.deletedAt),
								naoEhMaster(person.id)
							)
						)
						.limit(1)
				)
			: null,
		podeOuEmAlgumPg('event.manage')
			? existe(
					banco.select({ id: event.id }).from(event).where(eq(event.teamId, actor.teamId)).limit(1)
				)
			: null
	]);

	return { subgrupo, pg: subgrupo, tipoEvento, pessoas, evento };
}

/** Estágios ainda com acesso de visitante (visitante, recorrente e os criados assim, Onda 3). */
async function estagiosDeVisitante(
	banco: ReturnType<typeof db>,
	teamId: string
): Promise<string[]> {
	const estagios = await listarEstagios(banco, teamId);
	return estagios.filter((e) => e.baseRole === 'visitante').map((e) => e.key);
}
