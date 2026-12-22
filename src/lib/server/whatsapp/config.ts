import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '$server/db';
import { setting } from '$server/db/schema';
import {
	criptografarSegredo,
	descriptografarSegredo,
	mascararSegredo,
	validarUrlIntegracao
} from '$server/segredos';
import {
	PROVEDORES_WHATSAPP,
	metadadoProvedorWhatsapp,
	type ProvedorWhatsapp
} from '$shared/integracoes';

/**
 * Configuração persistida da conexão direta com WhatsApp por equipe (`setting.key = 'whatsapp_config'`).
 *
 * Somente o Master lê (mascarado) e altera. Credenciais ficam cifradas em AES-256-GCM.
 */

export const CHAVE_SETTING_WHATSAPP = 'whatsapp_config';

export type ConfigWhatsapp = {
	provedor: ProvedorWhatsapp;
	baseUrl: string | null;
	instancia: string | null;
	phoneNumberId: string | null;
	apiKey: string | null;
	grupoGeralJid: string | null;
	gruposPorSubgrupo: Record<string, string>;
	enviarLembretes: boolean;
	enviarAvisos: boolean;
	enviarConvitesESenha: boolean;
	enviarModelos: boolean;
	ativo: boolean;
};

type WhatsappSettingBanco = {
	provedor: ProvedorWhatsapp;
	baseUrl: string | null;
	instancia: string | null;
	phoneNumberId: string | null;
	apiKeyEnc: string | null;
	grupoGeralJid: string | null;
	gruposPorSubgrupo: Record<string, string>;
	enviarLembretes: boolean;
	enviarAvisos: boolean;
	enviarConvitesESenha: boolean;
	enviarModelos: boolean;
};

export const salvarConfigWhatsappSchema = z.object({
	provedor: z.enum(PROVEDORES_WHATSAPP),
	baseUrl: z.string().trim().max(500).nullable().optional(),
	instancia: z.string().trim().max(120).nullable().optional(),
	phoneNumberId: z.string().trim().max(120).nullable().optional(),
	apiKey: z.string().trim().max(500).optional(),
	limparChave: z.boolean().optional(),
	grupoGeralJid: z.string().trim().max(160).nullable().optional(),
	gruposPorSubgrupo: z.record(z.string().uuid(), z.string().trim().max(160)).optional(),
	enviarLembretes: z.boolean().default(true),
	enviarAvisos: z.boolean().default(true),
	enviarConvitesESenha: z.boolean().default(true),
	enviarModelos: z.boolean().default(true)
});

/**
 * Testar aceita só uma parte da configuração; o que falta vem do que está salvo.
 * O `partial()` sozinho não serve: o campo que falta ganharia o padrão de quem salva.
 */
export const testarConfigWhatsappSchema = salvarConfigWhatsappSchema.partial().extend({
	enviarLembretes: z.boolean().optional(),
	enviarAvisos: z.boolean().optional(),
	enviarConvitesESenha: z.boolean().optional(),
	enviarModelos: z.boolean().optional()
});

export type EntradaConfigWhatsapp = z.infer<typeof salvarConfigWhatsappSchema>;

function whatsappEstaPronto(cfg: {
	provedor: ProvedorWhatsapp;
	baseUrl: string | null;
	instancia: string | null;
	phoneNumberId: string | null;
	apiKey: string | null;
}): boolean {
	switch (cfg.provedor) {
		case 'evolution':
			return Boolean(cfg.baseUrl && cfg.instancia && cfg.apiKey);
		case 'meta_cloud':
			return Boolean(cfg.phoneNumberId && cfg.apiKey);
		case 'uazapi':
			return Boolean(cfg.baseUrl && cfg.apiKey);
		case 'webhook':
			return Boolean(cfg.baseUrl);
		default:
			return false;
	}
}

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
				eq(setting.key, CHAVE_SETTING_WHATSAPP),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);
	return linha ?? null;
}

function limparMapaGrupos(bruto: unknown): Record<string, string> {
	if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return {};
	const saida: Record<string, string> = {};
	for (const [k, v] of Object.entries(bruto as Record<string, unknown>)) {
		if (typeof v === 'string' && v.trim()) {
			saida[k] = v.trim();
		}
	}
	return saida;
}

