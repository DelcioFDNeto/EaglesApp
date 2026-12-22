import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { flagAtiva } from '$lib/server/auth/middleware';
import type { Database } from '$server/db';
import {
	escala,
	escalaHistorico,
	event as eventTable,
	eventRegistration,
	notification,
	responsabilidade as responsabilidadeTable
} from '$server/db/schema';
import { eventoEncerrado } from '$server/eventos/regras';
import { cancelarEnvios } from '$server/notificacoes/fila';
import {
	formatarDataHoraCurta,
	notificarPessoa,
	pessoasComPermissao
} from '$server/notificacoes/motor';
import {
	PEDE_RESPOSTA,
	precisaDeOutraPessoa,
	situacaoNaEscala,
	type MinhaFuncao,
	type RespostaDaEscala
} from '$shared/escala';

/** Resposta da pessoa à função que recebeu ("Posso", "Não posso"), o que mexe nela e quem ela avisa. */

/** Liga cada item à presença da pessoa no encontro (`leftJoin` com `eventRegistration`). */
export const presencaDeQuemEstaNaEscala = and(
	eq(eventRegistration.eventId, escala.eventId),
	eq(eventRegistration.personId, escala.personId)
);

/** `precisaDeOutraPessoa` em SQL. Pede o join acima; nunca é nula, para poder ser negada. */
export const naoVaiFazer = sql<boolean>`coalesce(${escala.resposta}, case when ${eventRegistration.option} = 'nao_vou' then 'nao_posso' end, '') = 'nao_posso'`;

const REGISTRO: Record<RespostaDaEscala, string> = {
	posso: 'Disse que pode',
	nao_posso: 'Disse que não pode'
};

type Encontro = { status: string; startsAt: Date; endsAt: Date | null };

/** O encontro ainda recebe resposta: não foi cancelado nem terminou. */
export function encontroAberto(encontro: Encontro, agora: Date = new Date()): boolean {
	return encontro.status !== 'cancelled' && !eventoEncerrado(encontro, agora);
}

/** Por que o item não recebe resposta agora; `null` quando recebe. */
export function porQueNaoResponde(
	status: string,
	encontro: Encontro,
	agora: Date = new Date()
): string | null {
	if (encontro.status === 'cancelled') return 'Este encontro foi cancelado.';
	if (eventoEncerrado(encontro, agora)) return 'Este encontro já aconteceu.';
	if (status === 'proposta') {
		return 'Esta escala ainda é uma proposta. Responda depois que a liderança confirmar.';
	}
	return status === 'confirmada' ? null : 'Esta função não precisa mais de resposta.';
}

/** O pedido que vai no aviso de uma função nova, se ainda dá para responder. */
export function pedidoDeResposta(encontro: Encontro): string {
	return encontroAberto(encontro) ? ` ${PEDE_RESPOSTA}` : '';
}

/** O item da escala como a própria pessoa o vê. */
export function comoMinhaFuncao(
	item: Pick<
		typeof escala.$inferSelect,
		'id' | 'personId' | 'status' | 'resposta' | 'motivoResposta'
	>,
	de: { funcao: string; presenca: string | null; encontro: Encontro },
	agora: Date = new Date()
): MinhaFuncao {
	return {
		escalaId: item.id,
		funcao: de.funcao,
		status: item.status,
		resposta: item.resposta,
		motivo: item.motivoResposta,
		situacao: situacaoNaEscala(item, de.presenca, encontroAberto(de.encontro, agora)),
		podeResponder: porQueNaoResponde(item.status, de.encontro, agora) === null
	};
}

