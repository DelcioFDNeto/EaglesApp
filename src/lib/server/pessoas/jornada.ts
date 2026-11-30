import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Database } from '../db';
import { journeyStage, personProfile, personRole, personStatusHistory, role } from '../db/schema';
import { ehLider, ehMaster } from '../lideranca/regras';
import { can, type Actor } from '../policy/policy';

/**
 * Jornada da pessoa na comunidade (seção 10 do briefing):
 * visitante → participante recorrente → membro Eagles, e os estágios que a
 * liderança acrescentar (ex.: "Participou do Outside") — Onda 3.
 *
 * Os estágios moram em `journey_stage`. Os três originais são de sistema: a
 * chave e o papel base deles não mudam, porque o acesso depende disso.
 *
 * Conselheiro e líder NÃO são estágios: são papéis de acesso (RBAC e mandato).
 * O campo `person_profile.status` ainda aceita esses valores por legado
 * (anúncios por status), mas a jornada só move entre estágios cadastrados.
 *
 * Regras:
 *   - Acesso: cada estágio diz qual papel base (`self`) dá — `visitante` ou
 *     `membro`. Nos estágios de sistema, só `membro` dá o papel de membro.
 *   - Quem muda: conselheiro (no PG da pessoa) move entre estágios comuns.
 *     Entrar ou sair de um estágio que dá acesso de membro, ou marcado como
 *     "só líderes", é dos líderes (ou Master).
 */

export const ESTAGIOS = ['visitante', 'recorrente', 'membro'] as const;
export type Estagio = (typeof ESTAGIOS)[number];
export type PapelBase = 'visitante' | 'membro';

/** Rótulos de reserva, para valores legados e telas sem a lista do banco. */
export const ROTULO_ESTAGIO: Record<string, string> = {
	visitante: 'Visitante',
	recorrente: 'Participante recorrente',
	membro: 'Membro Eagles',
	conselheiro: 'Conselheiro',
	lider: 'Líder'
};

/** Os três estágios de sistema, como a migração 0016 os semeia. */
export const ESTAGIOS_PADRAO = [
	{
		key: 'visitante',
		label: 'Visitante',
		description: 'Primeiro contato: começou a participar dos PGs.',
		position: 10,
		color: '#6B7280',
		baseRole: 'visitante',
		leaderOnly: false
	},
	{
		key: 'recorrente',
		label: 'Participante recorrente',
		description: 'Participa com frequência da vida dos Eagles.',
		position: 20,
		color: '#C08A2B',
		baseRole: 'visitante',
		leaderOnly: false
	},
	{
		key: 'membro',
		label: 'Membro Eagles',
		description: 'Entrada formal nos Eagles.',
		position: 30,
		color: '#A91825',
		baseRole: 'membro',
		leaderOnly: true
	}
] as const;

export type EstagioDef = {
	id: string;
	key: string;
	label: string;
	description: string | null;
	position: number;
	color: string;
	baseRole: PapelBase;
	leaderOnly: boolean;
	isSystem: boolean;
	archivedAt: Date | null;
};

export type MapaEstagios = ReadonlyMap<string, EstagioDef>;

/** Garante os três estágios de sistema na equipe. Idempotente. */
export async function garantirEstagiosPadrao(banco: Database, teamId: string): Promise<void> {
	await banco
		.insert(journeyStage)
		.values(ESTAGIOS_PADRAO.map((e) => ({ ...e, teamId, isSystem: true })))
		.onConflictDoNothing();
}

/** Estágios da equipe em ordem (inclui arquivados: a pessoa pode estar num). */
export async function listarEstagios(banco: Database, teamId: string): Promise<EstagioDef[]> {
	let linhas = await banco
		.select()
		.from(journeyStage)
		.where(eq(journeyStage.teamId, teamId))
		.orderBy(asc(journeyStage.position), asc(journeyStage.label));

	if (!ESTAGIOS.every((k) => linhas.some((l) => l.key === k))) {
		await garantirEstagiosPadrao(banco, teamId);
		linhas = await banco
			.select()
			.from(journeyStage)
			.where(eq(journeyStage.teamId, teamId))
			.orderBy(asc(journeyStage.position), asc(journeyStage.label));
	}

	return linhas.map((l) => ({
		id: l.id,
		key: l.key,
		label: l.label,
		description: l.description,
		position: l.position,
		color: l.color,
		baseRole: l.baseRole === 'membro' ? 'membro' : 'visitante',
		leaderOnly: l.leaderOnly,
		isSystem: l.isSystem,
		archivedAt: l.archivedAt
	}));
}

export async function mapaDeEstagios(banco: Database, teamId: string): Promise<MapaEstagios> {
	return new Map((await listarEstagios(banco, teamId)).map((e) => [e.key, e]));
}

export function rotuloEstagio(mapa: MapaEstagios, key: string | null | undefined): string {
	if (!key) return '';
	return mapa.get(key)?.label ?? ROTULO_ESTAGIO[key] ?? key;
}

