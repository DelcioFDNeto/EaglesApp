/**
 * Quem vale a pena procurar: o visitante que voltou e quem parou de vir. Uma regra só, para o aviso
 * do dia, a lista em Frequência, o Asa e as Análises.
 */
import { and, asc, eq, gt, inArray, isNull, max, ne, or, sql } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	event,
	featureFlag,
	groupMember,
	notification,
	person,
	personProfile,
	personRole,
	presence,
	role,
	userAccount
} from '$server/db/schema';
import { carregarPublicos } from '$server/eventos/publico';
import { dataLocal } from '$server/eventos/recorrencia';
import { naoEhMaster } from '$server/lideranca/regras';
import {
	intervaloDoDiaSaoPaulo,
	notificarPessoa,
	pessoasComPermissao
} from '$server/notificacoes/motor';
import { nascimentoQueVale } from '$server/pessoas/nascimento';
import type { Permission } from '$server/policy/permissions';
import { can, type Actor } from '$server/policy/policy';
import type { ParaProcurar, Sinal } from '$shared/acompanhamento';
import { carregarDados, indexar, VEIO, type EventoF } from './frequencia';

const JANELA_MS = 60 * 86_400_000;
/** A quantos encontros o visitante precisa ter vindo. */
const VISITAS = 3;
/** Quantos encontros com chamada a pessoa precisa ter perdido: com menos, a falta não diz nada. */
const CHAMADAS = 3;
/** Quem acompanha, e não quem é acompanhado: pelo papel ou, em cadastro antigo, pelo estágio. */
const QUEM_CUIDA = ['conselheiro', 'lider'];

export type Acompanhada = {
	id: string;
	nome: string;
	nascimento: string | null;
	grupoId: string | null;
	/** A quantos encontros veio nos últimos 60 dias. */
	vezes: number;
	/** Quantos encontros com chamada, no mesmo período, eram para ela. */
	chamadas: number;
	sinal: Sinal | null;
	/** Não veio, mas o cadastro é recente ou houve poucas chamadas: é cedo para dizer que sumiu. */
	cedo: boolean;
	/** O último aviso dado sobre ela. */
	aviso: Sinal | null;
};

/** Pelo estágio na jornada e por quantas vezes a pessoa veio em 60 dias. */
export function sinalDe(status: string, vezes: number): Sinal | null {
	if (status === 'visitante') return vezes >= VISITAS ? 'visitante_pronto' : null;
	return vezes === 0 && !QUEM_CUIDA.includes(status) ? 'afastamento' : null;
}

/** A equipe inteira, com o sinal de cada um nos 60 dias até `ate`. */
export async function acompanhar(
	banco: Database,
	teamId: string,
	ate: Date = new Date()
): Promise<Acompanhada[]> {
	const de = new Date(+ate - JANELA_MS);
	const [pessoas, cuidam, dados] = await Promise.all([
		banco
			.select({
				id: person.id,
				nome: person.fullName,
				nascimento: nascimentoQueVale,
				desde: person.createdAt,
				status: personProfile.status,
				aviso: personProfile.avisoAcompanhamento,
				grupoId: groupMember.groupId
			})
			.from(person)
			.leftJoin(personProfile, eq(personProfile.personId, person.id))
			.leftJoin(groupMember, eq(groupMember.personId, person.id))
			.leftJoin(userAccount, eq(userAccount.personId, person.id))
			.where(
				and(
					eq(person.teamId, teamId),
					isNull(person.deletedAt),
					isNull(userAccount.disabledAt),
					naoEhMaster(person.id)
				)
			)
			.orderBy(asc(person.fullName)),
		banco
			.select({ personId: personRole.personId })
			.from(personRole)
			.innerJoin(role, eq(role.id, personRole.roleId))
			.where(
				and(
					eq(role.teamId, teamId),
					inArray(role.key, QUEM_CUIDA),
					or(isNull(personRole.expiresAt), gt(personRole.expiresAt, ate))
				)
			),
		carregarDados(banco, teamId, { de, ate })
	]);

	const indice = indexar(dados);
	const comChamada = dados.eventos.filter((e) => indice.chamadaFeita(e.id));
	const publicos = await carregarPublicos(banco, comChamada);
	const eraPara = (e: EventoF, personId: string) => {
		const { scope, groupIds, personIds } = publicos.get(e.id)!;
		if (scope === 'people') return personIds.includes(personId);
		const grupo = indice.grupoNaData(personId, e.inicio);
		if (scope === 'groups') return grupo !== null && groupIds.includes(grupo);
		return e.groupId === null || e.groupId === grupo;
	};
	const quemCuida = new Set(cuidam.map((c) => c.personId));

	return pessoas.map(({ desde, status, ...p }) => {
		const vezes = comChamada.filter((e) => indice.veio(e.id, p.id)).length;
		const chamadas = comChamada.filter((e) => eraPara(e, p.id)).length;
		const sinal = quemCuida.has(p.id) ? null : sinalDe(status ?? 'visitante', vezes);
		const cedo = sinal === 'afastamento' && (+desde > +de || chamadas < CHAMADAS);
		return { ...p, vezes, chamadas, sinal: cedo ? null : sinal, cedo };
	});
}

/** De quem o ator cuida, sem ele mesmo. */
export const noAlcance = (actor: Actor, permissao: Permission, pessoas: Acompanhada[]) =>
	pessoas.filter((p) => p.id !== actor.personId && can(actor, permissao, { groupId: p.grupoId }));

