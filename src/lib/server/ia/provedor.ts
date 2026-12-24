import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { PROVEDORES_IA, metadadoProvedorIa, type ProvedorIa } from '$shared/integracoes';
import { MAX_TEXTO_CONVITE } from '$shared/convite';
import { rodapeDadosConvite, type EntradaTextoEvento } from './motor';
import { baseOllama, cabecalhosOllama, chamarOllama, rodaForaDoServidor } from './ollama';

/**
 * Motor multi-provedor de IA do Eagles App.
 *
 * Suporta:
 *   - `deterministico` (padrão seguro: nada sai do servidor)
 *   - `gemini`         (Google Gemini REST generateContent)
 *   - `openai`         (OpenAI / GPT Chat Completions)
 *   - `anthropic`      (Anthropic / Claude Messages API)
 *   - `groq`           (Groq OpenAI-compatível)
 *   - `openrouter`     (OpenRouter OpenAI-compatível)
 *   - `ollama`         (modelo local, na própria VPS: ver `./ollama`)
 *   - `openai_compat`  (Qualquer servidor OpenAI-compatível: DeepSeek, Mistral, LM Studio, vLLM…)
 *
 * Segurança e privacidade:
 *   - O chat sempre recebe contexto filtrado pelo RBAC e pseudonimizado (`[P1]`).
 *   - Credenciais nunca vão para logs nem em query strings de URL.
 *   - Qualquer falha retorna `{ ok: false }` para fallback automático ao motor determinístico.
 */

const envSchema = z.object({
	IA_PROVEDOR: z.enum(PROVEDORES_IA).default('deterministico'),
	IA_MODELO: z.string().trim().min(1).optional(),
	IA_BASE_URL: z.string().trim().optional(),
	IA_API_KEY: z.string().trim().optional(),
	IA_ESFORCO: z.enum(['low', 'medium', 'high']).default('medium'),
	IA_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(120_000).default(30_000)
});

export type ConfigProvedor = {
	IA_PROVEDOR: ProvedorIa;
	IA_MODELO: string;
	IA_ESFORCO: 'low' | 'medium' | 'high';
	IA_TIMEOUT_MS: number;
	baseUrl?: string | null;
	apiKey?: string | null;
	ativo: boolean;
};

function chaveDoAmbiente(
	provedor: ProvedorIa,
	ambiente: Record<string, string | undefined>
): string | null {
	const generica = ambiente.IA_API_KEY?.trim();
	switch (provedor) {
		case 'anthropic':
			return ambiente.ANTHROPIC_API_KEY?.trim() || generica || null;
		case 'gemini':
			return ambiente.GEMINI_API_KEY?.trim() || ambiente.GOOGLE_API_KEY?.trim() || generica || null;
		case 'openai':
			return ambiente.OPENAI_API_KEY?.trim() || generica || null;
		case 'groq':
			return ambiente.GROQ_API_KEY?.trim() || generica || null;
		case 'openrouter':
			return ambiente.OPENROUTER_API_KEY?.trim() || generica || null;
		case 'ollama':
			return ambiente.OLLAMA_API_KEY?.trim() || generica || null;
		case 'openai_compat':
			return generica || null;
		default:
			return null;
	}
}

function baseUrlDoAmbiente(
	provedor: ProvedorIa,
	ambiente: Record<string, string | undefined>
): string | null {
	const meta = metadadoProvedorIa(provedor);
	if (provedor === 'ollama') {
		return ambiente.OLLAMA_BASE_URL?.trim() || ambiente.IA_BASE_URL?.trim() || meta.baseUrlPadrao;
	}
	return ambiente.IA_BASE_URL?.trim() || meta.baseUrlPadrao;
}

export function configProvedor(
	ambiente: Record<string, string | undefined> = process.env
): ConfigProvedor {
	const parsed = envSchema.safeParse(ambiente);
	const raw = parsed.success ? parsed.data : envSchema.parse({});
	const meta = metadadoProvedorIa(raw.IA_PROVEDOR);
	const modelo =
		raw.IA_MODELO || (raw.IA_PROVEDOR === 'anthropic' ? 'claude-opus-5-5' : meta.modeloPadrao);
	const baseUrl = baseUrlDoAmbiente(raw.IA_PROVEDOR, ambiente);
	const apiKey = chaveDoAmbiente(raw.IA_PROVEDOR, ambiente);
	// Via variável de ambiente, declarar `IA_PROVEDOR` ativa o provedor (credencial
	// pode vir de fora do objeto `ambiente`, como o SDK da Anthropic).
	const ativo = raw.IA_PROVEDOR !== 'deterministico';

	return {
		IA_PROVEDOR: raw.IA_PROVEDOR,
		IA_MODELO: modelo,
		IA_ESFORCO: raw.IA_ESFORCO,
		IA_TIMEOUT_MS: raw.IA_TIMEOUT_MS,
		baseUrl,
		apiKey,
		ativo
	};
}