function parseBanco(value: unknown): WhatsappSettingBanco | null {
	if (!value || typeof value !== 'object') return null;
	const v = value as Record<string, unknown>;
	if (
		typeof v.provedor !== 'string' ||
		!(PROVEDORES_WHATSAPP as readonly string[]).includes(v.provedor)
	) {
		return null;
	}
	return {
		provedor: v.provedor as ProvedorWhatsapp,
		baseUrl: typeof v.baseUrl === 'string' && v.baseUrl.trim() ? v.baseUrl.trim() : null,
		instancia: typeof v.instancia === 'string' && v.instancia.trim() ? v.instancia.trim() : null,
		phoneNumberId:
			typeof v.phoneNumberId === 'string' && v.phoneNumberId.trim() ? v.phoneNumberId.trim() : null,
		apiKeyEnc: typeof v.apiKeyEnc === 'string' && v.apiKeyEnc.trim() ? v.apiKeyEnc.trim() : null,
		grupoGeralJid:
			typeof v.grupoGeralJid === 'string' && v.grupoGeralJid.trim() ? v.grupoGeralJid.trim() : null,
		gruposPorSubgrupo: limparMapaGrupos(v.gruposPorSubgrupo),
		enviarLembretes: v.enviarLembretes !== false,
		enviarAvisos: v.enviarAvisos !== false,
		enviarConvitesESenha: v.enviarConvitesESenha !== false,
		enviarModelos: v.enviarModelos !== false
	};
}

export async function carregarConfigWhatsapp(
	banco: Database,
	teamId: string
): Promise<ConfigWhatsapp> {
	const linha = await lerLinhaBanco(banco, teamId);
	const salvo = linha ? parseBanco(linha.value) : null;
	if (!salvo) {
		return {
			provedor: 'desativado',
			baseUrl: null,
			instancia: null,
			phoneNumberId: null,
			apiKey: null,
			grupoGeralJid: null,
			gruposPorSubgrupo: {},
			enviarLembretes: true,
			enviarAvisos: true,
			enviarConvitesESenha: true,
			enviarModelos: true,
			ativo: false
		};
	}

	const apiKey = descriptografarSegredo(salvo.apiKeyEnc);
	const ativo = whatsappEstaPronto({
		provedor: salvo.provedor,
		baseUrl: salvo.baseUrl,
		instancia: salvo.instancia,
		phoneNumberId: salvo.phoneNumberId,
		apiKey
	});

	return {
		provedor: salvo.provedor,
		baseUrl: salvo.baseUrl,
		instancia: salvo.instancia,
		phoneNumberId: salvo.phoneNumberId,
		apiKey,
		grupoGeralJid: salvo.grupoGeralJid,
		gruposPorSubgrupo: salvo.gruposPorSubgrupo,
		enviarLembretes: salvo.enviarLembretes,
		enviarAvisos: salvo.enviarAvisos,
		enviarConvitesESenha: salvo.enviarConvitesESenha,
		enviarModelos: salvo.enviarModelos,
		ativo
	};
}

/** Resumo seguro para a tela de Integrações (exclusivo Master; chave mascarada). */
export async function lerResumoConfigWhatsappMaster(banco: Database, teamId: string) {
	const linha = await lerLinhaBanco(banco, teamId);
	const cfg = await carregarConfigWhatsapp(banco, teamId);
	return {
		provedor: cfg.provedor,
		baseUrl: cfg.baseUrl ?? '',
		instancia: cfg.instancia ?? '',
		phoneNumberId: cfg.phoneNumberId ?? '',
		temChave: Boolean(cfg.apiKey),
		chaveMascarada: mascararSegredo(cfg.apiKey),
		grupoGeralJid: cfg.grupoGeralJid ?? '',
		gruposPorSubgrupo: cfg.gruposPorSubgrupo,
		enviarLembretes: cfg.enviarLembretes,
		enviarAvisos: cfg.enviarAvisos,
		enviarConvitesESenha: cfg.enviarConvitesESenha,
		enviarModelos: cfg.enviarModelos,
		ativo: cfg.ativo,
		atualizadoEm: linha?.updatedAt?.toISOString() ?? null
	};
}