/** As funções da pessoa num encontro, na ordem da escala. */
export async function minhasFuncoesNoEncontro(
	banco: Database,
	personId: string,
	encontro: Encontro & { id: string }
): Promise<MinhaFuncao[]> {
	const itens = await banco
		.select({
			id: escala.id,
			personId: escala.personId,
			status: escala.status,
			resposta: escala.resposta,
			motivoResposta: escala.motivoResposta,
			funcao: responsabilidadeTable.nome,
			presenca: eventRegistration.option
		})
		.from(escala)
		.innerJoin(responsabilidadeTable, eq(responsabilidadeTable.id, escala.responsabilidadeId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.where(
			and(
				eq(escala.eventId, encontro.id),
				eq(escala.personId, personId),
				ne(escala.status, 'trocada')
			)
		)
		.orderBy(asc(escala.ordem), asc(responsabilidadeTable.nome));
	return itens.map((i) => comoMinhaFuncao(i, { funcao: i.funcao, presenca: i.presenca, encontro }));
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

const chaveDoAviso = (escalaId: string) => `escala:nao-pode:${escalaId}`;

/** A função não precisa mais de outra pessoa: some o aviso que ninguém leu e o que ia sair. */
export async function retirarAvisoDaEscala(
	banco: Database,
	teamId: string,
	escalaId: string
): Promise<void> {
	const chave = chaveDoAviso(escalaId);
	await banco
		.delete(notification)
		.where(
			and(
				eq(notification.teamId, teamId),
				eq(notification.dedupeKey, chave),
				isNull(notification.readAt)
			)
		);
	await cancelarEnvios(banco, teamId, chave);
}

/**
 * Depois que a pessoa responde pela função ou pelo encontro: avisa quem cuida da escala das
 * funções que ficaram sem ninguém e, se ela mudou de ideia, tira o aviso que ninguém leu.
 *
 * O texto não diz quem nem por quê, porque pode aparecer na tela bloqueada. Nunca lança: a resposta
 * já está gravada, e quem lidera também a vê na escala e no Início.
 */
export async function atualizarAvisosDaEscala(
	banco: Database,
	quem: { teamId: string; eventId: string; personId: string }
): Promise<void> {
	try {
		const funcoes = await banco
			.select({
				id: escala.id,
				status: escala.status,
				personId: escala.personId,
				resposta: escala.resposta,
				montouPersonId: escala.confirmadoPorPersonId,
				presenca: eventRegistration.option,
				nome: responsabilidadeTable.nome,
				encontro: eventTable.title,
				inicio: eventTable.startsAt,
				groupId: eventTable.groupId
			})
			.from(escala)
			.innerJoin(eventTable, eq(eventTable.id, escala.eventId))
			.innerJoin(responsabilidadeTable, eq(responsabilidadeTable.id, escala.responsabilidadeId))
			.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
			.where(
				and(
					eq(escala.eventId, quem.eventId),
					eq(escala.personId, quem.personId),
					eq(escala.status, 'confirmada')
				)
			);
		if (funcoes.length === 0) return;
		const avisa = await flagAtiva(banco, quem.teamId, 'notificacoes_ativas');

		for (const funcao of funcoes) {
			if (!precisaDeOutraPessoa(situacaoNaEscala(funcao, funcao.presenca))) {
				await retirarAvisoDaEscala(banco, quem.teamId, funcao.id);
				continue;
			}
			if (!avisa) continue;

			const cuidam = await pessoasComPermissao(banco, {
				teamId: quem.teamId,
				permissoes: ['responsibility.manage'],
				groupId: funcao.groupId
			});
			cuidam.delete(quem.personId);
			const montou = funcao.montouPersonId;
			for (const personId of montou && cuidam.has(montou) ? [montou] : cuidam) {
				await notificarPessoa(banco, {
					teamId: quem.teamId,
					personId,
					kind: 'escala',
					title: `${funcao.nome} precisa de outra pessoa`,
					body: `${funcao.encontro} (${formatarDataHoraCurta(funcao.inicio)}). Abra a escala para trocar.`,
					href: `/responsabilidades?eventoId=${quem.eventId}`,
					dedupeKey: chaveDoAviso(funcao.id),
					flagJaVerificada: true
				});
			}
		}
	} catch (erro) {
		console.error('[ESCALA] falha ao avisar quem cuida da escala:', erro);
	}
}
