import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Database } from '../db';
import {
	auditLog,
	conquista,
	customFieldValue,
	emblemaPessoa,
	escala,
	eventAudience,
	fileAsset,
	filaEnvio,
	groupMember,
	invite,
	mandatoLider,
	notification,
	notificationPreference,
	person,
	personAttribute,
	personProfile,
	personRole,
	pushSubscription,
	role,
	senhaReset,
	userAccount
} from '../db/schema';
import { erroDoBanco } from '../db/erro';
import { naoEhMaster } from '../lideranca/regras';
import { PAPEL_LIDER, PAPEL_MASTER } from '../policy/roles';
import { encerrarPedidoDeSenha } from '../contas/recuperacao';
import { encerrarAcessos } from '../contas/suporte';
import { moverPessoa } from '../grupos/transferencia';
import type { Alvo } from './alvo';
import { NOME_CADASTRO_ANONIMIZADO, apagarCopias } from './copias';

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
		await encerrarPedidoDeSenha(tx, { teamId: args.teamId, personId: alvo.id });
		await tx.delete(filaEnvio).where(eq(filaEnvio.personId, alvo.id));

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
		.where(
			and(
				eq(person.teamId, teamId),
				isNotNull(person.deletedAt),
				isNull(person.anonymizedAt),
				naoEhMaster(person.id)
			)
		)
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

