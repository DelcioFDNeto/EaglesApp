import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	groupMember,
	notificationPreference,
	person as personTable,
	personProfile,
	personRole,
	role as roleTable,
	userAccount,
	whatsappDeliveryLog
} from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { MAIORIDADE, idadeEm } from '$server/pessoas/menores';
import { consentimentosVigentes, consentimentosVigentesDe } from '$server/pessoas/consentimento';
import { metadadoProvedorWhatsapp } from '$shared/integracoes';
import { carregarConfigWhatsapp, type ConfigWhatsapp } from './config';

/**
 * Serviço de envio direto via WhatsApp (Evolution API, Meta Cloud API, UAZAPI e Webhook).
 *
 * Princípios:
 *   - Nunca lança para quem chama (sempre devolve `{ ok, erro? }`), para que uma falha
 *     de rede nunca derrube a ação principal (publicar aviso, emitir convite, gerar lembrete).
 *   - Respeita estritamente a LGPD (ADR 0003): menor sem consentimento `dados_cadastrais`
 *     nunca recebe disparo direto automático.
 *   - Registra apenas metadados sanitizados em `whatsapp_delivery_log` (destino mascarado,
 *     sem corpo de mensagem privada, sem links de convite/senha e sem credenciais).
 */

export type TipoEnvioWhatsapp =
	'lembrete' | 'aviso' | 'convite' | 'link_senha' | 'modelo' | 'teste';

const TIMEOUT_WHATSAPP_MS = 15_000;
const LIMITE_LOTE_INDIVIDUAL = 60;

/**
 * Normaliza telefone brasileiro para E.164 somente dígitos (ex.: 5591984928535)
 * ou preserva JID de grupo (`...@g.us`) / contato (`...@s.whatsapp.net`).
 */
export function normalizarDestinoWhatsapp(destino: string):
	| {
			ok: true;
			valor: string;
			ehGrupo: boolean;
	  }
	| { ok: false; erro: string } {
	const limpo = destino.trim();
	if (!limpo) return { ok: false, erro: 'Informe o número ou grupo do WhatsApp.' };

	if (limpo.endsWith('@g.us')) {
		return { ok: true, valor: limpo, ehGrupo: true };
	}
	if (limpo.endsWith('@s.whatsapp.net')) {
		return { ok: true, valor: limpo.replace('@s.whatsapp.net', ''), ehGrupo: false };
	}

	let digitos = limpo.replace(/\D/g, '');
	if (digitos.startsWith('00')) digitos = digitos.slice(2);
	if (digitos.startsWith('0') && digitos.length === 11) digitos = digitos.slice(1);
	if (digitos.length === 10 || digitos.length === 11) {
		digitos = `55${digitos}`;
	}
	if (digitos.length < 12 || digitos.length > 15) {
		return { ok: false, erro: 'Número de WhatsApp inválido. Informe DDD + número.' };
	}
	return { ok: true, valor: digitos, ehGrupo: false };
}

/** Mascara telefone para log sanitizado sem expor PII. */
export function mascararDestinoWhatsapp(destino: string, rotulo?: string | null): string {
	if (rotulo?.trim()) return rotulo.trim().slice(0, 80);
	if (destino.endsWith('@g.us')) {
		return `Grupo •••${destino.slice(-10)}`;
	}
	const digitos = destino.replace(/\D/g, '');
	if (digitos.length >= 4) {
		return `••• ${digitos.slice(-4)}`;
	}
	return 'destino';
}

async function registrarLogEnvio(
	banco: Database,
	args: {
		teamId: string;
		provider: string;
		kind: TipoEnvioWhatsapp;
		targetMasked: string;
		status: 'enviado' | 'erro' | 'ignorado';
		errorMessage?: string | null;
		actorPersonId?: string | null;
	}
) {
	try {
		await banco.insert(whatsappDeliveryLog).values({
			teamId: args.teamId,
			provider: args.provider,
			kind: args.kind,
			targetMasked: args.targetMasked.slice(0, 100),
			status: args.status,
			errorMessage: args.errorMessage ? args.errorMessage.slice(0, 240) : null,
			actorPersonId: args.actorPersonId ?? null
		});
	} catch (erro) {
		console.error('[WHATSAPP] falha ao gravar log de entrega:', erro);
	}
}