/** Verifica se a configuração tem os requisitos mínimos para tentar uma chamada externa. */
export function provedorEstaPronto(cfg: {
	IA_PROVEDOR: ProvedorIa;
	IA_MODELO?: string | null;
	baseUrl?: string | null;
	apiKey?: string | null;
}): boolean {
	if (cfg.IA_PROVEDOR === 'deterministico') return false;
	if (!cfg.IA_MODELO?.trim()) return false;
	const meta = metadadoProvedorIa(cfg.IA_PROVEDOR);
	if (meta.exigeBaseUrl && !cfg.baseUrl?.trim() && !meta.baseUrlPadrao) return false;
	if (meta.exigeChave && !cfg.apiKey?.trim()) {
		// Compatibilidade legada: ANTHROPIC_API_KEY pode estar só no ambiente em testes/deploy antigo.
		if (cfg.IA_PROVEDOR === 'anthropic' && process.env.ANTHROPIC_API_KEY?.trim()) return true;
		return false;
	}
	return true;
}

/** O pedaço do cliente Anthropic que usamos — permite injetar um falso nos testes. */
export type ClienteLlm = { beta: { messages: Pick<Anthropic['beta']['messages'], 'create'> } };

export type RespostaLlm =
	/** `cortada`: parou no limite de tamanho ou no meio, sem o modelo terminar. */
	| { ok: true; texto: string; modelo: string; tokens: number; cortada?: boolean }
	| {
			ok: false;
			motivo: 'recusa' | 'indisponivel' | 'vazia' | 'ocupado' | 'cancelada';
			detalhe?: string;
	  };

export type ChamadaLlm = {
	system: string;
	user: string;
	config: ConfigProvedor;
	maxTokens?: number;
	temperatura?: number;
	respostaJson?: boolean;
	/** O formato do JSON, para o modelo local seguir. */
	esquema?: z.ZodType;
	/** Cada pedaço da resposta, assim que chega. Só o modelo local responde aos poucos. */
	aoReceber?: (pedaco: string) => void;
	/** Há gente na frente, com quantas pessoas. Só o modelo local tem fila. */
	aoEsperar?: (naFrente: number) => void;
	/** Quem perguntou desistiu: para de gerar. */
	sinal?: AbortSignal;
	cliente?: ClienteLlm;
	fetchImpl?: typeof fetch;
};

/** O prazo da chamada, ou antes se quem perguntou desistir. */
function prazo({ config, sinal }: ChamadaLlm): AbortSignal {
	const tempo = AbortSignal.timeout(config.IA_TIMEOUT_MS);
	return sinal ? AbortSignal.any([sinal, tempo]) : tempo;
}

/** Extrai mensagem amigável de erro de respostas JSON ou texto de provedores (nunca inclui chaves). */
function extrairMensagemErroProvedor(textoBruto: string): string {
	const limpo = textoBruto.trim();
	if (!limpo) return '';
	try {
		const json = JSON.parse(limpo) as {
			error?: { message?: string } | string;
			message?: string;
			detail?: string;
		};
		const msg =
			(typeof json.error === 'string' ? json.error : json.error?.message) ||
			json.message ||
			json.detail ||
			'';
		if (msg) return msg.replace(/\s+/g, ' ').trim().slice(0, 220);
	} catch {
		// Texto plano
	}
	return limpo.replace(/\s+/g, ' ').slice(0, 180);
}

/** Normaliza a base URL de provedores OpenAI-compatíveis (Groq, OpenAI, OpenRouter, etc.). */
export function normalizarBaseOpenAiCompativel(
	provedor: ProvedorIa,
	baseUrlBruta?: string | null
): string {
	const meta = metadadoProvedorIa(provedor);
	let base = (baseUrlBruta?.trim() || meta.baseUrlPadrao || '').replace(/\/+$/, '');
	if (!base) throw new Error('URL base não configurada.');
	base = base.replace(/\/chat\/completions$/i, '');

	if (provedor === 'groq') {
		if (/\/openai\/v1$/i.test(base)) return base;
		if (/\/openai$/i.test(base)) return `${base}/v1`;
		if (/\/v1$/i.test(base)) return base;
		return `${base}/openai/v1`;
	}
	if (provedor === 'openai') {
		return /\/v1$/i.test(base) ? base : `${base}/v1`;
	}
	if (provedor === 'openrouter') {
		if (/\/api\/v1$/i.test(base) || /\/v1$/i.test(base)) return base;
		if (/\/api$/i.test(base)) return `${base}/v1`;
		return `${base}/api/v1`;
	}
	return base;
}

function normalizarUrlChatCompletions(provedor: ProvedorIa, baseUrlBruta?: string | null): string {
	const raw = (baseUrlBruta?.trim() || '').replace(/\/+$/, '');
	if (raw && /\/chat\/completions$/i.test(raw)) return raw;
	return `${normalizarBaseOpenAiCompativel(provedor, baseUrlBruta)}/chat/completions`;
}

