import * as webpushNamespace from 'web-push';
import { and, count, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '$server/db';
import { person as personTable, pushSubscription, setting } from '$server/db/schema';
import { criptografarSegredo, descriptografarSegredo } from '$server/segredos';

const webpush = ((webpushNamespace as unknown as { default?: typeof webpushNamespace }).default ??
	webpushNamespace) as typeof webpushNamespace;

/**
 * Entrega real de Web Push (RFC 8291 / VAPID) e gestão de chaves VAPID por equipe.
 *
 * Prioridade das chaves VAPID:
 *   1. Configuração salva pelo Master na tabela `setting` (`key = 'push_config'`,
 *      chave privada cifrada com AES-256-GCM);
 *   2. Variáveis de ambiente (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
 *
 * Assinaturas expiradas (HTTP 404 ou 410) são removidas automaticamente do banco.
 */

export const CHAVE_SETTING_PUSH = 'push_config';
const SUBJECT_PADRAO = 'mailto:suporte@eagles.local';

export type ConfigVapid = {
	publicKey: string;
	privateKey: string;
	subject: string;
	origem: 'banco' | 'ambiente';
};

type PushSettingBanco = {
	publicKey: string;
	privateKeyEnc: string;
	subject: string;
};

export const salvarConfigVapidSchema = z.object({
	subject: z
		.string()
		.trim()
		.min(5)
		.max(200)
		.refine(
			(s) => s.startsWith('mailto:') || s.startsWith('https://'),
			'Informe um identificador no formato mailto:contato@dominio ou https://dominio.'
		),
	publicKey: z.string().trim().min(20).max(200).optional(),
	privateKey: z.string().trim().min(20).max(200).optional()
});

async function lerLinhaBanco(banco: Database, teamId: string) {
	const [linha] = await banco
		.select({
			id: setting.id,
			value: setting.value,
			updatedAt: setting.updatedAt
		})
		.from(setting)
		.where(
			and(
				eq(setting.teamId, teamId),
				eq(setting.key, CHAVE_SETTING_PUSH),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);
	return linha ?? null;
}

function parseBanco(value: unknown): PushSettingBanco | null {
	if (!value || typeof value !== 'object') return null;
	const v = value as Record<string, unknown>;
	if (
		typeof v.publicKey === 'string' &&
		v.publicKey.trim().length > 10 &&
		typeof v.privateKeyEnc === 'string' &&
		v.privateKeyEnc.trim().length > 10
	) {
		return {
			publicKey: v.publicKey.trim(),
			privateKeyEnc: v.privateKeyEnc.trim(),
			subject: typeof v.subject === 'string' && v.subject.trim() ? v.subject.trim() : SUBJECT_PADRAO
		};
	}
	return null;
}

/** Carrega o par de chaves VAPID ativo (banco → ambiente). Retorna `null` se não configurado. */
export async function carregarConfigVapid(
	banco: Database,
	teamId: string
): Promise<ConfigVapid | null> {
	const linha = await lerLinhaBanco(banco, teamId);
	const salvo = linha ? parseBanco(linha.value) : null;
	if (salvo) {
		const privateKey = descriptografarSegredo(salvo.privateKeyEnc);
		if (privateKey) {
			return {
				publicKey: salvo.publicKey,
				privateKey,
				subject: salvo.subject,
				origem: 'banco'
			};
		}
	}

	const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
	const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
	if (envPublic && envPrivate) {
		return {
			publicKey: envPublic,
			privateKey: envPrivate,
			subject: process.env.VAPID_SUBJECT?.trim() || SUBJECT_PADRAO,
			origem: 'ambiente'
		};
	}

	return null;
}

/** Retorna apenas a chave pública VAPID para o navegador assinar Web Push. */
export async function obterChavePublicaVapid(
	banco: Database,
	teamId: string
): Promise<string | null> {
	const cfg = await carregarConfigVapid(banco, teamId);
	if (cfg) return cfg.publicKey;
	// Compatibilidade legada: ambiente só com VAPID_PUBLIC_KEY definida.
	return process.env.VAPID_PUBLIC_KEY?.trim() || null;
}

/** Resumo seguro para a tela do Master (nunca devolve a chave privada). */
export async function lerResumoPushMaster(banco: Database, teamId: string) {
	const [linha, cfg, [assinaturas]] = await Promise.all([
		lerLinhaBanco(banco, teamId),
		carregarConfigVapid(banco, teamId),
		banco
			.select({ total: count() })
			.from(pushSubscription)
			.innerJoin(personTable, eq(personTable.id, pushSubscription.personId))
			.where(and(eq(personTable.teamId, teamId), isNull(personTable.deletedAt)))
	]);

	return {
		configurado: Boolean(cfg),
		origem: cfg?.origem ?? null,
		publicKey: cfg?.publicKey ?? (process.env.VAPID_PUBLIC_KEY?.trim() || null),
		subject: cfg?.subject ?? (process.env.VAPID_SUBJECT?.trim() || SUBJECT_PADRAO),
		totalAssinaturas: Number(assinaturas?.total ?? 0),
		atualizadoEm: linha?.updatedAt?.toISOString() ?? null
	};
}

/** Gera um novo par de chaves VAPID e persiste criptografado no banco (exclusivo Master). */
export async function gerarChavesVapid(
	banco: Database,
	args: { teamId: string; actorPersonId: string; subject?: string }
) {
	const { publicKey, privateKey } = webpush.generateVAPIDKeys();
	const subject = args.subject?.trim() || SUBJECT_PADRAO;
	const valor: PushSettingBanco = {
		publicKey,
		privateKeyEnc: criptografarSegredo(privateKey),
		subject
	};

	const linhaAtual = await lerLinhaBanco(banco, args.teamId);
	const agora = new Date();
	if (linhaAtual) {
		await banco
			.update(setting)
			.set({ value: valor, updatedByPersonId: args.actorPersonId, updatedAt: agora })
			.where(eq(setting.id, linhaAtual.id));
	} else {
		await banco.insert(setting).values({
			teamId: args.teamId,
			key: CHAVE_SETTING_PUSH,
			value: valor,
			scopeType: 'global',
			scopeId: null,
			updatedByPersonId: args.actorPersonId,
			updatedAt: agora
		});
	}

	return lerResumoPushMaster(banco, args.teamId);
}

/** Atualiza subject ou salva chaves VAPID fornecidas pelo Master. */
export async function salvarConfigVapid(
	banco: Database,
	args: {
		teamId: string;
		actorPersonId: string;
		subject: string;
		publicKey?: string;
		privateKey?: string;
	}
): Promise<
	| { ok: true; resumo: Awaited<ReturnType<typeof lerResumoPushMaster>> }
	| { ok: false; erro: string }
> {
	const linhaAtual = await lerLinhaBanco(banco, args.teamId);
	const salvoAtual = linhaAtual ? parseBanco(linhaAtual.value) : null;

	const publicKey = args.publicKey?.trim() || salvoAtual?.publicKey || '';
	const privateKeyEnc = args.privateKey?.trim()
		? criptografarSegredo(args.privateKey.trim())
		: salvoAtual?.privateKeyEnc || '';

	if (!publicKey || !privateKeyEnc) {
		return {
			ok: false,
			erro: 'Gere as chaves VAPID primeiro ou informe chave pública e privada.'
		};
	}

	const valor: PushSettingBanco = {
		publicKey,
		privateKeyEnc,
		subject: args.subject.trim()
	};

	const agora = new Date();
	if (linhaAtual) {
		await banco
			.update(setting)
			.set({ value: valor, updatedByPersonId: args.actorPersonId, updatedAt: agora })
			.where(eq(setting.id, linhaAtual.id));
	} else {
		await banco.insert(setting).values({
			teamId: args.teamId,
			key: CHAVE_SETTING_PUSH,
			value: valor,
			scopeType: 'global',
			scopeId: null,
			updatedByPersonId: args.actorPersonId,
			updatedAt: agora
		});
	}

	return { ok: true, resumo: await lerResumoPushMaster(banco, args.teamId) };
}

export type PayloadWebPush = {
	title: string;
	body: string;
	href?: string | null;
	tag?: string | null;
	kind?: string;
};

export type PushSender = typeof webpush.sendNotification;

/**
 * Envia uma notificação Web Push para todos os aparelhos assinados da pessoa, ou só para o de
 * `endpoint`. Remove automaticamente assinaturas expiradas (404 / 410). Nunca lança.
 */
export async function enviarWebPushParaPessoa(
	banco: Database,
	args: {
		teamId: string;
		personId: string;
		payload: PayloadWebPush;
		endpoint?: string;
		config?: ConfigVapid | null;
		sender?: PushSender;
	}
): Promise<{ enviados: number; removidas: number; falhas: number }> {
	try {
		const cfg =
			args.config !== undefined ? args.config : await carregarConfigVapid(banco, args.teamId);
		if (!cfg) return { enviados: 0, removidas: 0, falhas: 0 };

		const assinaturas = await banco
			.select({
				id: pushSubscription.id,
				endpoint: pushSubscription.endpoint,
				p256dh: pushSubscription.p256dh,
				auth: pushSubscription.auth
			})
			.from(pushSubscription)
			.where(
				and(
					eq(pushSubscription.personId, args.personId),
					args.endpoint ? eq(pushSubscription.endpoint, args.endpoint) : undefined
				)
			);

		if (assinaturas.length === 0) return { enviados: 0, removidas: 0, falhas: 0 };

		const corpo = JSON.stringify({
			title: args.payload.title.slice(0, 140),
			body: args.payload.body.slice(0, 320),
			href: args.payload.href || '/notificacoes',
			tag: args.payload.tag || `eagles-${args.payload.kind || 'alerta'}`,
			kind: args.payload.kind || 'sistema'
		});

		const sendFn = args.sender ?? webpush.sendNotification.bind(webpush);
		let enviados = 0;
		let removidas = 0;
		let falhas = 0;

		const resultados = await Promise.allSettled(
			assinaturas.map(async (sub) => {
				try {
					await sendFn(
						{
							endpoint: sub.endpoint,
							keys: { p256dh: sub.p256dh, auth: sub.auth }
						},
						corpo,
						{
							TTL: 3600,
							// Sem prazo, um servidor de push travado pararia a fila inteira.
							timeout: 15_000,
							vapidDetails: {
								subject: cfg.subject,
								publicKey: cfg.publicKey,
								privateKey: cfg.privateKey
							}
						}
					);
					return { status: 'ok' as const, id: sub.id };
				} catch (err: unknown) {
					const statusCode =
						err && typeof err === 'object' && 'statusCode' in err
							? Number((err as { statusCode?: unknown }).statusCode)
							: 0;
					if (statusCode === 404 || statusCode === 410) {
						await banco.delete(pushSubscription).where(eq(pushSubscription.id, sub.id));
						return { status: 'removida' as const, id: sub.id };
					}
					console.warn('[PUSH] falha ao enviar para assinatura:', statusCode || 'erro');
					return { status: 'erro' as const, id: sub.id };
				}
			})
		);

		for (const r of resultados) {
			if (r.status === 'fulfilled') {
				if (r.value.status === 'ok') enviados++;
				else if (r.value.status === 'removida') removidas++;
				else falhas++;
			} else {
				falhas++;
			}
		}

		return { enviados, removidas, falhas };
	} catch (erro) {
		console.error('[PUSH] erro inesperado ao despachar Web Push:', erro);
		return { enviados: 0, removidas: 0, falhas: 1 };
	}
}