/** Status não-sensível para a UI de Comunicação, Contas e Notificações. */
export async function lerStatusPublicoWhatsapp(banco: Database, teamId: string) {
	const cfg = await carregarConfigWhatsapp(banco, teamId);
	const meta = metadadoProvedorWhatsapp(cfg.provedor);
	return {
		ativo: cfg.ativo,
		provedor: cfg.ativo ? cfg.provedor : ('desativado' as ProvedorWhatsapp),
		rotulo: meta.rotulo,
		suportaGrupos: cfg.ativo && meta.suportaGrupos,
		enviarLembretes: cfg.ativo && cfg.enviarLembretes,
		enviarAvisos: cfg.ativo && cfg.enviarAvisos,
		enviarConvitesESenha: cfg.ativo && cfg.enviarConvitesESenha,
		enviarModelos: cfg.ativo && cfg.enviarModelos,
		temGrupoGeral: Boolean(cfg.ativo && meta.suportaGrupos && cfg.grupoGeralJid),
		gruposMapeados: cfg.ativo && meta.suportaGrupos ? Object.keys(cfg.gruposPorSubgrupo) : []
	};
}

export async function resolverConfigWhatsappParaTeste(
	banco: Database,
	teamId: string,
	entrada?: Partial<EntradaConfigWhatsapp>
): Promise<{ ok: true; config: ConfigWhatsapp } | { ok: false; erro: string }> {
	const atual = await carregarConfigWhatsapp(banco, teamId);
	if (!entrada || !entrada.provedor) {
		if (!atual.ativo) {
			return { ok: false, erro: 'Configure e salve a conexão WhatsApp antes de testar.' };
		}
		return { ok: true, config: atual };
	}

	const provedor = entrada.provedor;
	let baseUrl = entrada.baseUrl?.trim() || null;
	if (provedor === 'evolution' || provedor === 'uazapi' || provedor === 'webhook') {
		if (!baseUrl) return { ok: false, erro: 'Informe a URL do servidor WhatsApp.' };
		const validada = validarUrlIntegracao(baseUrl);
		if (!validada.ok) return { ok: false, erro: validada.erro };
		baseUrl = validada.url;
	} else if (provedor === 'meta_cloud' && baseUrl) {
		const validada = validarUrlIntegracao(baseUrl, { exigirHttps: true });
		if (!validada.ok) return { ok: false, erro: validada.erro };
		baseUrl = validada.url;
	}

	const instancia = entrada.instancia?.trim() || null;
	const phoneNumberId = entrada.phoneNumberId?.trim() || null;

	let apiKey: string | null = null;
	if (entrada.limparChave) {
		apiKey = null;
	} else if (entrada.apiKey?.trim()) {
		apiKey = entrada.apiKey.trim();
	} else if (atual.provedor === provedor) {
		apiKey = atual.apiKey;
	}

	if (provedor === 'evolution' && (!instancia || !apiKey)) {
		return { ok: false, erro: 'Evolution API exige URL, nome da instância e API Key.' };
	}
	if (provedor === 'meta_cloud' && (!phoneNumberId || !apiKey)) {
		return { ok: false, erro: 'WhatsApp Cloud API exige Phone Number ID e Token de acesso.' };
	}
	if (provedor === 'uazapi' && !apiKey) {
		return { ok: false, erro: 'UAZAPI exige URL e token da instância.' };
	}

	const cfg: ConfigWhatsapp = {
		provedor,
		baseUrl,
		instancia,
		phoneNumberId,
		apiKey,
		grupoGeralJid: entrada.grupoGeralJid?.trim() || null,
		gruposPorSubgrupo: limparMapaGrupos(entrada.gruposPorSubgrupo ?? atual.gruposPorSubgrupo),
		enviarLembretes: entrada.enviarLembretes ?? atual.enviarLembretes,
		enviarAvisos: entrada.enviarAvisos ?? atual.enviarAvisos,
		enviarConvitesESenha: entrada.enviarConvitesESenha ?? atual.enviarConvitesESenha,
		enviarModelos: entrada.enviarModelos ?? atual.enviarModelos,
		ativo: whatsappEstaPronto({ provedor, baseUrl, instancia, phoneNumberId, apiKey })
	};

	return { ok: true, config: cfg };
}