/** Normaliza a base URL da API Google Gemini (evita duplicação de `/v1beta`, `/models` ou `/openai`). */
export function normalizarBaseGemini(baseUrlBruta?: string | null): string {
	const base = (baseUrlBruta?.trim() || 'https://generativelanguage.googleapis.com').replace(
		/\/+$/,
		''
	);
	return base.replace(/\/v1(?:beta)?(?:\/(?:openai|models))?$/i, '');
}

function normalizarBaseAnthropic(baseUrlBruta?: string | null): string {
	const base = (baseUrlBruta?.trim() || 'https://api.anthropic.com').replace(/\/+$/, '');
	return base.replace(/\/v1(?:\/messages)?$/i, '');
}

function extrairTextoOpenAi(conteudo: unknown): string {
	if (typeof conteudo === 'string') return conteudo.trim();
	if (Array.isArray(conteudo)) {
		return conteudo
			.map((p) => {
				if (typeof p === 'string') return p;
				if (
					p &&
					typeof p === 'object' &&
					'text' in p &&
					typeof (p as { text?: unknown }).text === 'string'
				) {
					return (p as { text: string }).text;
				}
				return '';
			})
			.join('\n')
			.trim();
	}
	return '';
}

async function chamarOpenAiCompativel(params: ChamadaLlm): Promise<RespostaLlm> {
	const {
		config,
		system,
		user,
		maxTokens = 2048,
		temperatura = 0.3,
		respostaJson = false
	} = params;
	const fetchFn = params.fetchImpl ?? fetch;
	const url = normalizarUrlChatCompletions(config.IA_PROVEDOR, config.baseUrl);

	const headers: Record<string, string> = {
		'Content-Type': 'application/json'
	};
	if (config.apiKey?.trim()) {
		headers.Authorization = `Bearer ${config.apiKey.trim()}`;
	}
	if (config.IA_PROVEDOR === 'openrouter') {
		headers['HTTP-Referer'] = process.env.PUBLIC_ORIGIN?.trim() || 'https://eagles-app.local';
		headers['X-Title'] = 'Eagles App';
	}

	const body: Record<string, unknown> = {
		model: config.IA_MODELO,
		messages: [
			{ role: 'system', content: system },
			{ role: 'user', content: user }
		],
		max_tokens: maxTokens,
		temperature: temperatura
	};
	if (respostaJson) {
		body.response_format = { type: 'json_object' };
	}

	const res = await fetchFn(url, {
		method: 'POST',
		headers,
		body: JSON.stringify(body),
		signal: prazo(params)
	});

	if (!res.ok) {
		const textoBruto = await res.text().catch(() => '');
		const msgProvedor = extrairMensagemErroProvedor(textoBruto);
		console.error(
			`[IA:${config.IA_PROVEDOR}] HTTP ${res.status} (${url} · modelo=${config.IA_MODELO})${msgProvedor ? `: ${msgProvedor}` : ''}`
		);
		return {
			ok: false,
			motivo: 'indisponivel',
			detalhe:
				res.status === 401 || res.status === 403
					? `Chave de API inválida ou sem permissão${msgProvedor ? ` (${msgProvedor})` : '.'}`
					: res.status === 404
						? `Modelo ou endpoint não encontrado (HTTP 404)${msgProvedor ? `: ${msgProvedor}` : '.'} Clique em “Carregar modelos da conta” para escolher um modelo ativo.`
						: res.status === 429
							? `Limite de requisições do provedor atingido${msgProvedor ? ` (${msgProvedor})` : '.'}`
							: `Provedor retornou HTTP ${res.status}${msgProvedor ? `: ${msgProvedor}` : '.'}`
		};
	}

	const data = (await res.json().catch(() => null)) as {
		model?: string;
		choices?: Array<{
			finish_reason?: string;
			message?: { content?: unknown; refusal?: string | null };
		}>;
		usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
	} | null;

	const escolha = data?.choices?.[0];
	if (escolha?.message?.refusal || escolha?.finish_reason === 'content_filter') {
		return { ok: false, motivo: 'recusa' };
	}

	const texto = extrairTextoOpenAi(escolha?.message?.content);
	if (!texto) return { ok: false, motivo: 'vazia', detalhe: 'O modelo retornou resposta vazia.' };

	const tokens =
		data?.usage?.total_tokens ??
		(data?.usage?.prompt_tokens ?? 0) + (data?.usage?.completion_tokens ?? 0);

	return {
		ok: true,
		texto,
		modelo: data?.model || config.IA_MODELO,
		tokens
	};
}

