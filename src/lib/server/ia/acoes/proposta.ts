/** O que as propostas dividem: a forma delas, o encontro de que se fala e quem se pode escolher. */
import { and, asc, eq, inArray, isNull, ne } from 'drizzle-orm';
import { escala, group, groupMember, person } from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import type { Permission } from '$server/policy/permissions';
import { minhasFuncoesNoEncontro } from '$server/responsabilidades/resposta';
import type { AcaoProposta, EncontroProposto, ItemDeLista } from '$shared/acoes-ia';
import type { Atalho } from '$shared/conversa-ia';
import type { MinhaFuncao } from '$shared/escala';
import { dentro, type Parte, type Pedido } from '../direto/comum';
import {
	VER_EVENTOS,
	abrir,
	aindaAberto,
	comLugar,
	comPalavras,
	daPagina,
	encontros,
	encontrosPedidos,
	semEncontro,
	type Encontro
} from '../direto/encontros';
import type { Quem } from './pedido';

const DIA_MS = 86_400_000;
/** Encontros que o cartão oferece para trocar. */
export const MAX_ENCONTROS = 6;

export type Proposta = {
	texto: string;
	atalhos?: Atalho[];
	/** O cartão. Sem ele, o texto diz por quê. */
	acao?: AcaoProposta;
	aviso?: string;
	/** O banco não conhece as palavras do pedido: outra leitura dele pode servir melhor. */
	incerta?: true;
};

/** Dois pedidos na mesma mensagem. */
export const SO_UMA = 'Faço uma coisa de cada vez: depois desta, escreva a outra.';

export const soTexto = (texto: string, ...atalhos: Atalho[]): Proposta => ({
	texto,
	atalhos: atalhos.map(({ rotulo, href }) => ({ rotulo, href }))
});
export const daParte = ({ texto, atalhos = [] }: Parte): Proposta => soTexto(texto, ...atalhos);

/** Em toda a equipe ou em algum subgrupo. */
export const pode = (actor: Actor, permissao: Permission) =>
	can(actor, permissao) || groupsWhere(actor, permissao).length > 0;

/** As frases que existem, numa linha só. */
export const frases = (...partes: Array<string | false | null | undefined>) =>
	partes.filter(Boolean).join(' ');

// ---------------------------------------------------------------------------
// Encontros
// ---------------------------------------------------------------------------

/** Os que ainda recebem resposta, do mais perto ao mais longe, com o que já começou. */
async function abertos(p: Pedido): Promise<Encontro[]> {
	const [de, ate] = [-7, 400].map((dias) => new Date(p.agora.getTime() + dias * DIA_MS));
	const periodo = { de: de!, ate: ate!, rotulo: '' };
	return (await encontros(p.com({ periodo }), 'periodo')).filter((e) => aindaAberto(p, e));
}

/**
 * Os encontros de que o pedido fala: o da página, os citados ou, sem nenhum, todos os que vêm. Os
 * que já passaram só quando não há outro. `null`: ele cita uma palavra que não é de encontro nenhum.
 */
export async function alvos(
	p: Pedido,
	palavras: readonly string[] = p.palavras
): Promise<Encontro[] | null> {
	const este = daPagina(p, palavras);
	if (este) return [este];
	const { periodo, proximo } = p.l;
	const servem = comPalavras(await abertos(p), palavras).filter(
		(e) => (!periodo || dentro(e.inicio, periodo)) && (!proximo || e.inicio > p.agora)
	);
	return servem.length > 0 ? servem : encontrosPedidos(p, palavras);
}

/** Por que não há encontro para mexer: não existe, foi cancelado ou já aconteceu. */
export async function semAlvo(p: Pedido, achados: readonly Encontro[]): Promise<Proposta> {
	const e = achados[0];
	if (!e) return daParte(await semEncontro(p));
	const fim = e.status === 'cancelled' ? 'foi cancelado' : 'já aconteceu';
	return soTexto(`${comLugar(p, e)} ${fim}.`, abrir(p, e));
}