export async function listarLogsWhatsapp(banco: Database, teamId: string, limite = 20) {
	return banco
		.select({
			id: whatsappDeliveryLog.id,
			provider: whatsappDeliveryLog.provider,
			kind: whatsappDeliveryLog.kind,
			targetMasked: whatsappDeliveryLog.targetMasked,
			status: whatsappDeliveryLog.status,
			errorMessage: whatsappDeliveryLog.errorMessage,
			createdAt: whatsappDeliveryLog.createdAt
		})
		.from(whatsappDeliveryLog)
		.where(eq(whatsappDeliveryLog.teamId, teamId))
		.orderBy(desc(whatsappDeliveryLog.createdAt))
		.limit(limite);
}

/**
 * Dispara uma mensagem de texto diretamente pelo provedor configurado.
 */
export async function enviarMensagemWhatsapp(
	banco: Database,
	params: {
		teamId: string;
		destino: string;
		mensagem: string;
		tipo: TipoEnvioWhatsapp;
		rotuloDestino?: string | null;
		actorPersonId?: string | null;
		config?: ConfigWhatsapp;
		fetchImpl?: typeof fetch;
	}
): Promise<{ ok: true } | { ok: false; erro: string }> {
	const cfg = params.config ?? (await carregarConfigWhatsapp(banco, params.teamId));
	if (!cfg.ativo || cfg.provedor === 'desativado') {
		return { ok: false, erro: 'Conexão direta com WhatsApp não está configurada.' };
	}

	const norm = normalizarDestinoWhatsapp(params.destino);
	if (!norm.ok) return { ok: false, erro: norm.erro };

	const texto = params.mensagem.trim();
	if (!texto) return { ok: false, erro: 'Mensagem vazia.' };

	const targetMasked = mascararDestinoWhatsapp(norm.valor, params.rotuloDestino);
	const fetchFn = params.fetchImpl ?? fetch;

	try {
		let res: Response;

		if (cfg.provedor === 'evolution') {
			const url = `${cfg.baseUrl}/message/sendText/${encodeURIComponent(cfg.instancia!)}`;
			res = await fetchFn(url, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					apikey: cfg.apiKey!
				},
				body: JSON.stringify({
					number: norm.valor,
					text: texto,
					delay: 300
				}),
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
		} else if (cfg.provedor === 'meta_cloud') {
			if (norm.ehGrupo) {
				const erro = 'A API oficial da Meta suporta apenas números individuais (não grupos).';
				await registrarLogEnvio(banco, {
					teamId: params.teamId,
					provider: cfg.provedor,
					kind: params.tipo,
					targetMasked,
					status: 'erro',
					errorMessage: erro,
					actorPersonId: params.actorPersonId
				});
				return { ok: false, erro };
			}
			const base = (cfg.baseUrl || 'https://graph.facebook.com').replace(/\/+$/, '');
			const url = `${base}/v21.0/${encodeURIComponent(cfg.phoneNumberId!)}/messages`;
			res = await fetchFn(url, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${cfg.apiKey!}`
				},
				body: JSON.stringify({
					messaging_product: 'whatsapp',
					recipient_type: 'individual',
					to: norm.valor,
					type: 'text',
					text: { preview_url: false, body: texto }
				}),
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
		} else if (cfg.provedor === 'uazapi') {
			const url = `${cfg.baseUrl}/send/text`;
			res = await fetchFn(url, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					token: cfg.apiKey!
				},
				body: JSON.stringify({
					number: norm.valor,
					text: texto
				}),
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
		} else {
			// webhook genérico
			const headers: Record<string, string> = { 'Content-Type': 'application/json' };
			if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
			res = await fetchFn(cfg.baseUrl!, {
				method: 'POST',
				headers,
				body: JSON.stringify({
					origem: 'eagles-app',
					tipo: params.tipo,
					destino: norm.valor,
					ehGrupo: norm.ehGrupo,
					mensagem: texto,
					timestamp: new Date().toISOString()
				}),
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
		}

		if (!res.ok) {
			const detalhe = (await res.text().catch(() => '')).slice(0, 160);
			const erro =
				res.status === 401 || res.status === 403
					? 'Credencial do WhatsApp recusada pelo servidor.'
					: res.status === 404
						? 'Instância ou endpoint do WhatsApp não encontrado.'
						: `Servidor WhatsApp respondeu HTTP ${res.status}${detalhe ? ` (${detalhe.slice(0, 80)})` : ''}.`;
			await registrarLogEnvio(banco, {
				teamId: params.teamId,
				provider: cfg.provedor,
				kind: params.tipo,
				targetMasked,
				status: 'erro',
				errorMessage: erro,
				actorPersonId: params.actorPersonId
			});
			return { ok: false, erro };
		}

		await registrarLogEnvio(banco, {
			teamId: params.teamId,
			provider: cfg.provedor,
			kind: params.tipo,
			targetMasked,
			status: 'enviado',
			actorPersonId: params.actorPersonId
		});
		return { ok: true };
	} catch (erro) {
		const msg = erro instanceof Error ? erro.message : String(erro);
		const amigavel =
			msg.includes('Timeout') || msg.includes('aborted')
				? 'Tempo limite esgotado ao falar com o servidor WhatsApp.'
				: 'Não foi possível conectar ao servidor WhatsApp.';
		console.error(`[WHATSAPP:${cfg.provedor}] erro de envio:`, msg);
		await registrarLogEnvio(banco, {
			teamId: params.teamId,
			provider: cfg.provedor,
			kind: params.tipo,
			targetMasked,
			status: 'erro',
			errorMessage: amigavel,
			actorPersonId: params.actorPersonId
		});
		return { ok: false, erro: amigavel };
	}
}

/** Verifica estado da conexão da instância/API configurada (uso do Master). */
export async function verificarConexaoWhatsapp(
	cfg: ConfigWhatsapp,
	fetchImpl: typeof fetch = fetch
): Promise<{
	ok: boolean;
	conectado: boolean;
	estado: string;
	detalhe: string;
}> {
	if (!cfg.ativo || cfg.provedor === 'desativado') {
		return {
			ok: false,
			conectado: false,
			estado: 'desativado',
			detalhe: 'Conexão WhatsApp desativada ou incompleta.'
		};
	}

	try {
		if (cfg.provedor === 'evolution') {
			const url = `${cfg.baseUrl}/instance/connectionState/${encodeURIComponent(cfg.instancia!)}`;
			const res = await fetchImpl(url, {
				headers: { apikey: cfg.apiKey! },
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
			if (!res.ok) {
				return {
					ok: false,
					conectado: false,
					estado: `http_${res.status}`,
					detalhe: `Evolution API respondeu HTTP ${res.status}. Confira URL, instância e API Key.`
				};
			}
			const data = (await res.json().catch(() => null)) as {
				instance?: { state?: string; status?: string };
				state?: string;
			} | null;
			const estado = (
				data?.instance?.state ||
				data?.instance?.status ||
				data?.state ||
				'desconhecido'
			).toLowerCase();
			const conectado = estado === 'open' || estado === 'connected';
			return {
				ok: true,
				conectado,
				estado,
				detalhe: conectado
					? `Instância "${cfg.instancia}" conectada ao WhatsApp.`
					: `Instância "${cfg.instancia}" com estado "${estado}". Gere o QR Code para conectar.`
			};
		}

		if (cfg.provedor === 'meta_cloud') {
			const base = (cfg.baseUrl || 'https://graph.facebook.com').replace(/\/+$/, '');
			const url = `${base}/v21.0/${encodeURIComponent(cfg.phoneNumberId!)}?fields=verified_name,display_phone_number`;
			const res = await fetchImpl(url, {
				headers: { Authorization: `Bearer ${cfg.apiKey!}` },
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
			if (!res.ok) {
				return {
					ok: false,
					conectado: false,
					estado: `http_${res.status}`,
					detalhe: `Meta Graph API respondeu HTTP ${res.status}. Confira o Token e o Phone Number ID.`
				};
			}
			const data = (await res.json().catch(() => null)) as {
				verified_name?: string;
				display_phone_number?: string;
			} | null;
			return {
				ok: true,
				conectado: true,
				estado: 'open',
				detalhe: `Conectado: ${data?.verified_name ?? 'WhatsApp Business'}${data?.display_phone_number ? ` (${data.display_phone_number})` : ''}.`
			};
		}

		if (cfg.provedor === 'uazapi') {
			const res = await fetchImpl(`${cfg.baseUrl}/instance/status`, {
				headers: { token: cfg.apiKey! },
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
			if (!res.ok) {
				return {
					ok: false,
					conectado: false,
					estado: `http_${res.status}`,
					detalhe: `UAZAPI respondeu HTTP ${res.status}. Confira URL e token.`
				};
			}
			const data = (await res.json().catch(() => null)) as {
				status?: { connected?: boolean } | string;
				connected?: boolean;
			} | null;
			const conectado =
				data?.connected === true ||
				(typeof data?.status === 'object' && data.status?.connected === true) ||
				data?.status === 'connected' ||
				data?.status === 'open';
			return {
				ok: true,
				conectado,
				estado: conectado ? 'open' : 'disconnected',
				detalhe: conectado
					? 'Instância UAZAPI conectada.'
					: 'Instância UAZAPI aguardando pareamento.'
			};
		}

		return {
			ok: true,
			conectado: true,
			estado: 'configurado',
			detalhe: 'Webhook configurado. Use "Enviar mensagem de teste" para validar o fluxo.'
		};
	} catch {
		return {
			ok: false,
			conectado: false,
			estado: 'erro_rede',
			detalhe: 'Não foi possível alcançar o servidor WhatsApp.'
		};
	}
}

/** Obtém QR Code ou código de pareamento para conectar a instância (Evolution / UAZAPI). */
export async function obterQrCodeWhatsapp(
	cfg: ConfigWhatsapp,
	fetchImpl: typeof fetch = fetch
): Promise<{
	ok: boolean;
	qrBase64?: string | null;
	pairingCode?: string | null;
	erro?: string;
}> {
	if (cfg.provedor === 'evolution' && cfg.baseUrl && cfg.instancia && cfg.apiKey) {
		try {
			const url = `${cfg.baseUrl}/instance/connect/${encodeURIComponent(cfg.instancia)}`;
			const res = await fetchImpl(url, {
				headers: { apikey: cfg.apiKey },
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
			if (!res.ok) {
				return { ok: false, erro: `Evolution API respondeu HTTP ${res.status} ao pedir QR Code.` };
			}
			const data = (await res.json().catch(() => null)) as {
				base64?: string;
				pairingCode?: string;
				qrcode?: { base64?: string; pairingCode?: string };
			} | null;
			const rawB64 = data?.base64 || data?.qrcode?.base64 || null;
			const qrBase64 = rawB64
				? rawB64.startsWith('data:image/')
					? rawB64
					: `data:image/png;base64,${rawB64}`
				: null;
			const pairingCode = data?.pairingCode || data?.qrcode?.pairingCode || null;
			if (!qrBase64 && !pairingCode) {
				return {
					ok: false,
					erro: 'A instância não retornou QR Code (pode já estar conectada).'
				};
			}
			return { ok: true, qrBase64, pairingCode };
		} catch {
			return { ok: false, erro: 'Falha de rede ao obter QR Code da Evolution API.' };
		}
	}

	if (cfg.provedor === 'uazapi' && cfg.baseUrl && cfg.apiKey) {
		try {
			const res = await fetchImpl(`${cfg.baseUrl}/instance/connect`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', token: cfg.apiKey },
				body: JSON.stringify({}),
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
			if (!res.ok) {
				return { ok: false, erro: `UAZAPI respondeu HTTP ${res.status} ao pedir QR Code.` };
			}
			const data = (await res.json().catch(() => null)) as {
				instance?: { qrcode?: string; paircode?: string };
				qrcode?: string;
				paircode?: string;
			} | null;
			const raw = data?.qrcode || data?.instance?.qrcode || null;
			const qrBase64 = raw
				? raw.startsWith('data:image/')
					? raw
					: `data:image/png;base64,${raw}`
				: null;
			return {
				ok: Boolean(qrBase64 || data?.paircode || data?.instance?.paircode),
				qrBase64,
				pairingCode: data?.paircode || data?.instance?.paircode || null
			};
		} catch {
			return { ok: false, erro: 'Falha de rede ao obter QR Code da UAZAPI.' };
		}
	}

	return { ok: false, erro: 'QR Code está disponível apenas para Evolution API e UAZAPI.' };
}

/** Lista os grupos do WhatsApp conectados na instância (Evolution / UAZAPI). */
export async function listarGruposWhatsapp(
	cfg: ConfigWhatsapp,
	fetchImpl: typeof fetch = fetch
): Promise<{
	ok: boolean;
	grupos: Array<{ jid: string; nome: string; participantes?: number }>;
	erro?: string;
}> {
	if (cfg.provedor === 'evolution' && cfg.baseUrl && cfg.instancia && cfg.apiKey) {
		try {
			const url = `${cfg.baseUrl}/group/fetchAllGroups/${encodeURIComponent(cfg.instancia)}?getParticipants=false`;
			const res = await fetchImpl(url, {
				headers: { apikey: cfg.apiKey },
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
			if (!res.ok) {
				return {
					ok: false,
					grupos: [],
					erro: `Evolution API respondeu HTTP ${res.status} ao listar grupos.`
				};
			}
			const lista = (await res.json().catch(() => [])) as Array<{
				id?: string;
				subject?: string;
				size?: number;
			}>;
			const grupos = (Array.isArray(lista) ? lista : [])
				.filter((g) => typeof g.id === 'string' && g.id.endsWith('@g.us'))
				.map((g) => ({
					jid: g.id!,
					nome: g.subject?.trim() || g.id!,
					participantes: typeof g.size === 'number' ? g.size : undefined
				}))
				.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
			return { ok: true, grupos };
		} catch {
			return { ok: false, grupos: [], erro: 'Falha de rede ao listar grupos do WhatsApp.' };
		}
	}

	if (cfg.provedor === 'uazapi' && cfg.baseUrl && cfg.apiKey) {
		try {
			const res = await fetchImpl(`${cfg.baseUrl}/group/list`, {
				headers: { token: cfg.apiKey },
				signal: AbortSignal.timeout(TIMEOUT_WHATSAPP_MS)
			});
			if (!res.ok) {
				return {
					ok: false,
					grupos: [],
					erro: `UAZAPI respondeu HTTP ${res.status} ao listar grupos.`
				};
			}
			const data = (await res.json().catch(() => [])) as
				| Array<{ JID?: string; id?: string; Name?: string; name?: string }>
				| { groups?: Array<{ JID?: string; id?: string; Name?: string; name?: string }> };
			const arr = Array.isArray(data) ? data : (data?.groups ?? []);
			const grupos = arr
				.map((g) => ({
					jid: g.JID || g.id || '',
					nome: (g.Name || g.name || '').trim() || g.JID || g.id || ''
				}))
				.filter((g) => g.jid.endsWith('@g.us'))
				.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
			return { ok: true, grupos };
		} catch {
			return { ok: false, grupos: [], erro: 'Falha de rede ao listar grupos na UAZAPI.' };
		}
	}

	return {
		ok: false,
		grupos: [],
		erro: 'Listagem automática de grupos está disponível para Evolution API e UAZAPI.'
	};
}

/**
 * Envia mensagem direta no WhatsApp para uma pessoa do cadastro, verificando:
 *   1. Conexão WhatsApp ativa;
 *   2. Preferência `whatsappEnabled` (quando não ignorada);
 *   3. LGPD (ADR 0003): menor sem consentimento `dados_cadastrais` nunca recebe envio direto;
 *   4. Telefone válido (whatsapp do perfil → telefone do perfil → telefone da conta).
 */
export async function enviarWhatsappParaPessoa(
	banco: Database,
	params: {
		teamId: string;
		personId: string;
		mensagem: string;
		tipo: TipoEnvioWhatsapp;
		actorPersonId?: string | null;
		ignorarPreferencia?: boolean;
		config?: ConfigWhatsapp;
		fetchImpl?: typeof fetch;
	}
): Promise<
	| { ok: true }
	| {
			ok: false;
			motivo: 'desativado' | 'preferencia' | 'lgpd_menor' | 'sem_telefone' | 'erro';
			erro: string;
	  }
> {
	const cfg = params.config ?? (await carregarConfigWhatsapp(banco, params.teamId));
	if (!cfg.ativo) {
		return {
			ok: false,
			motivo: 'desativado',
			erro: 'Conexão direta com WhatsApp não configurada.'
		};
	}

	const [pessoa] = await banco
		.select({
			id: personTable.id,
			birthDate: personTable.birthDate,
			deletedAt: personTable.deletedAt,
			profileWhatsapp: personProfile.whatsapp,
			profilePhone: personProfile.phone,
			profileBirthDate: personProfile.birthDate,
			accountPhone: userAccount.phone,
			whatsappEnabled: notificationPreference.whatsappEnabled
		})
		.from(personTable)
		.leftJoin(personProfile, eq(personProfile.personId, personTable.id))
		.leftJoin(userAccount, eq(userAccount.personId, personTable.id))
		.leftJoin(notificationPreference, eq(notificationPreference.personId, personTable.id))
		.where(and(eq(personTable.id, params.personId), eq(personTable.teamId, params.teamId)))
		.limit(1);

	if (!pessoa || pessoa.deletedAt) {
		return { ok: false, motivo: 'sem_telefone', erro: 'Pessoa não encontrada.' };
	}

	if (!params.ignorarPreferencia && pessoa.whatsappEnabled === false) {
		return {
			ok: false,
			motivo: 'preferencia',
			erro: 'Pessoa desativou mensagens automáticas no WhatsApp.'
		};
	}

	const nascimento = pessoa.birthDate ?? pessoa.profileBirthDate;
	if (nascimento && idadeEm(nascimento) < MAIORIDADE) {
		const vigentes = await consentimentosVigentes(banco, pessoa.id, nascimento);
		if (!vigentes.has('dados_cadastrais')) {
			return {
				ok: false,
				motivo: 'lgpd_menor',
				erro: 'Menor de 18 anos sem consentimento LGPD para contato direto.'
			};
		}
	}

	const telefoneBruto = pessoa.profileWhatsapp || pessoa.profilePhone || pessoa.accountPhone;
	if (!telefoneBruto) {
		return { ok: false, motivo: 'sem_telefone', erro: 'Pessoa não tem telefone cadastrado.' };
	}

	const res = await enviarMensagemWhatsapp(banco, {
		teamId: params.teamId,
		destino: telefoneBruto,
		mensagem: params.mensagem,
		tipo: params.tipo,
		actorPersonId: params.actorPersonId,
		config: cfg,
		fetchImpl: params.fetchImpl
	});
	if (!res.ok) return { ok: false, motivo: 'erro', erro: res.erro };
	return { ok: true };
}

/**
 * Envia um aviso publicado para o grupo do WhatsApp correspondente (quando mapeado
 * e suportado pelo provedor) ou para os destinatários elegíveis do público-alvo.
 */
export async function enviarAnuncioNoWhatsapp(
	banco: Database,
	params: {
		teamId: string;
		anuncio: {
			title: string;
			body: string;
			audienceScope: string;
			groupId: string | null;
			targetStatus: string | null;
			targetRoleKey?: string | null;
		};
		actorPersonId: string;
		fetchImpl?: typeof fetch;
	}
): Promise<{
	ok: boolean;
	modo: 'grupo' | 'individual' | 'desativado';
	enviados: number;
	falhas: number;
	erro?: string;
}> {
	const cfg = await carregarConfigWhatsapp(banco, params.teamId);
	if (!cfg.ativo || !cfg.enviarAvisos) {
		return {
			ok: false,
			modo: 'desativado',
			enviados: 0,
			falhas: 0,
			erro: 'Envio de avisos pelo WhatsApp não está ativo.'
		};
	}

	const texto = `*${params.anuncio.title}*\n\n${params.anuncio.body}`;
	const meta = metadadoProvedorWhatsapp(cfg.provedor);

	// 1. Se o provedor suporta grupos e há JID configurado para o escopo, envia 1 vez no grupo.
	if (meta.suportaGrupos) {
		const grupoJid =
			params.anuncio.audienceScope === 'all'
				? cfg.grupoGeralJid
				: params.anuncio.audienceScope === 'group' && params.anuncio.groupId
					? (cfg.gruposPorSubgrupo[params.anuncio.groupId] ?? null)
					: null;

		if (grupoJid) {
			const res = await enviarMensagemWhatsapp(banco, {
				teamId: params.teamId,
				destino: grupoJid,
				mensagem: texto,
				tipo: 'aviso',
				rotuloDestino:
					params.anuncio.audienceScope === 'all' ? 'Grupo geral dos Eagles' : 'Grupo do subgrupo',
				actorPersonId: params.actorPersonId,
				config: cfg,
				fetchImpl: params.fetchImpl
			});
			return res.ok
				? { ok: true, modo: 'grupo', enviados: 1, falhas: 0 }
				: { ok: false, modo: 'grupo', enviados: 0, falhas: 1, erro: res.erro };
		}
	}

	// 2. Caso contrário (Meta Cloud API, público por estágio/papel, ou grupo sem JID),
	// envia individualmente para quem tem telefone, consentimento e WhatsApp ativado.
	const pessoas = await banco
		.select({
			id: personTable.id,
			birthDate: personTable.birthDate,
			profileBirthDate: personProfile.birthDate,
			status: personProfile.status,
			whatsapp: personProfile.whatsapp,
			phone: personProfile.phone,
			accountPhone: userAccount.phone,
			disabledAt: userAccount.disabledAt,
			whatsappEnabled: notificationPreference.whatsappEnabled,
			announcementsEnabled: notificationPreference.announcementsEnabled
		})
		.from(personTable)
		.leftJoin(personProfile, eq(personProfile.personId, personTable.id))
		.leftJoin(userAccount, eq(userAccount.personId, personTable.id))
		.leftJoin(notificationPreference, eq(notificationPreference.personId, personTable.id))
		.where(
			and(
				eq(personTable.teamId, params.teamId),
				isNull(personTable.deletedAt),
				naoEhMaster(personTable.id)
			)
		);

	let elegiveis = pessoas.filter(
		(p) =>
			p.disabledAt === null &&
			p.whatsappEnabled !== false &&
			p.announcementsEnabled !== false &&
			Boolean(p.whatsapp || p.phone || p.accountPhone)
	);

	if (params.anuncio.audienceScope === 'group' && params.anuncio.groupId) {
		const membros = await banco
			.select({ personId: groupMember.personId })
			.from(groupMember)
			.where(eq(groupMember.groupId, params.anuncio.groupId));
		const setMembros = new Set(membros.map((m) => m.personId));
		elegiveis = elegiveis.filter((p) => setMembros.has(p.id));
	} else if (params.anuncio.audienceScope === 'status' && params.anuncio.targetStatus) {
		elegiveis = elegiveis.filter((p) => (p.status ?? 'visitante') === params.anuncio.targetStatus);
	} else if (params.anuncio.audienceScope === 'role' && params.anuncio.targetRoleKey) {
		const titulares = await banco
			.select({ personId: personRole.personId, expiresAt: personRole.expiresAt })
			.from(personRole)
			.innerJoin(roleTable, eq(roleTable.id, personRole.roleId))
			.where(
				and(eq(roleTable.teamId, params.teamId), eq(roleTable.key, params.anuncio.targetRoleKey))
			);
		const agora = new Date();
		const setTitulares = new Set(
			titulares.filter((t) => !t.expiresAt || t.expiresAt > agora).map((t) => t.personId)
		);
		elegiveis = elegiveis.filter((p) => setTitulares.has(p.id));
	}

	// Filtra menores sem consentimento `dados_cadastrais` (ADR 0003).
	const menores = elegiveis
		.map((p) => ({ id: p.id, birthDate: p.birthDate ?? p.profileBirthDate }))
		.filter((p) => p.birthDate !== null && idadeEm(p.birthDate) < MAIORIDADE);
	const consentimentos = await consentimentosVigentesDe(banco, menores);
	const bloqueadosLgpd = new Set(
		menores.filter((m) => !consentimentos.get(m.id)?.has('dados_cadastrais')).map((m) => m.id)
	);
	const alvos = elegiveis.filter((p) => !bloqueadosLgpd.has(p.id)).slice(0, LIMITE_LOTE_INDIVIDUAL);

	let enviados = 0;
	let falhas = 0;
	for (const alvo of alvos) {
		const tel = alvo.whatsapp || alvo.phone || alvo.accountPhone;
		if (!tel) continue;
		const res = await enviarMensagemWhatsapp(banco, {
			teamId: params.teamId,
			destino: tel,
			mensagem: texto,
			tipo: 'aviso',
			actorPersonId: params.actorPersonId,
			config: cfg,
			fetchImpl: params.fetchImpl
		});
		if (res.ok) enviados++;
		else falhas++;
	}

	return {
		ok: enviados > 0 || alvos.length === 0,
		modo: 'individual',
		enviados,
		falhas,
		erro:
			alvos.length === 0
				? 'Nenhum destinatário com telefone e WhatsApp ativo encontrado para este público.'
				: undefined
	};
}
