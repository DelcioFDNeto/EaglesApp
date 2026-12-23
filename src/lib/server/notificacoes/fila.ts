import { and, asc, eq, like, lte, sql } from 'drizzle-orm';
import type { Database } from '$server/db';
import { filaEnvio, notificationPreference } from '$server/db/schema';
import { carregarConfigWhatsapp } from '$server/whatsapp/config';
import { enviarMensagemWhatsapp, enviarWhatsappParaPessoa } from '$server/whatsapp/servico';
import { enviarWebPushParaPessoa, type PayloadWebPush } from './push';
import { fimDoSilencio } from './silencio';

/**
 * Fila de envio de Web Push e WhatsApp.
 *
 * Quem publica um aviso só grava na fila e recebe a resposta na hora; as
 * mensagens saem em segundo plano, dentro do próprio processo da API (ADR 0001:
 * sem pg-boss). Como a fila fica no Postgres, reiniciar a API não perde nada.
 *
 * A entrega é "pelo menos uma vez": cada item é reservado por `RESERVA_MS`, e
 * só volta à fila se o processo morrer antes de terminar.
 */

type Canal = 'push' | 'whatsapp';

type ConteudoWhatsapp = {
	mensagem: string;
	tipo: 'lembrete' | 'aviso';
	/** Destino quando a mensagem vai para um grupo, e não para uma pessoa. */
	grupo?: { jid: string; rotulo: string };
	actorPersonId?: string;
};

export type NovoEnvio = {
	teamId: string;
	personId: string | null;
	referencia?: string | null;
	/** Padrão: a mensagem espera o fim da janela de silêncio da pessoa. */
	respeitarSilencio?: boolean;
} & (
	{ canal: 'push'; conteudo: PayloadWebPush } | { canal: 'whatsapp'; conteudo: ConteudoWhatsapp }
);

type ItemFila = typeof filaEnvio.$inferSelect;

const MINUTO = 60_000;
const RESERVA_MS = 5 * MINUTO;
const VALIDADE_MS = 48 * 60 * MINUTO;
/** Espera antes de cada nova tentativa; depois da última, desiste. */
const NOVAS_TENTATIVAS_MS = [MINUTO, 5 * MINUTO, 30 * MINUTO];

const RITMO: Record<Canal, { lote: number; pausaMs: number }> = {
	push: { lote: 10, pausaMs: 0 },
	// Um por vez, com pausa: disparo em rajada pode bloquear o número da equipe.
	whatsapp: { lote: 1, pausaMs: 1_500 }
};

export async function enfileirar(
	banco: Database,
	envios: NovoEnvio[],
	agora: Date = new Date()
): Promise<void> {
	if (envios.length === 0) return;
	await banco
		.insert(filaEnvio)
		.values(envios.map((envio) => ({ ...envio, enviarEm: agora, createdAt: agora })));
	acordarFila();
}

/** Tira da fila o que ainda não saiu (ex.: aviso apagado antes da entrega). */
export async function cancelarEnvios(
	banco: Database,
	teamId: string,
	referencia: string
): Promise<void> {
	await banco
		.delete(filaEnvio)
		.where(and(eq(filaEnvio.teamId, teamId), eq(filaEnvio.referencia, referencia)));
}

/** O mesmo, para um grupo de referências (ex.: todos os avisos de mudança de um encontro). */
export async function cancelarEnviosQueComecamCom(
	banco: Database,
	teamId: string,
	prefixo: string
): Promise<void> {
	await banco
		.delete(filaEnvio)
		.where(and(eq(filaEnvio.teamId, teamId), like(filaEnvio.referencia, `${prefixo}%`)));
}

/** Envia o próximo lote vencido do canal. Devolve quantos itens pegou (0 = fila vazia). */
export async function processarLote(
	banco: Database,
	canal: Canal,
	agora: Date = new Date()
): Promise<number> {
	// SKIP LOCKED: durante o deploy, a API antiga e a nova não pegam o mesmo item.
	const proximos = banco
		.select({ id: filaEnvio.id })
		.from(filaEnvio)
		.where(and(eq(filaEnvio.canal, canal), lte(filaEnvio.enviarEm, agora)))
		.orderBy(asc(filaEnvio.enviarEm), asc(filaEnvio.id))
		.limit(RITMO[canal].lote)
		.for('update', { skipLocked: true });

	const itens = await banco
		.update(filaEnvio)
		.set({
			tentativas: sql`${filaEnvio.tentativas} + 1`,
			enviarEm: new Date(agora.getTime() + RESERVA_MS)
		})
		.where(sql`${filaEnvio.id} = any(array${proximos})`)
		.returning();

	await Promise.all(itens.map((item) => entregar(banco, item, agora)));
	return itens.length;
}