/** "Vale procurar", em Frequência: visitantes primeiro, em ordem alfabética. Não é ranking. */
export async function paraProcurar(banco: Database, actor: Actor): Promise<ParaProcurar[]> {
	const pessoas = noAlcance(actor, 'attendance.report', await acompanhar(banco, actor.teamId));
	const comSinal = pessoas.flatMap((p) => (p.sinal ? [{ ...p, sinal: p.sinal }] : []));
	if (comSinal.length === 0) return [];

	const ultimas = await banco
		.select({ personId: presence.personId, em: max(event.startsAt) })
		.from(presence)
		.innerJoin(event, eq(event.id, presence.eventId))
		.where(
			and(
				inArray(
					presence.personId,
					comSinal.map((p) => p.id)
				),
				inArray(presence.status, [...VEIO]),
				ne(event.status, 'cancelled')
			)
		)
		.groupBy(presence.personId);
	const ultima = new Map(ultimas.map((u) => [u.personId, u.em]));

	const ehVisitante = (p: { sinal: Sinal }) => Number(p.sinal === 'visitante_pronto');
	return comSinal
		.sort((a, b) => ehVisitante(b) - ehVisitante(a) || a.nome.localeCompare(b.nome, 'pt-BR'))
		.map(({ id, nome, sinal, vezes }) => ({
			id,
			nome,
			sinal,
			vezes,
			ultima: ultima.get(id)?.toISOString() ?? null
		}));
}

function textoDoAviso(pessoas: Acompanhada[]): string {
	const contar = (sinal: Sinal, um: string, varios: string) => {
		const n = pessoas.filter((p) => p.sinal === sinal).length;
		return n === 0 ? [] : [`${n} ${n === 1 ? um : varios}`];
	};
	const partes = [
		...contar(
			'visitante_pronto',
			`visitante chegou a ${VISITAS} encontros em 60 dias`,
			`visitantes chegaram a ${VISITAS} encontros em 60 dias`
		),
		...contar(
			'afastamento',
			'pessoa completou 60 dias sem vir',
			'pessoas completaram 60 dias sem vir'
		)
	];
	return `${partes.join(', e ')}. Toque para ver quem ${pessoas.length === 1 ? 'é' : 'são'}.`;
}

/**
 * O aviso do dia a quem vê a frequência: só quantos são novos, porque ele aparece na tela bloqueada
 * (C-16). Vale o que estava registrado até ontem, um por equipe por dia, e cada pessoa entra uma vez.
 */
export async function avisarQuemProcurar(
	banco: Database,
	agora: Date = new Date()
): Promise<number> {
	const { inicio: hoje } = intervaloDoDiaSaoPaulo(agora);
	const dedupeKey = `acompanhamento:${dataLocal(agora)}`;
	const equipes = await banco
		.select({ teamId: featureFlag.teamId })
		.from(featureFlag)
		.where(and(eq(featureFlag.key, 'notificacoes_ativas'), eq(featureFlag.enabled, true)));

	let total = 0;
	for (const { teamId } of equipes) {
		const [jaAvisou] = await banco
			.select({ id: notification.id })
			.from(notification)
			.where(and(eq(notification.teamId, teamId), eq(notification.dedupeKey, dedupeKey)))
			.limit(1);
		if (jaAvisou) continue;

		const pessoas = await acompanhar(banco, teamId, hoje);
		await esquecerQuemMudou(banco, pessoas);
		const novas = pessoas.filter((p) => p.sinal && p.sinal !== p.aviso);

		// Cada um recebe a conta de quem acompanha: a equipe toda ou o seu subgrupo.
		const porGrupo = new Map<string | null, Set<string>>();
		const porQuemCuida = new Map<string, Acompanhada[]>();
		for (const p of novas) {
			let cuidam = porGrupo.get(p.grupoId);
			if (!cuidam) {
				cuidam = await pessoasComPermissao(
					banco,
					{ teamId, permissoes: ['attendance.report'], groupId: p.grupoId },
					agora
				);
				porGrupo.set(p.grupoId, cuidam);
			}
			for (const id of cuidam) {
				if (id !== p.id) porQuemCuida.set(id, [...(porQuemCuida.get(id) ?? []), p]);
			}
		}

		const avisadas = new Set<Acompanhada>();
		for (const [personId, delas] of porQuemCuida) {
			const { criada } = await notificarPessoa(banco, {
				teamId,
				personId,
				kind: 'sistema',
				title: 'Vale procurar',
				body: textoDoAviso(delas),
				href: '/frequencia',
				dedupeKey,
				skipWhatsapp: true,
				flagJaVerificada: true,
				agora
			});
			if (!criada) continue;
			total++;
			for (const p of delas) avisadas.add(p);
		}
		await lembrar(banco, [...avisadas]);
	}
	return total;
}

/** Quem sumiu e veio, ou voltava e deixou de vir, pode entrar no aviso outra vez. */
async function esquecerQuemMudou(banco: Database, pessoas: Acompanhada[]): Promise<void> {
	const ids = pessoas
		.filter((p) => p.aviso === (p.vezes > 0 ? 'afastamento' : 'visitante_pronto'))
		.map((p) => p.id);
	if (ids.length === 0) return;
	await banco
		.update(personProfile)
		.set({ avisoAcompanhamento: null })
		.where(inArray(personProfile.personId, ids));
}

async function lembrar(banco: Database, pessoas: Acompanhada[]): Promise<void> {
	if (pessoas.length === 0) return;
	await banco
		.insert(personProfile)
		.values(pessoas.map((p) => ({ personId: p.id, avisoAcompanhamento: p.sinal })))
		.onConflictDoUpdate({
			target: personProfile.personId,
			set: { avisoAcompanhamento: sql`excluded.aviso_acompanhamento` }
		});
}
