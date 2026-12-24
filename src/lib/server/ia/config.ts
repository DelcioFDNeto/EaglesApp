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
	PROVEDORES_IA,
	metadadoProvedorIa,
	tempoLimitePadraoMs,
	type ProvedorIa
} from '$shared/integracoes';
import { configProvedor, provedorEstaPronto, type ConfigProvedor } from './provedor';

/**
 * Configuração persistida de IA por equipe na tabela `setting` (`key = 'ia_config'`).
 *
 * Somente o Master pode ler (mascarado) e editar. A chave de API fica cifrada
 * com AES-256-GCM; nunca sai em respostas HTTP nem vai para a auditoria.
 * Se nada tiver sido configurado no banco, vale o fallback de variáveis de ambiente.
 */

export const CHAVE_SETTING_IA = 'ia_config';

type IaSettingBanco = {
	provedor: ProvedorIa;
	modelo: string;
	baseUrl: string | null;
	apiKeyEnc: string | null;
	esforco: 'low' | 'medium' | 'high';
	timeoutMs: number;
};

export const salvarConfigIaSchema = z
	.object({
		provedor: z.enum(PROVEDORES_IA),
		modelo: z.string().trim().max(160).optional(),
		baseUrl: z.string().trim().max(500).nullable().optional(),
		/** Se omitido ou vazio, mantém a chave já salva (a menos que `limparChave: true`). */
		apiKey: z.string().trim().max(500).optional(),
		limparChave: z.boolean().optional(),
		esforco: z.enum(['low', 'medium', 'high']).default('medium'),
		timeoutMs: z.coerce.number().int().min(5_000).max(120_000).optional()
	})
	.transform((c) => ({ ...c, timeoutMs: c.timeoutMs ?? tempoLimitePadraoMs(c.provedor) }));

export type EntradaConfigIa = z.infer<typeof salvarConfigIaSchema>;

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
				eq(setting.key, CHAVE_SETTING_IA),
				eq(setting.scopeType, 'global'),
				isNull(setting.scopeId)
			)
		)
		.limit(1);
	return linha ?? null;
}

function parseBanco(value: unknown): IaSettingBanco | null {
	if (!value || typeof value !== 'object') return null;
	const v = value as Record<string, unknown>;
	if (
		typeof v.provedor !== 'string' ||
		!(PROVEDORES_IA as readonly string[]).includes(v.provedor)
	) {
		return null;
	}
	const provedor = v.provedor as ProvedorIa;
	const meta = metadadoProvedorIa(provedor);
	return {
		provedor,
		modelo: typeof v.modelo === 'string' && v.modelo.trim() ? v.modelo.trim() : meta.modeloPadrao,
		baseUrl: typeof v.baseUrl === 'string' && v.baseUrl.trim() ? v.baseUrl.trim() : null,
		apiKeyEnc: typeof v.apiKeyEnc === 'string' && v.apiKeyEnc.trim() ? v.apiKeyEnc.trim() : null,
		esforco: v.esforco === 'low' || v.esforco === 'high' ? v.esforco : 'medium',
		timeoutMs:
			typeof v.timeoutMs === 'number' && v.timeoutMs >= 5_000 && v.timeoutMs <= 120_000
				? Math.floor(v.timeoutMs)
				: tempoLimitePadraoMs(provedor)
	};
}

/**
 * Carrega a configuração efetiva de IA para execução no servidor.
 * Prioridade: configuração salva pelo Master no banco → variáveis de ambiente.
 */
export async function carregarConfigIa(banco: Database, teamId: string): Promise<ConfigProvedor> {
	const linha = await lerLinhaBanco(banco, teamId);
	const salvo = linha ? parseBanco(linha.value) : null;
	if (!salvo) {
		return configProvedor();
	}

	const meta = metadadoProvedorIa(salvo.provedor);
	const apiKey = descriptografarSegredo(salvo.apiKeyEnc);
	const baseUrl = salvo.baseUrl || meta.baseUrlPadrao;
	const ativo = provedorEstaPronto({
		IA_PROVEDOR: salvo.provedor,
		IA_MODELO: salvo.modelo,
		baseUrl,
		apiKey
	});

	return {
		IA_PROVEDOR: salvo.provedor,
		IA_MODELO: salvo.modelo,
		IA_ESFORCO: salvo.esforco,
		IA_TIMEOUT_MS: salvo.timeoutMs,
		baseUrl,
		apiKey,
		ativo
	};
}

/** Resumo seguro para a tela de Integrações (exclusivo Master; chave sempre mascarada). */
export async function lerResumoConfigIaMaster(banco: Database, teamId: string) {
	const linha = await lerLinhaBanco(banco, teamId);
	const salvo = linha ? parseBanco(linha.value) : null;

	if (salvo) {
		const chaveAberta = descriptografarSegredo(salvo.apiKeyEnc);
		const meta = metadadoProvedorIa(salvo.provedor);
		const baseUrl = salvo.baseUrl || meta.baseUrlPadrao;
		return {
			origem: 'banco' as const,
			provedor: salvo.provedor,
			modelo: salvo.modelo,
			baseUrl: salvo.baseUrl ?? '',
			esforco: salvo.esforco,
			timeoutMs: salvo.timeoutMs,
			temChave: Boolean(chaveAberta),
			chaveMascarada: mascararSegredo(chaveAberta),
			ativo: provedorEstaPronto({
				IA_PROVEDOR: salvo.provedor,
				IA_MODELO: salvo.modelo,
				baseUrl,
				apiKey: chaveAberta
			}),
			atualizadoEm: linha?.updatedAt?.toISOString() ?? null
		};
	}

	const envCfg = configProvedor();
	return {
		origem: envCfg.IA_PROVEDOR === 'deterministico' ? ('padrao' as const) : ('ambiente' as const),
		provedor: envCfg.IA_PROVEDOR,
		modelo: envCfg.IA_MODELO,
		baseUrl: envCfg.baseUrl ?? '',
		esforco: envCfg.IA_ESFORCO,
		timeoutMs: envCfg.IA_TIMEOUT_MS,
		temChave: Boolean(envCfg.apiKey),
		chaveMascarada: mascararSegredo(envCfg.apiKey),
		ativo: envCfg.ativo,
		atualizadoEm: null
	};
}