export const VERBO = /^\w{2,}[aei]r$/;
/**
 * O pedido é claro ("confirma minha presença no churrasco"), mas o encontro não existe. Um verbo no
 * lugar dele ("avisa que eu vou viajar") é outro assunto.
 */
export const naoAchei = ({ l }: Pedido, explicito: boolean): Proposta | null =>
	explicito && !l.sobra.some((w) => VERBO.test(w))
		? { ...soTexto('Não encontrei esse encontro na agenda.', VER_EVENTOS), incerta: true }
		: null;

export const comoProposto = (p: Pedido, e: Encontro): EncontroProposto => ({
	id: e.id,
	titulo: p.escrito(e.titulo),
	inicio: e.inicio.toISOString()
});

/** O que a pessoa faz na escala de cada encontro. */
export async function minhasFuncoes(
	p: Pedido,
	lista: readonly Encontro[]
): Promise<Map<string, MinhaFuncao[]>> {
	if (lista.length === 0) return new Map();
	const { personId } = p.actor;
	const comEla = await p.banco
		.selectDistinct({ id: escala.eventId })
		.from(escala)
		.where(
			and(
				eq(escala.personId, personId),
				ne(escala.status, 'trocada'),
				inArray(
					escala.eventId,
					lista.map((e) => e.id)
				)
			)
		);
	const ids = new Set(comEla.map((x) => x.id));
	return new Map(
		await Promise.all(
			lista
				.filter((e) => ids.has(e.id))
				.map(async ({ id, status, inicio, fim }): Promise<[string, MinhaFuncao[]]> => {
					const encontro = { id, status, startsAt: inicio, endsAt: fim };
					return [id, await minhasFuncoesNoEncontro(p.banco, personId, encontro)];
				})
		)
	);
}

// ---------------------------------------------------------------------------
// Pessoas e subgrupos
// ---------------------------------------------------------------------------

/** `id`: quem foi citado. `homonimos`: os que têm o nome, quando é mais de um. */
export type Escolhida = { id: string | null; homonimos: string[] };

/** De quem o pedido fala, só entre as pessoas que quem pede pode escolher nas telas. */
export async function quemPode({ banco, actor }: Pedido, quem: Quem | null): Promise<Escolhida> {
	const ids = !quem ? [] : quem.eu ? [actor.personId] : [...quem.ids];
	if (ids.length === 0) return { id: null, homonimos: [] };
	const achadas = await banco
		.select({ id: person.id, groupId: groupMember.groupId })
		.from(person)
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.where(
			and(
				inArray(person.id, ids),
				eq(person.teamId, actor.teamId),
				isNull(person.deletedAt),
				naoEhMaster(person.id)
			)
		);
	const servem = achadas
		.filter(({ id, groupId }) => id === actor.personId || can(actor, 'person.view', { groupId }))
		.map((x) => x.id);
	return servem.length === 1 ? { id: servem[0]!, homonimos: [] } : { id: null, homonimos: servem };
}

/** Onde a pessoa pode criar; `null` quando em lugar nenhum. */
export async function ondePode(
	{ banco, actor }: Pedido,
	permissao: Permission
): Promise<{ grupos: ItemDeLista[]; semGrupo: boolean } | null> {
	const semGrupo = can(actor, permissao);
	const dela = groupsWhere(actor, permissao);
	if (!semGrupo && dela.length === 0) return null;
	const grupos = await banco
		.select({ id: group.id, nome: group.name })
		.from(group)
		.where(
			and(
				eq(group.teamId, actor.teamId),
				isNull(group.archivedAt),
				semGrupo ? undefined : inArray(group.id, dela)
			)
		)
		.orderBy(asc(group.name));
	return semGrupo || grupos.length > 0 ? { grupos, semGrupo } : null;
}