/** Serialização para as telas (sem ids internos desnecessários). */
export function estagioParaApi(e: EstagioDef) {
	return {
		id: e.id,
		key: e.key,
		label: e.label,
		description: e.description,
		position: e.position,
		color: e.color,
		baseRole: e.baseRole,
		leaderOnly: e.leaderOnly,
		isSystem: e.isSystem,
		arquivado: e.archivedAt !== null
	};
}

/** O papel base (escopo `self`) que cada estágio dá. */
export function papelDoEstagio(estagio: Pick<EstagioDef, 'baseRole'> | string): PapelBase {
	if (typeof estagio === 'string') return estagio === 'membro' ? 'membro' : 'visitante';
	return estagio.baseRole;
}

/** Mexer neste estágio (entrar ou sair) exige o alcance de líder? */
function restrito(e: EstagioDef | undefined): boolean {
	// Valor desconhecido (legado `conselheiro`/`lider`) conta como membro.
	return !e || e.leaderOnly || e.baseRole === 'membro';
}

/**
 * Pode mover de `de` para `para`? `groupId` é o subgrupo atual da pessoa.
 * Estágio arquivado não recebe ninguém.
 */
export function podeMudarEstagio(
	actor: Actor,
	de: string,
	para: string,
	groupId: string | null,
	mapa: MapaEstagios
): boolean {
	const destino = mapa.get(para);
	if (!destino || destino.archivedAt) return false;
	if (restrito(mapa.get(de)) || restrito(destino)) {
		return can(actor, 'person.update') && (ehLider(actor) || ehMaster(actor));
	}
	return can(actor, 'person.update', { groupId });
}

/** Para mensagens de erro: a mudança é das que só líderes fazem? */
export function mudancaRestrita(de: string, para: string, mapa: MapaEstagios): boolean {
	return restrito(mapa.get(de)) || restrito(mapa.get(para));
}

/**
 * Aplica a mudança de estágio, numa transação já aberta: perfil, histórico e
 * papel base. Os papéis de escopo `group` e `global` (conselheiro, líder,
 * personalizados) não são tocados.
 */
export async function aplicarEstagio(
	tx: Database,
	args: {
		teamId: string;
		personId: string;
		de: string | null;
		para: string;
		/** Papel base que o estágio de destino dá. */
		papelBase: PapelBase;
		motivo: string | null;
		porPersonId: string;
		groupId: string | null;
	}
): Promise<{ papelAntes: string[]; papelDepois: PapelBase }> {
	const agora = new Date();

	const [perfil] = await tx
		.select({ id: personProfile.id, joinedAt: personProfile.joinedAt })
		.from(personProfile)
		.where(eq(personProfile.personId, args.personId))
		.limit(1);

	// "Data de entrada" nos Eagles: a primeira vez que ganha acesso de membro.
	const entrada = args.papelBase === 'membro' && !perfil?.joinedAt ? { joinedAt: agora } : {};

	if (perfil) {
		await tx
			.update(personProfile)
			.set({ status: args.para, updatedAt: agora, ...entrada })
			.where(eq(personProfile.id, perfil.id));
	} else {
		await tx
			.insert(personProfile)
			.values({ personId: args.personId, status: args.para, ...entrada });
	}

	await tx.insert(personStatusHistory).values({
		personId: args.personId,
		fromStatus: args.de,
		toStatus: args.para,
		reason: args.motivo,
		changedByPersonId: args.porPersonId,
		groupId: args.groupId,
		occurredAt: agora
	});

	// Papel base: troca `visitante` ↔ `membro` no escopo self.
	const papeisBase = await tx
		.select({ id: role.id, key: role.key })
		.from(role)
		.where(and(eq(role.teamId, args.teamId), inArray(role.key, ['visitante', 'membro'])));
	const idDe = new Map(papeisBase.map((r) => [r.key, r.id]));
	const desejado = args.papelBase;
	const idDesejado = idDe.get(desejado);
	if (!idDesejado) throw new Error(`papel base "${desejado}" não existe na equipe`);

	const atuais = await tx
		.select({ id: personRole.id, roleId: personRole.roleId })
		.from(personRole)
		.where(
			and(
				eq(personRole.personId, args.personId),
				eq(personRole.scopeType, 'self'),
				inArray(
					personRole.roleId,
					papeisBase.map((r) => r.id)
				)
			)
		);

	const papelAntes = atuais.map((a) => papeisBase.find((r) => r.id === a.roleId)?.key ?? a.roleId);
	const sobrando = atuais.filter((a) => a.roleId !== idDesejado).map((a) => a.id);
	if (sobrando.length > 0) {
		await tx.delete(personRole).where(inArray(personRole.id, sobrando));
	}
	if (!atuais.some((a) => a.roleId === idDesejado)) {
		await tx.insert(personRole).values({
			personId: args.personId,
			roleId: idDesejado,
			scopeType: 'self',
			scopeId: null,
			grantedByPersonId: args.porPersonId
		});
	}

	return { papelAntes, papelDepois: desejado };
}