/** Metadados públicos (sem URL nem chave) exibidos no Assistente. */
export function statusPublicoIa(cfg: ConfigProvedor) {
	const meta = metadadoProvedorIa(cfg.IA_PROVEDOR);
	return {
		provedor: cfg.ativo ? cfg.IA_PROVEDOR : ('deterministico' as ProvedorIa),
		rotulo: cfg.ativo ? meta.rotulo : metadadoProvedorIa('deterministico').rotulo,
		modelo: cfg.ativo ? cfg.IA_MODELO : 'local',
		ativo: cfg.ativo
	};
}

/**
 * Monta uma `ConfigProvedor` combinando dados de formulário com a chave salva
 * (para testar conexão antes mesmo de salvar).
 */
export async function resolverConfigIaParaTeste(
	banco: Database,
	teamId: string,
	entrada: EntradaConfigIa
): Promise<{ ok: true; config: ConfigProvedor } | { ok: false; erro: string }> {
	const meta = metadadoProvedorIa(entrada.provedor);
	const modelo = entrada.modelo?.trim() || meta.modeloPadrao;

	let baseUrl: string | null = entrada.baseUrl?.trim() || meta.baseUrlPadrao || null;
	if (entrada.provedor !== 'deterministico' && baseUrl) {
		const validada = validarUrlIntegracao(baseUrl);
		if (!validada.ok) return { ok: false, erro: validada.erro };
		baseUrl = validada.url;
	}
	if (meta.exigeBaseUrl && !baseUrl) {
		return { ok: false, erro: 'Informe a URL base do provedor selecionado.' };
	}

	let apiKey: string | null = null;
	if (entrada.limparChave) {
		apiKey = null;
	} else if (entrada.apiKey?.trim()) {
		apiKey = entrada.apiKey.trim();
	} else {
		const atual = await carregarConfigIa(banco, teamId);
		// Só reaproveita a chave salva se o provedor for o mesmo (evita mandar chave Gemini para OpenAI).
		if (atual.IA_PROVEDOR === entrada.provedor) {
			apiKey = atual.apiKey ?? null;
		}
	}

	if (meta.exigeChave && !apiKey) {
		return { ok: false, erro: `Informe a chave de API para ${meta.rotulo}.` };
	}

	return {
		ok: true,
		config: {
			IA_PROVEDOR: entrada.provedor,
			IA_MODELO: modelo,
			IA_ESFORCO: entrada.esforco,
			IA_TIMEOUT_MS: entrada.timeoutMs,
			baseUrl,
			apiKey,
			ativo: provedorEstaPronto({
				IA_PROVEDOR: entrada.provedor,
				IA_MODELO: modelo,
				baseUrl,
				apiKey
			})
		}
	};
}

export async function salvarConfigIa(
	banco: Database,
	args: { teamId: string; actorPersonId: string; entrada: EntradaConfigIa }
): Promise<
	| { ok: true; resumo: Awaited<ReturnType<typeof lerResumoConfigIaMaster>> }
	| { ok: false; erro: string }
> {
	const { teamId, actorPersonId, entrada } = args;
	const meta = metadadoProvedorIa(entrada.provedor);
	const modelo = entrada.modelo?.trim() || meta.modeloPadrao;

	let baseUrl: string | null = entrada.baseUrl?.trim() || null;
	if (entrada.provedor !== 'deterministico' && baseUrl) {
		const validada = validarUrlIntegracao(baseUrl);
		if (!validada.ok) return { ok: false, erro: validada.erro };
		baseUrl = validada.url;
	}
	if (meta.exigeBaseUrl && !(baseUrl || meta.baseUrlPadrao)) {
		return { ok: false, erro: 'Informe a URL base do provedor selecionado.' };
	}

	const linhaAtual = await lerLinhaBanco(banco, teamId);
	const salvoAtual = linhaAtual ? parseBanco(linhaAtual.value) : null;

	let apiKeyEnc: string | null = null;
	if (entrada.provedor === 'deterministico' || entrada.limparChave) {
		apiKeyEnc = null;
	} else if (entrada.apiKey?.trim()) {
		apiKeyEnc = criptografarSegredo(entrada.apiKey.trim());
	} else if (salvoAtual && salvoAtual.provedor === entrada.provedor) {
		apiKeyEnc = salvoAtual.apiKeyEnc;
	}

	if (meta.exigeChave && !apiKeyEnc) {
		return { ok: false, erro: `Informe a chave de API para ${meta.rotulo}.` };
	}

	const valor: IaSettingBanco = {
		provedor: entrada.provedor,
		modelo,
		baseUrl,
		apiKeyEnc,
		esforco: entrada.esforco,
		timeoutMs: entrada.timeoutMs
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
			key: CHAVE_SETTING_IA,
			value: valor,
			scopeType: 'global',
			scopeId: null,
			updatedByPersonId: actorPersonId,
			updatedAt: agora
		});
	}

	return { ok: true, resumo: await lerResumoConfigIaMaster(banco, teamId) };
}
