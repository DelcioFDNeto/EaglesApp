import { and, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { Database } from '../db';
import { auditLog, person, userAccount } from '../db/schema';
import { naoEhMaster } from '../lideranca/regras';
import { encerrarAcessos } from '../contas/suporte';
import { moverPessoa } from '../grupos/transferencia';
import type { Alvo } from './alvo';

/**
 * Remover e restaurar uma pessoa do cadastro.
 *
 * A remoção é LÓGICA (`person.deleted_at`): presença, financeiro, escalas e
 * auditoria apontam para a pessoa, e apagar a linha quebraria o histórico de
 * todo mundo. O efeito para a equipe é o de sumir: listas, escalas, análises
 * e o login já ignoram quem tem `deleted_at`.
 *
 * O que a remoção faz, numa transação só:
 *   - marca `deleted_at`;
 *   - desativa a conta e derruba sessões, convites e links de senha;
 *   - tira a pessoa do subgrupo, com registro no histórico (as telas de
 *     subgrupo não filtram por `deleted_at`, e o lugar dela fica livre).
 *
 * Os papéis NÃO são apagados: sem login, não valem nada, e assim restaurar
 * devolve a pessoa como estava. Líder não é removido por aqui: o mandato
 * se encerra antes, em Liderança.
 */

export async function removerPessoa(
	banco: Database,
	args: { alvo: Alvo; atorId: string; teamId: string; motivo: string | null }
): Promise<{ acessoEstavaAtivo: boolean; saiuDoGrupo: string | null }> {
	const agora = new Date();
	const { alvo } = args;

	return banco.transaction(async (tx) => {
		await tx
			.update(person)
			.set({ deletedAt: agora, updatedAt: agora })
			.where(and(eq(person.id, alvo.id), isNull(person.deletedAt)));

		const [conta] = await tx
			.select({ id: userAccount.id, desativadaEm: userAccount.disabledAt })
			.from(userAccount)
			.where(eq(userAccount.personId, alvo.id))
			.limit(1);

		const acessoEstavaAtivo = Boolean(conta && !conta.desativadaEm);
		if (conta && !conta.desativadaEm) {
			await tx
				.update(userAccount)
				.set({ disabledAt: agora, updatedAt: agora })
				.where(eq(userAccount.id, conta.id));
		}
		await encerrarAcessos(tx, { personId: alvo.id, contaId: conta?.id ?? null });

		let saiuDoGrupo: string | null = null;
		if (alvo.groupId) {
			await moverPessoa(tx, {
				teamId: args.teamId,
				personId: alvo.id,
				de: alvo.groupId,
				para: null,
				motivo: args.motivo ? `Removida do cadastro: ${args.motivo}` : 'Removida do cadastro',
				origem: 'manual',
				porPersonId: args.atorId
			});
			saiuDoGrupo = alvo.grupoNome;
		}

		return { acessoEstavaAtivo, saiuDoGrupo };
	});
}

export type PessoaRemovida = {
	id: string;
	nome: string;
	removidaEm: Date;
	removidaPor: string | null;
	motivo: string | null;
	temConta: boolean;
};

/** Pessoas removidas da equipe, da mais recente para a mais antiga. */
export async function listarRemovidas(banco: Database, teamId: string): Promise<PessoaRemovida[]> {
	const linhas = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			removidaEm: person.deletedAt,
			contaId: userAccount.id
		})
		.from(person)
		.leftJoin(userAccount, eq(userAccount.personId, person.id))
		.where(and(eq(person.teamId, teamId), isNotNull(person.deletedAt), naoEhMaster(person.id)))
		.orderBy(desc(person.deletedAt))
		.limit(200);

	const ids = linhas.map((l) => l.id);
	const registros =
		ids.length === 0
			? []
			: await banco
					.select({
						entityId: auditLog.entityId,
						atorId: auditLog.actorPersonId,
						after: auditLog.after,
						at: auditLog.at
					})
					.from(auditLog)
					.where(
						and(
							eq(auditLog.entity, 'person'),
							eq(auditLog.action, 'person.removida'),
							inArray(auditLog.entityId, ids)
						)
					)
					.orderBy(desc(auditLog.at));

	// Só o registro mais recente de cada pessoa (pode ter sido removida, restaurada e removida de novo).
	const ultimo = new Map<string, (typeof registros)[number]>();
	for (const r of registros) {
		if (r.entityId && !ultimo.has(r.entityId)) ultimo.set(r.entityId, r);
	}

	const atores = [
		...new Set([...ultimo.values()].map((r) => r.atorId).filter((x): x is string => !!x))
	];
	const nomes = new Map(
		atores.length === 0
			? []
			: (
					await banco
						.select({ id: person.id, nome: person.fullName })
						.from(person)
						.where(and(inArray(person.id, atores), naoEhMaster(person.id)))
				).map((p) => [p.id, p.nome])
	);

	return linhas.map((l) => {
		const reg = ultimo.get(l.id);
		const motivo =
			reg?.after && typeof reg.after === 'object' && 'motivo' in reg.after
				? ((reg.after as { motivo?: string | null }).motivo ?? null)
				: null;
		return {
			id: l.id,
			nome: l.nome,
			removidaEm: l.removidaEm!,
			removidaPor: reg?.atorId ? (nomes.get(reg.atorId) ?? 'Suporte') : null,
			motivo,
			temConta: l.contaId !== null
		};
	});
}

/** Pessoa removida da equipe (o Master nunca aparece). */
export async function carregarRemovida(banco: Database, teamId: string, personId: string) {
	const [p] = await banco
		.select({ id: person.id, nome: person.fullName })
		.from(person)
		.where(
			and(
				eq(person.id, personId),
				eq(person.teamId, teamId),
				isNotNull(person.deletedAt),
				naoEhMaster(person.id)
			)
		)
		.limit(1);
	return p ?? null;
}

/**
 * Devolve a pessoa ao cadastro. O subgrupo não volta sozinho (o lugar pode
 * ter mudado); o acesso volta se `reativarAcesso`.
 */
export async function restaurarPessoa(
	banco: Database,
	args: { personId: string; reativarAcesso: boolean }
): Promise<{ acessoReativado: boolean }> {
	const agora = new Date();
	return banco.transaction(async (tx) => {
		await tx
			.update(person)
			.set({ deletedAt: null, updatedAt: agora })
			.where(eq(person.id, args.personId));

		let acessoReativado = false;
		if (args.reativarAcesso) {
			const reativadas = await tx
				.update(userAccount)
				.set({ disabledAt: null, failedAttempts: 0, lockedUntil: null, updatedAt: agora })
				.where(and(eq(userAccount.personId, args.personId), isNotNull(userAccount.disabledAt)))
				.returning({ id: userAccount.id });
			acessoReativado = reativadas.length > 0;
		}
		return { acessoReativado };
	});
}