async function chamarGemini(params: ChamadaLlm): Promise<RespostaLlm> {
	const {
		config,
		system,
		user,
		maxTokens = 2048,
		temperatura = 0.3,
		respostaJson = false
	} = params;
	const fetchFn = params.fetchImpl ?? fetch;
	const apiKey = config.apiKey?.trim();
	if (!apiKey) {
		return {
			ok: false,
			motivo: 'indisponivel',
			detalhe: 'Chave da API do Gemini não configurada.'
		};
	}

	const base = normalizarBaseGemini(config.baseUrl);
	const modeloLimpo = config.IA_MODELO.replace(/^models\//, '');
	const url = `${base}/v1beta/models/${encodeURIComponent(modeloLimpo)}:generateContent`;

	const body: Record<string, unknown> = {
		systemInstruction: { parts: [{ text: system }] },
		contents: [{ role: 'user', parts: [{ text: user }] }],
		generationConfig: {
			maxOutputTokens: maxTokens,
			temperature: temperatura,
			...(respostaJson ? { responseMimeType: 'application/json' } : {})
		}
	};

	const res = await fetchFn(url, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'x-goog-api-key': apiKey
		},
		body: JSON.stringify(body),
		signal: prazo(params)
	});

	if (!res.ok) {
		const textoBruto = await res.text().catch(() => '');
		const msgProvedor = extrairMensagemErroProvedor(textoBruto);
		console.error(
			`[IA:gemini] HTTP ${res.status} (${url} · modelo=${modeloLimpo})${msgProvedor ? `: ${msgProvedor}` : ''}`
		);
		return {
			ok: false,
			motivo: 'indisponivel',
			detalhe:
				res.status === 400 || res.status === 401 || res.status === 403
					? `Chave Gemini inválida ou requisição recusada${msgProvedor ? `: ${msgProvedor}` : '.'}`
					: res.status === 404
						? `Modelo “${modeloLimpo}” indisponível nesta chave (HTTP 404)${msgProvedor ? `: ${msgProvedor}` : '.'} Clique em “Carregar modelos da conta” para escolher um modelo ativo.`
						: res.status === 429
							? `Limite de cota do Google Gemini atingido${msgProvedor ? ` (${msgProvedor})` : '.'}`
							: `Google Gemini retornou HTTP ${res.status}${msgProvedor ? `: ${msgProvedor}` : '.'}`
		};
	}

	const data = (await res.json().catch(() => null)) as {
		candidates?: Array<{
			finishReason?: string;
			content?: { parts?: Array<{ text?: string }> };
		}>;
		usageMetadata?: {
			totalTokenCount?: number;
			promptTokenCount?: number;
			candidatesTokenCount?: number;
		};
	} | null;

	const candidato = data?.candidates?.[0];
	if (candidato?.finishReason === 'SAFETY' || candidato?.finishReason === 'RECITATION') {
		return { ok: false, motivo: 'recusa' };
	}

	const texto = (candidato?.content?.parts ?? [])
		.map((p) => p.text ?? '')
		.join('\n')
		.trim();
	if (!texto) return { ok: false, motivo: 'vazia', detalhe: 'Gemini retornou resposta vazia.' };

	const tokens =
		data?.usageMetadata?.totalTokenCount ??
		(data?.usageMetadata?.promptTokenCount ?? 0) + (data?.usageMetadata?.candidatesTokenCount ?? 0);

	return {
		ok: true,
		texto,
		modelo: modeloLimpo,
		tokens
	};
}

async function chamarAnthropic(params: ChamadaLlm): Promise<RespostaLlm> {
	const { config, system, user, maxTokens = 4096 } = params;

	// Caminho com cliente injetado (preserva compatibilidade com testes unitários existentes).
	if (params.cliente) {
		const resposta = await params.cliente.beta.messages.create(
			{
				model: config.IA_MODELO,
				max_tokens: maxTokens,
				betas: ['server-side-fallback-2026-07-01'],
				fallbacks: 'default',
				output_config: { effort: config.IA_ESFORCO },
				system,
				messages: [{ role: 'user', content: user }]
			},
			{ timeout: config.IA_TIMEOUT_MS }
		);
		if (resposta.stop_reason === 'refusal') return { ok: false, motivo: 'recusa' };
		const texto = resposta.content
			.flatMap((b) => (b.type === 'text' ? [b.text] : []))
			.join('\n')
			.trim();
		if (!texto) return { ok: false, motivo: 'vazia' };
		return {
			ok: true,
			texto,
			modelo: resposta.model,
			tokens: resposta.usage.input_tokens + resposta.usage.output_tokens
		};
	}

	const apiKey = config.apiKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim();
	if (!apiKey) {
		return {
			ok: false,
			motivo: 'indisponivel',
			detalhe: 'Chave da API da Anthropic não configurada.'
		};
	}

	const fetchFn = params.fetchImpl ?? fetch;
	const base = normalizarBaseAnthropic(config.baseUrl);
	const res = await fetchFn(`${base}/v1/messages`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'x-api-key': apiKey,
			'anthropic-version': '2023-06-01'
		},
		body: JSON.stringify({
			model: config.IA_MODELO,
			max_tokens: maxTokens,
			system,
			messages: [{ role: 'user', content: user }]
		}),
		signal: prazo(params)
	});

	if (!res.ok) {
		const textoBruto = await res.text().catch(() => '');
		const msgProvedor = extrairMensagemErroProvedor(textoBruto);
		console.error(
			`[IA:anthropic] HTTP ${res.status} (modelo=${config.IA_MODELO})${msgProvedor ? `: ${msgProvedor}` : ''}`
		);
		return {
			ok: false,
			motivo: 'indisponivel',
			detalhe:
				res.status === 401 || res.status === 403
					? `Chave da Anthropic inválida ou sem permissão${msgProvedor ? `: ${msgProvedor}` : '.'}`
					: res.status === 404
						? `Modelo “${config.IA_MODELO}” não encontrado na Anthropic${msgProvedor ? `: ${msgProvedor}` : '.'}`
						: res.status === 429
							? 'Limite de uso da Anthropic atingido.'
							: `Anthropic retornou HTTP ${res.status}${msgProvedor ? `: ${msgProvedor}` : '.'}`
		};
	}

	const data = (await res.json().catch(() => null)) as {
		model?: string;
		stop_reason?: string;
		content?: Array<{ type?: string; text?: string }>;
		usage?: { input_tokens?: number; output_tokens?: number };
	} | null;

	if (data?.stop_reason === 'refusal') return { ok: false, motivo: 'recusa' };

	const texto = (data?.content ?? [])
		.flatMap((b) => (b.type === 'text' && typeof b.text === 'string' ? [b.text] : []))
		.join('\n')
		.trim();
	if (!texto) return { ok: false, motivo: 'vazia', detalhe: 'Claude retornou resposta vazia.' };

	return {
		ok: true,
		texto,
		modelo: data?.model || config.IA_MODELO,
		tokens: (data?.usage?.input_tokens ?? 0) + (data?.usage?.output_tokens ?? 0)
	};
}

