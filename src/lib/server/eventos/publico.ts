import { and, eq, inArray, isNull, ne, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '$server/db';
import {
	escala,
	event as eventTable,
	eventAudience,
	group,
	groupMember,
	person
} from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import type { ErroRegra } from './regras';

/**
 * Público-alvo do evento (RF-05.5).
 *
 * Duas perguntas diferentes, de propósito:
 *   - `event.groupId` é o subgrupo ANFITRIÃO (onde o PG se reúne).
 *   - `event.audienceScope` + `event_audience` dizem QUEM pode ver e responder.
 *
 * Escopos:
 *   - `all`    — toda a equipe.
 *   - `groups` — integrantes dos subgrupos escolhidos.
 *   - `people` — as pessoas escolhidas.
 *
 * A liderança que administra o evento continua vendo para poder cuidar dele,
 * mesmo fora do público. Quem não é do público não recebe lembrete, não vê o
 * evento na lista e não consegue responder presença.
 *
 * Exceção: quem está na escala do evento (os itens de "Minhas escalas", fora os
 * trocados) abre o evento e o vê na lista, mesmo fora do público e de outro
 * grupo, para saber o horário e o local do que vai servir. Confirmar presença e
 * fazer o próprio check-in continuam só para o público (`podeResponderPresenca`).
 */

export const ESCOPOS_PUBLICO = ['all', 'groups', 'people'] as const;
export type EscopoPublico = (typeof ESCOPOS_PUBLICO)[number];

export const ROTULO_ESCOPO_PUBLICO: Record<EscopoPublico, string> = {
	all: 'Toda a equipe',
	groups: 'Subgrupos específicos',
	people: 'Pessoas específicas'
};

export const publicoSchema = z.object({
	scope: z.enum(ESCOPOS_PUBLICO).default('all'),
	groupIds: z.array(z.string().uuid()).max(100).default([]),
	personIds: z.array(z.string().uuid()).max(500).default([])
});

export type Publico = {
	scope: EscopoPublico;
	groupIds: string[];
	personIds: string[];
};

export type PublicoSalvo = Publico & {
	grupos: Array<{ id: string; nome: string }>;
	pessoas: Array<{ id: string; nome: string }>;
};

export const PUBLICO_PADRAO: Publico = { scope: 'all', groupIds: [], personIds: [] };

/** Remove repetições e zera os alvos que não pertencem ao escopo. */
export function normalizarPublico(publico: Partial<Publico> | null | undefined): Publico {
	if (!publico || publico.scope === 'all' || !publico.scope) return { ...PUBLICO_PADRAO };

	return {
		scope: publico.scope,
		groupIds: publico.scope === 'groups' ? [...new Set(publico.groupIds ?? [])] : [],
		personIds: publico.scope === 'people' ? [...new Set(publico.personIds ?? [])] : []
	};
}

/** Confere que os alvos existem, são da equipe e ainda valem. */
export async function validarPublico(
	banco: Database,
	teamId: string,
	publico: Publico
): Promise<ErroRegra | null> {
	const alvo = normalizarPublico(publico);

	if (alvo.scope === 'groups') {
		if (alvo.groupIds.length === 0) {
			return { status: 400, erro: 'Escolha pelo menos um subgrupo para o público do evento.' };
		}
		const encontrados = await banco
			.select({ id: group.id })
			.from(group)
			.where(
				and(eq(group.teamId, teamId), isNull(group.archivedAt), inArray(group.id, alvo.groupIds))
			);
		if (encontrados.length !== alvo.groupIds.length) {
			return { status: 404, erro: 'Um dos subgrupos do público não foi encontrado.' };
		}
	}

	if (alvo.scope === 'people') {
		if (alvo.personIds.length === 0) {
			return { status: 400, erro: 'Escolha pelo menos uma pessoa para o público do evento.' };
		}
		const encontradas = await banco
			.select({ id: person.id })
			.from(person)
			.where(
				and(
					eq(person.teamId, teamId),
					isNull(person.deletedAt),
					naoEhMaster(person.id),
					inArray(person.id, alvo.personIds)
				)
			);
		if (encontradas.length !== alvo.personIds.length) {
			return { status: 404, erro: 'Uma das pessoas do público não foi encontrada.' };
		}
	}

	return null;
}

/** Grava os alvos do evento: apaga os antigos e insere o público atual. */
export async function salvarPublico(
	banco: Database,
	eventId: string,
	publico: Publico
): Promise<void> {
	const alvo = normalizarPublico(publico);
	await banco.delete(eventAudience).where(eq(eventAudience.eventId, eventId));

	if (alvo.scope === 'groups') {
		await banco
			.insert(eventAudience)
			.values(alvo.groupIds.map((groupId) => ({ eventId, groupId })));
	} else if (alvo.scope === 'people') {
		await banco
			.insert(eventAudience)
			.values(alvo.personIds.map((personId) => ({ eventId, personId })));
	}
}

/**
 * Alvos de vários eventos de uma vez (lista, lembretes e detalhe).
 * Eventos com escopo `all` simplesmente não aparecem no mapa.
 */
export async function carregarAlvos(
	banco: Database,
	eventIds: readonly string[]
): Promise<Map<string, Omit<PublicoSalvo, 'scope'>>> {
	const mapa = new Map<string, Omit<PublicoSalvo, 'scope'>>();
	if (eventIds.length === 0) return mapa;

	const linhas = await banco
		.select({
			eventId: eventAudience.eventId,
			groupId: eventAudience.groupId,
			personId: eventAudience.personId,
			grupoNome: group.name,
			pessoaNome: person.fullName
		})
		.from(eventAudience)
		.leftJoin(group, eq(group.id, eventAudience.groupId))
		.leftJoin(person, eq(person.id, eventAudience.personId))
		.where(inArray(eventAudience.eventId, [...eventIds]));

	for (const linha of linhas) {
		let alvo = mapa.get(linha.eventId);
		if (!alvo) {
			alvo = { groupIds: [], personIds: [], grupos: [], pessoas: [] };
			mapa.set(linha.eventId, alvo);
		}
		if (linha.groupId) {
			alvo.groupIds.push(linha.groupId);
			if (linha.grupoNome) alvo.grupos.push({ id: linha.groupId, nome: linha.grupoNome });
		}
		if (linha.personId) {
			alvo.personIds.push(linha.personId);
			if (linha.pessoaNome) alvo.pessoas.push({ id: linha.personId, nome: linha.pessoaNome });
		}
	}

	return mapa;
}

type ComEscopo = { id: string; audienceScope: string };

/** O público de vários eventos de uma vez; todos eles aparecem no mapa. */
export async function carregarPublicos(
	banco: Database,
	eventos: readonly ComEscopo[]
): Promise<Map<string, PublicoSalvo>> {
	const alvos = await carregarAlvos(
		banco,
		eventos.map((e) => e.id)
	);
	return new Map(
		eventos.map((e) => {
			const alvo = alvos.get(e.id) ?? { groupIds: [], personIds: [], grupos: [], pessoas: [] };
			return [e.id, { scope: (e.audienceScope as EscopoPublico) ?? 'all', ...alvo }];
		})
	);
}

export async function carregarPublico(banco: Database, evento: ComEscopo): Promise<PublicoSalvo> {
	return (await carregarPublicos(banco, [evento])).get(evento.id)!;
}

/** O grupo atual da pessoa (a mesma fonte que as telas usam: `group_member`). */
export async function grupoAtualDaPessoa(
	banco: Database,
	personId: string
): Promise<string | null> {
	const [vinculo] = await banco
		.select({ groupId: groupMember.groupId })
		.from(groupMember)
		.where(eq(groupMember.personId, personId))
		.limit(1);
	return vinculo?.groupId ?? null;
}

/**
 * Condição SQL da lista de eventos. `undefined` significa "vê tudo".
 *
 * Quem tem `event.view` global (liderança) não precisa de filtro. Os demais
 * veem eventos de público `all`, eventos em que são alvo e eventos que
 * administram — mas nunca os de outro subgrupo.
 */
export async function filtroVisibilidadeEventos(
	banco: Database,
	actor: Actor
): Promise<SQL<unknown> | undefined> {
	if (can(actor, 'event.view')) return undefined;

	const gruposDoEscopo = [
		...new Set([...groupsWhere(actor, 'event.view'), ...groupsWhere(actor, 'event.manage')])
	];
	const meuGrupoId = await grupoAtualDaPessoa(banco, actor.personId);

	const condicoes = [eq(eventTable.audienceScope, 'all')];

	condicoes.push(
		inArray(
			eventTable.id,
			banco
				.select({ eventId: eventAudience.eventId })
				.from(eventAudience)
				.where(eq(eventAudience.personId, actor.personId))
		)
	);

	if (meuGrupoId) {
		condicoes.push(
			inArray(
				eventTable.id,
				banco
					.select({ eventId: eventAudience.eventId })
					.from(eventAudience)
					.where(eq(eventAudience.groupId, meuGrupoId))
			)
		);
	}

	condicoes.push(eq(eventTable.responsiblePersonId, actor.personId));

	// Quem está na escala vê o evento, mesmo fora do público (os itens de "Minhas escalas").
	condicoes.push(
		inArray(
			eventTable.id,
			banco
				.select({ eventId: escala.eventId })
				.from(escala)
				.where(and(eq(escala.personId, actor.personId), ne(escala.status, 'trocada')))
		)
	);

	if (gruposDoEscopo.length > 0) {
		condicoes.push(inArray(eventTable.groupId, gruposDoEscopo));
		condicoes.push(
			inArray(
				eventTable.id,
				banco
					.select({ eventId: eventAudience.eventId })
					.from(eventAudience)
					.where(inArray(eventAudience.groupId, gruposDoEscopo))
			)
		);
	}

	return or(...condicoes);
}

type EventoVisivel = {
	id: string;
	groupId: string | null;
	responsiblePersonId: string | null;
	audienceScope: string;
};

/**
 * Autorização do detalhe, RSVP, check-in e anexos.
 *
 * `publico` pode vir pronto de quem já carregou; sem ele, a função busca. Quem está
 * na escala do evento também abre (ver o topo do arquivo).
 */
export async function podeVerEvento(
	banco: Database,
	actor: Actor,
	evento: EventoVisivel,
	publico?: PublicoSalvo
): Promise<boolean> {
	if (await podeVerPeloPublico(banco, actor, evento, publico)) return true;
	return estaNaEscalaDoEvento(banco, actor.personId, evento.id);
}

/** A pessoa tem um item da escala do evento que não foi trocado? */
export async function estaNaEscalaDoEvento(
	banco: Database,
	personId: string,
	eventId: string
): Promise<boolean> {
	const [item] = await banco
		.select({ id: escala.id })
		.from(escala)
		.where(
			and(eq(escala.eventId, eventId), eq(escala.personId, personId), ne(escala.status, 'trocada'))
		)
		.limit(1);
	return Boolean(item);
}

async function podeVerPeloPublico(
	banco: Database,
	actor: Actor,
	evento: EventoVisivel,
	publico?: PublicoSalvo
): Promise<boolean> {
	if (can(actor, 'event.view') || can(actor, 'event.manage')) return true;
	if (can(actor, 'event.manage', { groupId: evento.groupId })) return true;
	if (evento.responsiblePersonId === actor.personId) return true;

	const alvo = publico ?? (await carregarPublico(banco, evento));

	// Liderança de um dos grupos do público enxerga para acompanhar, mesmo
	// quando o evento é sediado por outro grupo.
	const gruposGerenciados = groupsWhere(actor, 'event.manage');
	if (alvo.groupIds.some((id) => gruposGerenciados.includes(id))) return true;

	const veNoEscopo = can(actor, 'event.view', {
		groupId: evento.groupId,
		personId: actor.personId
	});
	if (!veNoEscopo) {
		const gruposVisiveis = groupsWhere(actor, 'event.view');
		if (!alvo.groupIds.some((id) => gruposVisiveis.includes(id))) return false;
	}

	if (alvo.scope === 'all') return true;
	if (alvo.personIds.includes(actor.personId)) return true;

	const meuGrupoId = await grupoAtualDaPessoa(banco, actor.personId);
	return Boolean(meuGrupoId && alvo.groupIds.includes(meuGrupoId));
}

/** Resumo para a tela; nomes de pessoas só para quem administra o evento. */
export function resumoPublico(
	publico: PublicoSalvo,
	incluirPessoas: boolean
): { titulo: string; detalhe: string | null } {
	if (publico.scope === 'all') {
		return {
			titulo: ROTULO_ESCOPO_PUBLICO.all,
			detalhe: 'Qualquer pessoa da equipe pode ver e responder.'
		};
	}

	if (publico.scope === 'groups') {
		const nomes = publico.grupos.map((g) => g.nome);
		return {
			titulo: nomes.length > 0 ? `Só para ${nomes.join(', ')}` : 'Só para subgrupos escolhidos',
			detalhe: null
		};
	}

	return {
		titulo:
			incluirPessoas && publico.pessoas.length > 0
				? `Só para ${publico.pessoas.map((p) => p.nome).join(', ')}`
				: 'Só para pessoas convidadas',
		detalhe: incluirPessoas ? null : 'A lista de convidados fica com quem organiza o evento.'
	};
}

/**
 * Confirmar presença e fazer o próprio check-in: o público do evento ou quem o administra.
 * Quem só abre o evento pela escala não responde. É a mesma regra que as rotas de inscrição
 * e de check-in aplicam (lá escrita com `can(`, que a guarda de rotas exige em cada uma);
 * o detalhe usa esta para a tela esconder o que a pessoa não pode usar.
 */
export function podeResponderPresenca(
	actor: Actor,
	evento: { groupId: string | null },
	publico: Pick<PublicoSalvo, 'scope' | 'groupIds' | 'personIds'>,
	meuGrupoId: string | null
): boolean {
	const gerenciaEvento =
		can(actor, 'event.manage') ||
		can(actor, 'event.manage', { groupId: evento.groupId }) ||
		groupsWhere(actor, 'event.manage').some((id) => publico.groupIds.includes(id));
	return gerenciaEvento || estaNoPublico(publico, actor.personId, meuGrupoId);
}

/** A pessoa está no público? Usado por lembretes e check-in. */
export function estaNoPublico(
	publico: Pick<PublicoSalvo, 'scope' | 'groupIds' | 'personIds'>,
	personId: string,
	grupoId: string | null
): boolean {
	if (publico.scope === 'all') return true;
	if (publico.scope === 'people') return publico.personIds.includes(personId);
	return Boolean(grupoId && publico.groupIds.includes(grupoId));
}