export async function salvarConfigWhatsapp(
	banco: Database,
	args: { teamId: string; actorPersonId: string; entrada: EntradaConfigWhatsapp }
): Promise<
	| { ok: true; resumo: Awaited<ReturnType<typeof lerResumoConfigWhatsappMaster>> }
	| { ok: false; erro: string }
> {
	const { teamId, actorPersonId, entrada } = args;
	const linhaAtual = await lerLinhaBanco(banco, teamId);
	const salvoAtual = linhaAtual ? parseBanco(linhaAtual.value) : null;

	let baseUrl: string | null = entrada.baseUrl?.trim() || null;
	if (
		entrada.provedor === 'evolution' ||
		entrada.provedor === 'uazapi' ||
		entrada.provedor === 'webhook'
	) {
		if (!baseUrl) return { ok: false, erro: 'Informe a URL do servidor WhatsApp.' };
		const validada = validarUrlIntegracao(baseUrl);
		if (!validada.ok) return { ok: false, erro: validada.erro };
		baseUrl = validada.url;
	} else if (entrada.provedor === 'meta_cloud' && baseUrl) {
		const validada = validarUrlIntegracao(baseUrl, { exigirHttps: true });
		if (!validada.ok) return { ok: false, erro: validada.erro };
		baseUrl = validada.url;
	} else if (entrada.provedor === 'desativado') {
		baseUrl = null;
	}

	const instancia = entrada.instancia?.trim() || null;
	const phoneNumberId = entrada.phoneNumberId?.trim() || null;

	let apiKeyEnc: string | null = null;
	if (entrada.provedor === 'desativado' || entrada.limparChave) {
		apiKeyEnc = null;
	} else if (entrada.apiKey?.trim()) {
		apiKeyEnc = criptografarSegredo(entrada.apiKey.trim());
	} else if (salvoAtual && salvoAtual.provedor === entrada.provedor) {
		apiKeyEnc = salvoAtual.apiKeyEnc;
	}

	if (entrada.provedor === 'evolution' && (!instancia || !apiKeyEnc)) {
		return { ok: false, erro: 'Evolution API exige URL, nome da instância e API Key.' };
	}
	if (entrada.provedor === 'meta_cloud' && (!phoneNumberId || !apiKeyEnc)) {
		return { ok: false, erro: 'WhatsApp Cloud API exige Phone Number ID e Token de acesso.' };
	}
	if (entrada.provedor === 'uazapi' && !apiKeyEnc) {
		return { ok: false, erro: 'UAZAPI exige URL e token da instância.' };
	}

	const valor: WhatsappSettingBanco = {
		provedor: entrada.provedor,
		baseUrl,
		instancia,
		phoneNumberId,
		apiKeyEnc,
		grupoGeralJid: entrada.grupoGeralJid?.trim() || null,
		gruposPorSubgrupo: limparMapaGrupos(entrada.gruposPorSubgrupo),
		enviarLembretes: entrada.enviarLembretes,
		enviarAvisos: entrada.enviarAvisos,
		enviarConvitesESenha: entrada.enviarConvitesESenha,
		enviarModelos: entrada.enviarModelos
	};

	const agora = new Date();
	if (linhaAtual) {
		await banco
			.update(setting)
			.set({ value: valor, updatedByPersonId: actorPersonId, updatedAt: agora })
			.where(eq(setting.id, linhaAtual.id));
	} else {
		await banco.insert(setting).values({
			teamId,
			key: CHAVE_SETTING_WHATSAPP,
			value: valor,
			scopeType: 'global',
			scopeId: null,
			updatedByPersonId: actorPersonId,
			updatedAt: agora
		});
	}

	return { ok: true, resumo: await lerResumoConfigWhatsappMaster(banco, teamId) };
}