/**
 * Executa uma chamada padronizada ao provedor configurado.
 * Nunca lança: falhas retornam `{ ok: false }` para fallback seguro.
 */
export async function gerarRespostaLlm(params: ChamadaLlm): Promise<RespostaLlm> {
	const { config } = params;
	if (!config.ativo || config.IA_PROVEDOR === 'deterministico') {
		return { ok: false, motivo: 'indisponivel', detalhe: 'Nenhum provedor externo ativo.' };
	}

	try {
		switch (config.IA_PROVEDOR) {
			case 'gemini':
				return await chamarGemini(params);
			case 'anthropic':
				return await chamarAnthropic(params);
			case 'openai':
			case 'groq':
			case 'openrouter':
			case 'openai_compat':
				return await chamarOpenAiCompativel(params);
			case 'ollama':
				return await chamarOllama(params);
			default:
				return { ok: false, motivo: 'indisponivel' };
		}
	} catch (erro) {
		if (params.sinal?.aborted) return { ok: false, motivo: 'cancelada' };
		if (erro instanceof Anthropic.AuthenticationError) {
			console.error('[IA] credencial do provedor inválida ou ausente');
			return { ok: false, motivo: 'indisponivel', detalhe: 'Credencial inválida.' };
		}
		if (erro instanceof Anthropic.RateLimitError) {
			console.warn('[IA] limite de uso do provedor atingido');
			return { ok: false, motivo: 'indisponivel', detalhe: 'Limite de uso atingido.' };
		}
		const msg = erro instanceof Error ? erro.message : String(erro);
		const isTimeout = msg.includes('Timeout') || msg.includes('aborted');
		console.error(`[IA:${config.IA_PROVEDOR}] falha na chamada:`, isTimeout ? 'timeout' : msg);
		return {
			ok: false,
			motivo: 'indisponivel',
			detalhe: isTimeout
				? 'Tempo limite esgotado ao conectar ao provedor de IA.'
				: 'Não foi possível conectar ao servidor do provedor de IA.'
		};
	}
}