async function entregar(banco: Database, item: ItemFila, agora: Date): Promise<void> {
	const desteItem = eq(filaEnvio.id, item.id);

	if (agora.getTime() - item.createdAt.getTime() > VALIDADE_MS) {
		await banco.delete(filaEnvio).where(desteItem);
		return;
	}

	const acorda = item.respeitarSilencio ? await fimDoSilencioDe(banco, item.personId, agora) : null;
	if (acorda) {
		// Esperar não conta como tentativa.
		await banco
			.update(filaEnvio)
			.set({ enviarEm: acorda, tentativas: item.tentativas - 1 })
			.where(desteItem);
		return;
	}

	let resolvido = false;
	try {
		resolvido = await enviar(banco, item);
	} catch (erro) {
		console.error('[FILA] erro inesperado no envio:', erro);
	}

	const espera = NOVAS_TENTATIVAS_MS[item.tentativas - 1];
	if (resolvido || espera === undefined) {
		if (!resolvido)
			console.warn(`[FILA] ${item.canal}: desistiu após ${item.tentativas} tentativas`);
		await banco.delete(filaEnvio).where(desteItem);
		return;
	}
	await banco
		.update(filaEnvio)
		.set({ enviarEm: new Date(agora.getTime() + espera) })
		.where(desteItem);
}

async function fimDoSilencioDe(
	banco: Database,
	personId: string | null,
	agora: Date
): Promise<Date | null> {
	if (!personId) return null;
	const [pref] = await banco
		.select({
			inicio: notificationPreference.quietStartHour,
			fim: notificationPreference.quietEndHour
		})
		.from(notificationPreference)
		.where(eq(notificationPreference.personId, personId))
		.limit(1);
	return fimDoSilencio(agora, pref?.inicio, pref?.fim);
}

/** `true` quando não há mais o que fazer: saiu, ou falhou de um jeito que repetir não resolve. */
async function enviar(banco: Database, item: ItemFila): Promise<boolean> {
	const { teamId, personId } = item;

	if (item.canal === 'push') {
		if (!personId) return true;
		const payload = item.conteudo as PayloadWebPush;
		const r = await enviarWebPushParaPessoa(banco, { teamId, personId, payload });
		// Se chegou a algum aparelho, repetir duplicaria o alerta nele.
		return r.enviados > 0 || r.falhas === 0;
	}

	const { mensagem, tipo, grupo, actorPersonId } = item.conteudo as ConteudoWhatsapp;
	const config = await carregarConfigWhatsapp(banco, teamId);
	const ligado = tipo === 'aviso' ? config.enviarAvisos : config.enviarLembretes;
	if (!config.ativo || !ligado) return true;

	const comum = { teamId, mensagem, tipo, actorPersonId, config };
	if (grupo) {
		const r = await enviarMensagemWhatsapp(banco, {
			...comum,
			destino: grupo.jid,
			rotuloDestino: grupo.rotulo
		});
		return r.ok || !r.temporaria;
	}
	if (!personId) return true;
	const r = await enviarWhatsappParaPessoa(banco, { ...comum, personId });
	return r.ok || !r.temporaria;
}

// ---------------------------------------------------------------------------
// Processo em segundo plano
// ---------------------------------------------------------------------------

/** Nulo = fila parada (testes, build): `enfileirar` só grava. */
let obterBanco: (() => Database) | null = null;
let relogio: ReturnType<typeof setInterval> | null = null;
const trabalhando = new Set<Canal>();

async function esvaziar(canal: Canal): Promise<void> {
	if (trabalhando.has(canal)) return;
	trabalhando.add(canal);
	try {
		while (obterBanco && (await processarLote(obterBanco(), canal)) > 0) {
			await new Promise((ok) => setTimeout(ok, RITMO[canal].pausaMs));
		}
	} catch (erro) {
		console.error(`[FILA] falha ao processar ${canal}:`, erro);
	} finally {
		trabalhando.delete(canal);
	}
}

function acordarFila(): void {
	if (!obterBanco) return;
	void esvaziar('push');
	void esvaziar('whatsapp');
}

/** Liga a fila. O relógio pega o que venceu sem ninguém acordar (silêncio, nova tentativa). */
export function iniciarFila(banco: () => Database): void {
	obterBanco = banco;
	relogio ??= setInterval(acordarFila, MINUTO / 2);
	relogio.unref?.();
}

/** Termina o envio em curso e não pega outro. */
export function pararFila(): void {
	obterBanco = null;
	if (relogio) clearInterval(relogio);
	relogio = null;
}
