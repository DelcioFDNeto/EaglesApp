import { and, eq } from 'drizzle-orm';
import type { Database } from '$server/db';
import { escala, escalaHistorico } from '$server/db/schema';
import { eventoEncerrado } from '$server/eventos/regras';
import type { RespostaDaEscala } from '$shared/escala';

/** Resposta da pessoa à função que recebeu ("Posso", "Não posso") e o que mexe nela. */

const REGISTRO: Record<RespostaDaEscala, string> = {
	posso: 'Disse que pode',
	nao_posso: 'Disse que não pode'
};

/** Por que o item não recebe resposta agora; `null` quando recebe. */
export function porQueNaoResponde(
	status: string,
	encontro: { status: string; startsAt: Date; endsAt: Date | null },
	agora: Date = new Date()
): string | null {
	if (encontro.status === 'cancelled') return 'Este encontro foi cancelado.';
	if (eventoEncerrado(encontro, agora)) return 'Este encontro já aconteceu.';
	if (status === 'proposta') {
		return 'Esta escala ainda é uma proposta. Responda depois que a liderança confirmar.';
	}
	return status === 'confirmada' ? null : 'Esta função não precisa mais de resposta.';
}

/** Quem se coloca na escala, ou confirma a proposta em que está, já respondeu. */
export function respostaDeQuemSeEscala(
	personId: string | null,
	autorId: string,
	agora: Date
): Pick<typeof escala.$inferInsert, 'resposta' | 'respondidoEm'> {
	return personId === autorId ? { resposta: 'posso', respondidoEm: agora } : {};
}

/**
 * Grava a resposta. `motivo` ausente mantém o que havia; vazio ou nulo apaga. Responder de novo a
 * mesma coisa não repete o histórico, e o motivo nunca vai para ele.
 */
export async function gravarResposta(
	banco: Database,
	item: Pick<typeof escala.$inferSelect, 'id' | 'personId' | 'resposta' | 'motivoResposta'>,
	{ resposta, motivo }: { resposta: RespostaDaEscala; motivo?: string | null },
	agora: Date
): Promise<string | null> {
	const motivoResposta =
		resposta === 'posso' ? null : motivo === undefined ? item.motivoResposta : motivo || null;
	await banco.transaction(async (tx) => {
		await tx
			.update(escala)
			.set({ resposta, motivoResposta, respondidoEm: agora, updatedAt: agora })
			.where(eq(escala.id, item.id));
		if (item.resposta !== resposta) {
			await registrar(tx, item.id, item.personId, REGISTRO[resposta]);
		}
	});
	return motivoResposta;
}

/** O "Não vou" ao encontro desfaz o "Posso" que a pessoa tinha dado antes. */
export async function desfazerPossoDeQuemNaoVai(
	tx: Database,
	eventId: string,
	personId: string
): Promise<void> {
	const desfeitas = await tx
		.update(escala)
		.set({ resposta: null, respondidoEm: null, updatedAt: new Date() })
		.where(
			and(
				eq(escala.eventId, eventId),
				eq(escala.personId, personId),
				eq(escala.status, 'confirmada'),
				eq(escala.resposta, 'posso')
			)
		)
		.returning({ id: escala.id });
	for (const { id } of desfeitas) {
		await registrar(tx, id, personId, 'Disse que não vai ao encontro');
	}
}

async function registrar(tx: Database, escalaId: string, personId: string | null, texto: string) {
	await tx.insert(escalaHistorico).values({
		escalaId,
		acao: 'respondida',
		pessoaAlvoId: personId,
		alteradoPorPersonId: personId,
		observacoes: texto
	});
}