function extrairJson<T>(texto: string, schema: z.ZodType<T>): T | null {
	const limpo = texto
		.trim()
		.replace(/^```(?:json)?\s*/i, '')
		.replace(/\s*```$/i, '')
		.trim();
	const inicio = limpo.indexOf('{');
	const fim = limpo.lastIndexOf('}');
	if (inicio === -1 || fim <= inicio) return null;
	try {
		const bruto = JSON.parse(limpo.slice(inicio, fim + 1));
		const parsed = schema.safeParse(bruto);
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}

const avisoLlmSchema = z.object({
	tituloSugerido: z.string().trim().min(2).max(160),
	textoApp: z.string().trim().min(5).max(4000),
	textoWhatsapp: z.string().trim().min(5).max(4000)
});

/**
 * Redige um aviso natural (versão app + versão WhatsApp) usando o LLM configurado.
 */
export async function redigirAvisoComLlm(
	params: {
		tema: string;
		detalhes: string;
		tom: 'acolhedor' | 'objetivo' | 'lembrete';
		publico?: string;
	},
	opcoes: { config: ConfigProvedor; fetchImpl?: typeof fetch }
): Promise<
	| {
			ok: true;
			resultado: { tituloSugerido: string; textoApp: string; textoWhatsapp: string };
			modelo: string;
			tokens: number;
	  }
	| { ok: false }
> {
	const res = await gerarRespostaLlm({
		config: opcoes.config,
		fetchImpl: opcoes.fetchImpl,
		respostaJson: true,
		esquema: avisoLlmSchema,
		temperatura: 0.4,
		maxTokens: 1200,
		system:
			'Você redige comunicados claros, acolhedores e sem clichês em português do Brasil para os Eagles (grupo de jovens de igreja). ' +
			'Responda APENAS com um objeto JSON válido contendo exatamente as chaves: "tituloSugerido", "textoApp", "textoWhatsapp". ' +
			'No "textoWhatsapp", use formatação leve do WhatsApp (*negrito* quando ajudar), sem excesso de emojis. ' +
			'Não invente datas, horários, valores ou locais que não estejam nos detalhes fornecidos.',
		user: JSON.stringify({
			tema: params.tema,
			detalhes: params.detalhes,
			tom: params.tom,
			publico: params.publico || 'toda a equipe'
		})
	});

	if (!res.ok) return { ok: false };
	const parsed = extrairJson(res.texto, avisoLlmSchema);
	if (!parsed) return { ok: false };
	return { ok: true, resultado: parsed, modelo: res.modelo, tokens: res.tokens };
}

const textoEventoLlmSchema = z.object({
	texto: z.string().trim().min(15).max(MAX_TEXTO_CONVITE)
});

/**
 * Gera texto inédito de convite ou descrição de evento usando o LLM configurado
 * da equipe. Usa o texto base como referência de estilo, mas obriga a variar
 * abertura, vocabulário e estrutura em relação às versões anteriores.
 */
export async function gerarTextoEventoComLlm(
	entrada: EntradaTextoEvento,
	opcoes: { config: ConfigProvedor; fetchImpl?: typeof fetch }
): Promise<{ ok: true; texto: string; modelo: string; tokens: number } | { ok: false }> {
	const rodape = entrada.tipo === 'convite' ? rodapeDadosConvite(entrada) : [];
	const guiasTom: Record<EntradaTextoEvento['tom'], string> = {
		acolhedor: 'acolhedor, leve, próximo e caloroso (foco em comunhão, amizade e Palavra)',
		animado: 'animado, vibrante e convidativo, com energia jovem sem soar forçado',
		direto: 'curto, claro e objetivo (2 a 3 linhas antes das informações), sem rodeios'
	};

	const evitar = [
		...(entrada.anteriores ?? []),
		...(entrada.textoAnterior ? [entrada.textoAnterior] : [])
	]
		.map((t) => t.trim())
		.filter(Boolean)
		.slice(-5);

	const system =
		entrada.tipo === 'convite'
			? 'Você escreve convites naturais e acolhedores em português do Brasil para os Eagles (comunidade jovem cristã). ' +
				'Responda APENAS com um objeto JSON válido contendo exatamente a chave: { "texto": "..." }. ' +
				'Use o textoBase (se fornecido) apenas como inspiração de estilo e identidade ("águias", clima leve, convidar amigos), ' +
				'MAS SEMPRE crie uma versão NOVA e claramente diferente em abertura, frases e fechamento. ' +
				'NUNCA repita nem parafraseie quase igual nenhum texto listado em "evitar". ' +
				'Preserve no final do texto, EXATAMENTE como fornecidas, todas as linhas de "rodapeObrigatorio" (se houver), sem inventar data, horário, local ou link. ' +
				'Use no máximo 2 a 3 emojis no parágrafo de abertura (além dos emojis do rodapé). Máximo 1800 caracteres.'
			: 'Você escreve descrições claras e convidativas em português do Brasil para eventos dos Eagles (comunidade jovem cristã). ' +
				'Responda APENAS com um objeto JSON válido contendo exatamente a chave: { "texto": "..." }. ' +
				'Escreva entre 2 e 4 frases naturais (sem listas extensas nem clichês) explicando o clima do encontro e incentivando a confirmação de presença. ' +
				'SEMPRE crie uma versão nova e diferente de qualquer texto listado em "evitar". ' +
				'Não invente horários, endereços, valores ou atividades que não estejam nos dados fornecidos. Máximo 900 caracteres.';

	const user = JSON.stringify({
		tipo: entrada.tipo,
		titulo: entrada.titulo,
		tipoEvento: entrada.tipoEvento ?? (entrada.ehPg ? 'PG (Pequeno Grupo)' : null),
		ehPg: Boolean(entrada.ehPg),
		tom: `${entrada.tom} — ${guiasTom[entrada.tom]}`,
		local: entrada.local ?? null,
		localUrl: entrada.localUrl ?? null,
		descricaoAtual: entrada.descricao ?? null,
		textoBase: entrada.textoBase ?? null,
		rodapeObrigatorio: rodape,
		evitar,
		variacao: entrada.variacao ?? 0
	});

	const res = await gerarRespostaLlm({
		config: opcoes.config,
		fetchImpl: opcoes.fetchImpl,
		respostaJson: true,
		esquema: textoEventoLlmSchema,
		temperatura: 0.92,
		maxTokens: 900,
		system,
		user
	});

	if (!res.ok) return { ok: false };
	const parsed = extrairJson(res.texto, textoEventoLlmSchema);
	if (!parsed) return { ok: false };

	let texto = parsed.texto.trim();
	// Garante que nenhuma linha do rodapé (data, horário, local, link do Maps) foi perdida pelo LLM.
	if (entrada.tipo === 'convite' && rodape.length > 0) {
		const faltantes = rodape.filter((linha) => !texto.includes(linha));
		if (faltantes.length > 0) {
			texto = `${texto}\n${faltantes.join('\n')}`.trim();
		}
	}

	const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
	if (evitar.some((ant) => norm(ant) === norm(texto))) {
		return { ok: false };
	}

	return {
		ok: true,
		texto: Array.from(texto).slice(0, MAX_TEXTO_CONVITE).join(''),
		modelo: res.modelo,
		tokens: res.tokens
	};
}

const ataLlmSchema = z.object({
	resumo: z.string().trim().min(5).max(3000),
	decisoes: z.array(z.string().trim().min(2).max(400)).max(30),
	tarefas: z
		.array(
			z.object({
				descricao: z.string().trim().min(2).max(300),
				responsavelSugerido: z.string().trim().max(80).nullable().optional().default(null)
			})
		)
		.max(30)
});

/**
 * Resume uma ata de reunião e extrai decisões + lista de tarefas usando o LLM configurado.
 */
export async function resumirAtaComLlm(
	textoAta: string,
	opcoes: { config: ConfigProvedor; fetchImpl?: typeof fetch }
): Promise<
	| {
			ok: true;
			resultado: {
				resumo: string;
				decisoes: string[];
				tarefas: Array<{ descricao: string; responsavelSugerido: string | null }>;
			};
			modelo: string;
			tokens: number;
	  }
	| { ok: false }
> {
	const res = await gerarRespostaLlm({
		config: opcoes.config,
		fetchImpl: opcoes.fetchImpl,
		respostaJson: true,
		esquema: ataLlmSchema,
		temperatura: 0.2,
		maxTokens: 1600,
		system:
			'Você organiza atas de reunião em português do Brasil para o app Eagles. ' +
			'Responda APENAS com um JSON válido com exatamente as chaves: ' +
			'"resumo" (string curta de 1 a 3 frases), ' +
			'"decisoes" (array de strings com decisões tomadas), ' +
			'"tarefas" (array de objetos { "descricao": string, "responsavelSugerido": string | null }). ' +
			'Não invente decisões nem tarefas que não estejam na ata.',
		user: textoAta
	});

	if (!res.ok) return { ok: false };
	const parsed = extrairJson(res.texto, ataLlmSchema);
	if (!parsed) return { ok: false };
	return {
		ok: true,
		resultado: {
			resumo: parsed.resumo,
			decisoes: parsed.decisoes,
			tarefas: parsed.tarefas.map((t) => ({
				descricao: t.descricao,
				responsavelSugerido: t.responsavelSugerido ?? null
			}))
		},
		modelo: res.modelo,
		tokens: res.tokens
	};
}

/**
 * Testa conectividade e credenciais de um provedor de IA (uso exclusivo do Master).
 */
export async function testarConexaoIa(
	config: ConfigProvedor,
	fetchImpl?: typeof fetch
): Promise<{
	ok: boolean;
	latenciaMs: number;
	provedor: ProvedorIa;
	modelo: string;
	resposta?: string;
	erro?: string;
}> {
	const inicio = Date.now();
	if (config.IA_PROVEDOR === 'deterministico') {
		return {
			ok: true,
			latenciaMs: 0,
			provedor: 'deterministico',
			modelo: 'local',
			resposta: 'Motor local ativo (nenhuma conexão externa necessária).'
		};
	}

	const res = await gerarRespostaLlm({
		config: { ...config, ativo: true },
		system: 'Responda de forma mínima em português.',
		user: 'Responda apenas: Conexão OK.',
		maxTokens: 128,
		temperatura: 0,
		fetchImpl
	});

	const latenciaMs = Date.now() - inicio;
	if (!res.ok) {
		return {
			ok: false,
			latenciaMs,
			provedor: config.IA_PROVEDOR,
			modelo: config.IA_MODELO,
			erro: res.detalhe ?? 'Falha ao conectar com o provedor de IA.'
		};
	}

	return {
		ok: true,
		latenciaMs,
		provedor: config.IA_PROVEDOR,
		modelo: res.modelo,
		resposta: res.texto.slice(0, 120)
	};
}

/**
 * Consulta ao vivo os modelos efetivamente disponíveis para a chave/servidor
 * informado pelo Master, evitando erros 404 por modelo descontinuado ou restrito.
 */
export async function listarModelosIa(
	config: ConfigProvedor,
	fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; modelos: string[]; erro?: string }> {
	if (config.IA_PROVEDOR === 'deterministico') {
		return { ok: true, modelos: ['local'] };
	}

	try {
		if (config.IA_PROVEDOR === 'gemini') {
			const apiKey = config.apiKey?.trim();
			if (!apiKey) return { ok: false, modelos: [], erro: 'Informe a chave da API Gemini.' };
			const base = normalizarBaseGemini(config.baseUrl);
			const res = await fetchImpl(`${base}/v1beta/models?pageSize=100`, {
				headers: { 'x-goog-api-key': apiKey },
				signal: AbortSignal.timeout(config.IA_TIMEOUT_MS)
			});
			if (!res.ok) {
				const msg = extrairMensagemErroProvedor(await res.text().catch(() => ''));
				return {
					ok: false,
					modelos: [],
					erro: `Google Gemini retornou HTTP ${res.status}${msg ? `: ${msg}` : '.'}`
				};
			}
			const data = (await res.json().catch(() => null)) as {
				models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
			} | null;
			const modelos = (data?.models ?? [])
				.filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
				.map((m) => (m.name ?? '').replace(/^models\//, '').trim())
				.filter((id) => Boolean(id) && !/embedding|imagen|veo|aqa|tts/i.test(id))
				.sort((a, b) => b.localeCompare(a));
			return { ok: true, modelos };
		}

		if (config.IA_PROVEDOR === 'ollama') {
			const res = await fetchImpl(`${baseOllama(config.baseUrl)}/api/tags`, {
				headers: cabecalhosOllama(config),
				signal: AbortSignal.timeout(config.IA_TIMEOUT_MS)
			});
			if (!res.ok) {
				const msg = extrairMensagemErroProvedor(await res.text().catch(() => ''));
				return {
					ok: false,
					modelos: [],
					erro: `Ollama retornou HTTP ${res.status}${msg ? `: ${msg}` : '.'}`
				};
			}
			const data = (await res.json().catch(() => null)) as {
				models?: Array<{ name?: string; remote_host?: string; capabilities?: string[] }>;
			} | null;
			// Só o que está baixado (nada da nuvem do Ollama) e sabe conversar.
			const modelos = (data?.models ?? [])
				.filter((m) => !m.remote_host && (m.capabilities?.includes('completion') ?? true))
				.map((m) => m.name?.trim() ?? '')
				.filter((nome) => nome && !rodaForaDoServidor(null, nome))
				.sort();
			return { ok: true, modelos };
		}

		if (config.IA_PROVEDOR === 'anthropic') {
			const apiKey = config.apiKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim();
			if (!apiKey) return { ok: false, modelos: [], erro: 'Informe a chave da API Anthropic.' };
			const base = normalizarBaseAnthropic(config.baseUrl);
			const res = await fetchImpl(`${base}/v1/models`, {
				headers: {
					'x-api-key': apiKey,
					'anthropic-version': '2023-06-01'
				},
				signal: AbortSignal.timeout(config.IA_TIMEOUT_MS)
			});
			if (!res.ok) {
				const msg = extrairMensagemErroProvedor(await res.text().catch(() => ''));
				return {
					ok: false,
					modelos: [],
					erro: `Anthropic retornou HTTP ${res.status}${msg ? `: ${msg}` : '.'}`
				};
			}
			const data = (await res.json().catch(() => null)) as {
				data?: Array<{ id?: string }>;
			} | null;
			const modelos = (data?.data ?? []).map((m) => m.id?.trim() ?? '').filter(Boolean);
			return { ok: true, modelos };
		}

		// OpenAI, Groq, OpenRouter, OpenAI-compatível
		const base = normalizarBaseOpenAiCompativel(config.IA_PROVEDOR, config.baseUrl);
		const headers: Record<string, string> = {};
		if (config.apiKey?.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;
		const res = await fetchImpl(`${base}/models`, {
			headers,
			signal: AbortSignal.timeout(config.IA_TIMEOUT_MS)
		});
		if (!res.ok) {
			const msg = extrairMensagemErroProvedor(await res.text().catch(() => ''));
			return {
				ok: false,
				modelos: [],
				erro: `Provedor retornou HTTP ${res.status}${msg ? `: ${msg}` : '.'}`
			};
		}
		const data = (await res.json().catch(() => null)) as {
			data?: Array<{ id?: string; active?: boolean }>;
		} | null;
		const modelos = (data?.data ?? [])
			.filter((m) => m.active !== false)
			.map((m) => m.id?.trim() ?? '')
			.filter(
				(id) =>
					Boolean(id) &&
					!/whisper|tts|audio|embedding|moderation|dall-e|guard|safeguard|orpheus|playai/i.test(id)
			)
			.sort();
		return { ok: true, modelos };
	} catch (erro) {
		const msg = erro instanceof Error ? erro.message : String(erro);
		return {
			ok: false,
			modelos: [],
			erro:
				msg.includes('Timeout') || msg.includes('aborted')
					? 'Tempo limite esgotado ao listar modelos.'
					: 'Não foi possível alcançar o servidor do provedor para listar os modelos.'
		};
	}
}
