import { and, eq, inArray, isNotNull, isNull, like, or, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { tirarPedidosDaPessoa } from '../cadastro/pedidos';
import type { Database } from '../db';
import {
	aiSuggestion,
	auditLog,
	cadastroRecebido,
	draftSession,
	fileAsset,
	filaEnvio,
	liderHall,
	notification,
	person
} from '../db/schema';

/**
 * Cópias do nome e do contato que o app guarda fora do cadastro, e o retrato no Hall dos
 * Líderes. Na exclusão definitiva (LGPD) eles também saem. Texto escrito à mão em outros
 * lugares (motivos, avisos, tarefas) não muda.
 */

export const NOME_CADASTRO_ANONIMIZADO = 'Cadastro excluído';

/**
 * Chamar com `person.anonymizedAt` já preenchido, porque a auditoria só perde o nome de quem
 * não tem mais cadastro (migração 0028), e antes de apagar a conta e o perfil.
 */
export async function apagarCopias(tx: Database, personId: string): Promise<void> {
	await tx
		.update(cadastroRecebido)
		.set({ nome: NOME_CADASTRO_ANONIMIZADO })
		.where(
			or(
				eq(cadastroRecebido.personId, personId),
				// Ficha aprovada sem pessoa é de quem já saiu do banco.
				and(eq(cadastroRecebido.status, 'aprovado'), isNull(cadastroRecebido.personId))
			)
		);

	await tirarPedidosDaPessoa(tx, personId);

	// Avisos de aniversário: os que os colegas receberam e os que ainda não saíram.
	const aniversario = `aniversario:%:${personId}`;
	await tx.delete(notification).where(like(notification.dedupeKey, aniversario));
	await tx.delete(filaEnvio).where(like(filaEnvio.referencia, aniversario));

	const cita = (json: PgColumn) => like(sql`${json}::text`, `%${personId}%`);
	const drafts = await tx.select().from(draftSession).where(cita(draftSession.teams));
	for (const { id, teams } of drafts) {
		await tx
			.update(draftSession)
			.set({ teams: semAPessoa(teams, personId) })
			.where(eq(draftSession.id, id));
	}
	const sugestoes = await tx.select().from(aiSuggestion).where(cita(aiSuggestion.output));
	for (const { id, output } of sugestoes) {
		await tx
			.update(aiSuggestion)
			.set({ output: semAPessoa(output, personId) })
			.where(eq(aiSuggestion.id, id));
	}

	// O retrato do Hall dos Líderes sai inteiro: a frase e a história falam da pessoa (HL-09).
	const retratos = await tx
		.delete(liderHall)
		.where(eq(liderHall.personId, personId))
		.returning({ fotoId: liderHall.fotoFileId });
	const fotos = retratos.flatMap((r) => r.fotoId ?? []);
	if (fotos.length > 0) await tx.delete(fileAsset).where(inArray(fileAsset.id, fotos));

	// Por último: é pelo nome na auditoria que `apagarCopiasAntigas` acha o que falta.
	await tx
		.update(auditLog)
		.set({ before: sql`${auditLog.before} - 'nome'`, after: sql`${auditLog.after} - 'nome'` })
		.where(and(eq(auditLog.entity, 'person'), eq(auditLog.entityId, personId)));
}

/** O mesmo JSON, sem os itens de lista que são da pessoa (membro de um time, sinal da IA). */
function semAPessoa(valor: unknown, personId: string): unknown {
	if (Array.isArray(valor)) {
		return valor
			.filter((item) => item?.personId !== personId)
			.map((item) => semAPessoa(item, personId));
	}
	if (valor === null || typeof valor !== 'object') return valor;
	return Object.fromEntries(
		Object.entries(valor).map(([chave, item]) => [chave, semAPessoa(item, personId)])
	);
}

/** Faz o mesmo por quem foi excluído quando o app ainda deixava as cópias. */
export async function apagarCopiasAntigas(banco: Database): Promise<number> {
	const excluidas = await banco
		.selectDistinct({ id: auditLog.entityId })
		.from(auditLog)
		.leftJoin(person, eq(person.id, auditLog.entityId))
		.where(
			and(
				eq(auditLog.entity, 'person'),
				isNotNull(auditLog.entityId),
				or(isNull(person.id), isNotNull(person.anonymizedAt)),
				sql`(${auditLog.before} ? 'nome' or ${auditLog.after} ? 'nome')`
			)
		);
	for (const { id } of excluidas) await apagarCopias(banco, id!);
	return excluidas.length;
}