/** Pessoa removida (e não anonimizada) da equipe (o Master nunca aparece). */
export async function carregarRemovida(banco: Database, teamId: string, personId: string) {
	const [p] = await banco
		.select({ id: person.id, nome: person.fullName })
		.from(person)
		.where(
			and(
				eq(person.id, personId),
				eq(person.teamId, teamId),
				isNotNull(person.deletedAt),
				isNull(person.anonymizedAt),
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

export type AlvoExclusaoPermanente = {
	id: string;
	nome: string;
	removida: boolean;
	topo: boolean;
};

/**
 * Carrega uma pessoa da equipe (ativa ou já removida) para exclusão permanente.
 * O Master nunca é retornado.
 */
export async function carregarPessoaParaExclusaoPermanente(
	banco: Database,
	teamId: string,
	personId: string
): Promise<AlvoExclusaoPermanente | null> {
	const [p] = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			deletedAt: person.deletedAt
		})
		.from(person)
		.where(
			and(
				eq(person.id, personId),
				eq(person.teamId, teamId),
				isNull(person.anonymizedAt),
				naoEhMaster(person.id)
			)
		)
		.limit(1);
	if (!p) return null;

	const [papeisTopo, mandatoAberto] = await Promise.all([
		banco
			.select({ chave: role.key })
			.from(personRole)
			.innerJoin(role, eq(role.id, personRole.roleId))
			.where(and(eq(personRole.personId, p.id), inArray(role.key, [PAPEL_LIDER, PAPEL_MASTER])))
			.limit(1),
		banco
			.select({ id: mandatoLider.id })
			.from(mandatoLider)
			.where(
				and(
					eq(mandatoLider.teamId, teamId),
					eq(mandatoLider.personId, p.id),
					isNull(mandatoLider.encerradoEm)
				)
			)
			.limit(1)
	]);

	return {
		id: p.id,
		nome: p.nome,
		removida: p.deletedAt !== null,
		topo: papeisTopo.length > 0 || mandatoAberto.length > 0
	};
}

/**
 * Confere se a pessoa possui vínculos históricos que impedem a exclusão física
 * sem quebrar o livro-caixa (RN-21), a auditoria imutável (RN-28) ou registros
 * operacionais de terceiros.
 */
export async function verificarImpedimentosExclusaoPermanente(
	banco: Database,
	personId: string
): Promise<string[]> {
	const res = await banco.execute(sql`
		select
			(
				exists (select 1 from "finance_transaction" where "person_id" = ${personId} or "responsible_person_id" = ${personId} or "approved_by_person_id" = ${personId})
				or exists (select 1 from "finance_approval" where "decided_by_person_id" = ${personId})
			) as "financeiro",
			exists (select 1 from "audit_log" where "actor_person_id" = ${personId}) as "auditoria",
			exists (
				select 1 from "mandato_lider"
				where "nomeado_por_person_id" = ${personId} or "encerrado_por_person_id" = ${personId}
			) as "lideranca",
			(
				exists (select 1 from "event" where "responsible_person_id" = ${personId} or "cancelled_by_person_id" = ${personId})
				or exists (select 1 from "event_series" where "created_by_person_id" = ${personId})
				or exists (select 1 from "event_checkin" where "created_by_person_id" = ${personId})
				or exists (select 1 from "event_attachment" where "uploaded_by_person_id" = ${personId})
				or exists (select 1 from "presence" where "registered_by_person_id" = ${personId})
				or exists (select 1 from "rsvp_history" where "answered_by_person_id" = ${personId})
				or exists (select 1 from "escala" where "substituido_por_person_id" = ${personId} or "confirmado_por_person_id" = ${personId})
				or exists (select 1 from "escala_historico" where "pessoa_alvo_id" = ${personId} or "alterado_por_person_id" = ${personId})
				or exists (select 1 from "tarefa" where "criado_por_person_id" = ${personId})
			) as "operacional",
			(
				exists (select 1 from "announcement" where "author_person_id" = ${personId})
				or exists (select 1 from "message_template" where "created_by_person_id" = ${personId})
				or exists (select 1 from "file_asset" where "uploaded_by_person_id" = ${personId})
				or exists (select 1 from "consent" where "collected_by_person_id" = ${personId})
				or exists (select 1 from "group" where "created_by_person_id" = ${personId} or "archived_by_person_id" = ${personId})
				or exists (select 1 from "group_member_history" where "changed_by_person_id" = ${personId})
				or exists (select 1 from "draft_session" where "created_by_person_id" = ${personId})
				or exists (select 1 from "ai_suggestion" where "requested_by_person_id" = ${personId} or "decided_by_person_id" = ${personId})
				or exists (select 1 from "ai_interaction_log" where "actor_person_id" = ${personId})
				or exists (select 1 from "invite" where "created_by_person_id" = ${personId})
				or exists (select 1 from "person_role" where "granted_by_person_id" = ${personId})
				or exists (select 1 from "person_status_history" where "changed_by_person_id" = ${personId})
				or exists (select 1 from "setting" where "updated_by_person_id" = ${personId})
				or exists (select 1 from "feature_flag" where "updated_by_person_id" = ${personId})
			) as "administrativo",
			exists (select 1 from "award_entry_member" where "person_id" = ${personId}) as "hall"
	`);

	const linha = (
		Array.isArray(res) ? res[0] : (res as { rows?: Record<string, unknown>[] }).rows?.[0]
	) as Record<string, unknown> | undefined;
	const impedimentos: string[] = [];
	if (linha?.financeiro) impedimentos.push('histórico financeiro (movimentações ou aprovações)');
	if (linha?.auditoria)
		impedimentos.push('registros na auditoria (logins ou ações feitas pela pessoa)');
	if (linha?.lideranca) impedimentos.push('histórico de mandatos de liderança');
	if (linha?.operacional) impedimentos.push('histórico de eventos, chamadas, escalas ou tarefas');
	if (linha?.administrativo) {
		impedimentos.push('registros administrativos ou operacionais criados pela pessoa');
	}
	if (linha?.hall) impedimentos.push('indicações no Eagles Awards');
	return impedimentos;
}

export type ResultadoExclusaoPermanente =
	{ ok: true } | { ok: false; codigo: 'possui_historico'; impedimentos: string[]; erro: string };

/**
 * Exclui definitivamente o cadastro da pessoa do banco quando não há histórico
 * financeiro, de auditoria nem vínculos operacionais de autoria.
 */
export async function excluirPessoaPermanentemente(
	banco: Database,
	args: { personId: string; teamId: string }
): Promise<ResultadoExclusaoPermanente> {
	const impedimentos = await verificarImpedimentosExclusaoPermanente(banco, args.personId);
	if (impedimentos.length > 0) {
		return {
			ok: false,
			codigo: 'possui_historico',
			impedimentos,
			erro: `Não é possível excluir permanentemente porque esta pessoa possui ${impedimentos.join('; ')}. Use a remoção reversível para mantê-la fora das listas sem quebrar o histórico.`
		};
	}

	try {
		await banco.transaction(async (tx) => {
			// As cópias saem antes do cadastro, e `apagarCopias` pede a marca de anonimizado.
			await tx
				.update(person)
				.set({ anonymizedAt: new Date() })
				.where(and(eq(person.id, args.personId), eq(person.teamId, args.teamId)));
			await apagarCopias(tx, args.personId);
			await encerrarPedidoDeSenha(tx, args);

			// Remove fotos de perfil órfãs desta pessoa (sem tocar em comprovantes/anexos/consentimentos).
			await tx
				.delete(fileAsset)
				.where(
					and(
						eq(fileAsset.teamId, args.teamId),
						eq(fileAsset.ownerPersonId, args.personId),
						eq(fileAsset.scope, 'perfil_foto')
					)
				);

			// As demais tabelas próprias da pessoa (conta, sessões, perfil, papéis,
			// presença, convites, etc.) são removidas via ON DELETE CASCADE.
			await tx
				.delete(person)
				.where(and(eq(person.id, args.personId), eq(person.teamId, args.teamId)));
		});
		return { ok: true };
	} catch (erro) {
		if (erroDoBanco(erro)?.codigo === '23503') {
			return {
				ok: false,
				codigo: 'possui_historico',
				impedimentos: ['registros vinculados no banco'],
				erro: 'Não é possível excluir permanentemente porque esta pessoa possui registros vinculados no histórico. Use a remoção reversível ou anonimize definitivamente.'
			};
		}
		throw erro;
	}
}

/**
 * Anonimização definitiva (LGPD): mantém apenas a linha anônima em `person`
 * para preservar integridade referencial de financeiro (RN-21) e auditoria
 * (RN-28), apagando conta de login (libera e-mail e telefone para reuso),
 * perfil, fotos, atributos, campos extras, conquistas, emblemas, papéis, notificações, os
 * motivos que a pessoa deu para não poder na escala e as cópias do nome em outros
 * registros, e tirando a pessoa de "Pessoas removidas". Irreversível.
 */
export async function anonimizarPessoaDefinitivamente(
	banco: Database,
	args: { personId: string; teamId: string; atorId: string; motivo: string | null }
): Promise<{ liberouContato: boolean }> {
	const agora = new Date();
	return banco.transaction(async (tx) => {
		const [atual] = await tx
			.select({ deletedAt: person.deletedAt })
			.from(person)
			.where(and(eq(person.id, args.personId), eq(person.teamId, args.teamId)))
			.limit(1);

		const [conta] = await tx
			.select({ id: userAccount.id, email: userAccount.email, phone: userAccount.phone })
			.from(userAccount)
			.where(eq(userAccount.personId, args.personId))
			.limit(1);

		const [membroGrupo] = await tx
			.select({ groupId: groupMember.groupId })
			.from(groupMember)
			.where(eq(groupMember.personId, args.personId))
			.limit(1);

		await encerrarAcessos(tx, { personId: args.personId, contaId: conta?.id ?? null });
		await encerrarPedidoDeSenha(tx, args);

		if (membroGrupo) {
			await moverPessoa(tx, {
				teamId: args.teamId,
				personId: args.personId,
				de: membroGrupo.groupId,
				para: null,
				motivo: args.motivo
					? `Cadastro anonimizado: ${args.motivo}`
					: 'Cadastro anonimizado definitivamente',
				origem: 'manual',
				porPersonId: args.atorId
			});
		}

		await tx
			.update(person)
			.set({
				fullName: NOME_CADASTRO_ANONIMIZADO,
				birthDate: null,
				notes: null,
				deletedAt: atual?.deletedAt ?? agora,
				anonymizedAt: agora,
				updatedAt: agora
			})
			.where(and(eq(person.id, args.personId), eq(person.teamId, args.teamId)));
		await apagarCopias(tx, args.personId);

		// Apaga dados pessoais e credenciais (libera e-mail e telefone para reuso).
		await tx.delete(userAccount).where(eq(userAccount.personId, args.personId));
		await tx.delete(personProfile).where(eq(personProfile.personId, args.personId));
		await tx
			.delete(fileAsset)
			.where(
				and(
					eq(fileAsset.teamId, args.teamId),
					eq(fileAsset.ownerPersonId, args.personId),
					eq(fileAsset.scope, 'perfil_foto')
				)
			);
		await tx.delete(personAttribute).where(eq(personAttribute.personId, args.personId));
		await tx.delete(customFieldValue).where(eq(customFieldValue.personId, args.personId));
		await tx.delete(conquista).where(eq(conquista.personId, args.personId));
		await tx.delete(emblemaPessoa).where(eq(emblemaPessoa.personId, args.personId));
		await tx.delete(personRole).where(eq(personRole.personId, args.personId));
		await tx.delete(invite).where(eq(invite.personId, args.personId));
		await tx.delete(senhaReset).where(eq(senhaReset.personId, args.personId));
		await tx.delete(notification).where(eq(notification.personId, args.personId));
		await tx.delete(filaEnvio).where(eq(filaEnvio.personId, args.personId));
		await tx.delete(pushSubscription).where(eq(pushSubscription.personId, args.personId));
		await tx
			.delete(notificationPreference)
			.where(eq(notificationPreference.personId, args.personId));
		await tx.delete(eventAudience).where(eq(eventAudience.personId, args.personId));
		await tx.update(escala).set({ motivoResposta: null }).where(eq(escala.personId, args.personId));

		return { liberouContato: Boolean(conta?.email || conta?.phone) };
	});
}
