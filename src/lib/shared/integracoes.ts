/**
 * Catálogo compartilhado (cliente e servidor) dos provedores de IA e WhatsApp
 * configuráveis exclusivamente pelo administrador do sistema (Master).
 *
 * Contém apenas metadados públicos (rótulos, modelos sugeridos, URLs padrão).
 * Nenhuma credencial ou segredo vive aqui.
 */

import { MODELOS_LOCAIS } from './modelo-local';

export const PROVEDORES_IA = [
	'deterministico',
	'gemini',
	'openai',
	'anthropic',
	'groq',
	'openrouter',
	'ollama',
	'openai_compat'
] as const;

export type ProvedorIa = (typeof PROVEDORES_IA)[number];

export type MetadadoProvedorIa = {
	id: ProvedorIa;
	rotulo: string;
	descricao: string;
	/** As mensagens saem do nosso servidor. */
	sai: boolean;
	/** O que o serviço faz com o que recebe, quando isso pede uma decisão de quem configura. */
	cuidado?: string;
	modeloPadrao: string;
	modelosSugeridos: readonly string[];
	baseUrlPadrao: string | null;
	exigeChave: boolean;
	exigeBaseUrl: boolean;
	permiteBaseUrlPersonalizada: boolean;
	placeholderChave: string;
};

export const CATALOGO_PROVEDORES_IA: ReadonlyArray<MetadadoProvedorIa> = [
	{
		id: 'deterministico',
		rotulo: 'O próprio app',
		descricao:
			'Responde na hora com os dados da equipe: agenda, escala, tarefas, contribuições e caixa. Não conversa sobre outros assuntos.',
		sai: false,
		modeloPadrao: 'local',
		modelosSugeridos: [],
		baseUrlPadrao: null,
		exigeChave: false,
		exigeBaseUrl: false,
		permiteBaseUrlPersonalizada: false,
		placeholderChave: ''
	},
	{
		id: 'gemini',
		rotulo: 'Google Gemini',
		descricao: 'API oficial do Google AI Studio (rápido e com camada gratuita disponível).',
		sai: true,
		cuidado:
			'Na cota gratuita, o Google usa o que recebe para melhorar os produtos dele, e pessoas podem ler as mensagens. Com o faturamento ligado na conta, não.',
		modeloPadrao: 'gemini-flash-latest',
		modelosSugeridos: [
			'gemini-flash-latest',
			'gemini-3.8-flash',
			'gemini-3.5-flash-lite',
			'gemini-2.5-flash',
			'gemini-2.5-pro'
		],
		baseUrlPadrao: 'https://generativelanguage.googleapis.com',
		exigeChave: true,
		exigeBaseUrl: false,
		permiteBaseUrlPersonalizada: true,
		placeholderChave: 'AIzaSy...'
	},
	{
		id: 'openai',
		rotulo: 'OpenAI (GPT)',
		descricao: 'Modelos GPT oficiais da OpenAI via Chat Completions.',
		sai: true,
		modeloPadrao: 'gpt-4o-mini',
		modelosSugeridos: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
		baseUrlPadrao: 'https://api.openai.com/v1',
		exigeChave: true,
		exigeBaseUrl: false,
		permiteBaseUrlPersonalizada: true,
		placeholderChave: 'sk-proj-...'
	},
	{
		id: 'anthropic',
		rotulo: 'Anthropic (Claude)',
		descricao: 'Modelos Claude via API oficial da Anthropic.',
		sai: true,
		modeloPadrao: 'claude-sonnet-4-5',
		modelosSugeridos: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-5'],
		baseUrlPadrao: 'https://api.anthropic.com',
		exigeChave: true,
		exigeBaseUrl: false,
		permiteBaseUrlPersonalizada: true,
		placeholderChave: 'sk-ant-...'
	},
	{
		id: 'groq',
		rotulo: 'Groq',
		descricao: 'Inferência ultrarrápida para modelos abertos (Llama, GPT-OSS, Qwen).',
		sai: true,
		modeloPadrao: 'llama-3.3-70b-versatile',
		modelosSugeridos: [
			'llama-3.3-70b-versatile',
			'llama-3.1-8b-instant',
			'openai/gpt-oss-120b',
			'openai/gpt-oss-20b',
			'qwen/qwen3-32b'
		],
		baseUrlPadrao: 'https://api.groq.com/openai/v1',
		exigeChave: true,
		exigeBaseUrl: false,
		permiteBaseUrlPersonalizada: true,
		placeholderChave: 'gsk_...'
	},
	{
		id: 'openrouter',
		rotulo: 'OpenRouter',
		descricao: 'Gateway único para centenas de modelos (Gemini, GPT, Claude, DeepSeek, Llama).',
		sai: true,
		cuidado:
			'O app só aceita quem não guarda as mensagens. Se o modelo escolhido não tiver ninguém assim, o teste de conexão falha.',
		modeloPadrao: 'google/gemini-2.5-flash',
		modelosSugeridos: [
			'google/gemini-2.5-flash',
			'openai/gpt-4o-mini',
			'anthropic/claude-sonnet-4.5',
			'deepseek/deepseek-chat-v3-0324',
			'meta-llama/llama-3.3-70b-instruct'
		],
		baseUrlPadrao: 'https://openrouter.ai/api/v1',
		exigeChave: true,
		exigeBaseUrl: false,
		permiteBaseUrlPersonalizada: true,
		placeholderChave: 'sk-or-v1-...'
	},
	{
		id: 'ollama',
		rotulo: 'Modelo no nosso servidor',
		descricao:
			'Além dos dados da equipe, conversa e escreve textos. Nada sai do servidor, e não há custo por uso. Cada resposta leva alguns segundos.',
		sai: false,
		modeloPadrao: MODELOS_LOCAIS[0].nome,
		modelosSugeridos: MODELOS_LOCAIS.map((m) => m.nome),
		baseUrlPadrao: 'http://ollama:11434',
		exigeChave: false,
		exigeBaseUrl: true,
		permiteBaseUrlPersonalizada: true,
		placeholderChave: 'Opcional (se protegido por proxy)'
	},
	{
		id: 'openai_compat',
		rotulo: 'Provedor OpenAI-compatível',
		descricao:
			'Qualquer endpoint compatível com /chat/completions (DeepSeek, Mistral, LM Studio, vLLM).',
		sai: true,
		modeloPadrao: 'deepseek-chat',
		modelosSugeridos: ['deepseek-chat', 'mistral-small-latest'],
		baseUrlPadrao: '',
		exigeChave: false,
		exigeBaseUrl: true,
		permiteBaseUrlPersonalizada: true,
		placeholderChave: 'Bearer token (se o serviço exigir)'
	}
];

/** O modelo local, sem placa de vídeo, pode passar de 30 segundos lendo uma conversa longa. */
export const tempoLimitePadraoMs = (id: ProvedorIa) => (id === 'ollama' ? 120_000 : 30_000);

export function metadadoProvedorIa(id: string): MetadadoProvedorIa {
	return CATALOGO_PROVEDORES_IA.find((p) => p.id === id) ?? CATALOGO_PROVEDORES_IA[0]!;
}

// ---------------------------------------------------------------------------
// Provedores de WhatsApp direto
// ---------------------------------------------------------------------------

export const PROVEDORES_WHATSAPP = [
	'desativado',
	'evolution',
	'meta_cloud',
	'uazapi',
	'webhook'
] as const;

export type ProvedorWhatsapp = (typeof PROVEDORES_WHATSAPP)[number];

export type MetadadoProvedorWhatsapp = {
	id: ProvedorWhatsapp;
	rotulo: string;
	descricao: string;
	suportaGrupos: boolean;
	suportaQrCode: boolean;
};

export const CATALOGO_PROVEDORES_WHATSAPP: ReadonlyArray<MetadadoProvedorWhatsapp> = [
	{
		id: 'desativado',
		rotulo: 'Desativado (somente links wa.me)',
		descricao: 'Usa apenas links de compartilhamento manual pelo navegador/WhatsApp.',
		suportaGrupos: false,
		suportaQrCode: false
	},
	{
		id: 'evolution',
		rotulo: 'Evolution API (self-hosted)',
		descricao:
			'Conecta direto à sua instância da Evolution API (ex.: no Easypanel), com QR Code e envio para grupos.',
		suportaGrupos: true,
		suportaQrCode: true
	},
	{
		id: 'meta_cloud',
		rotulo: 'WhatsApp Cloud API (Meta oficial)',
		descricao:
			'API oficial do WhatsApp Business (Meta Graph API) para envio direto a números individuais.',
		suportaGrupos: false,
		suportaQrCode: false
	},
	{
		id: 'uazapi',
		rotulo: 'UAZAPI',
		descricao: 'Integração direta com instância UAZAPI (suporta contatos individuais e grupos).',
		suportaGrupos: true,
		suportaQrCode: true
	},
	{
		id: 'webhook',
		rotulo: 'Webhook HTTP genérico',
		descricao:
			'Dispara JSON padronizado para seu fluxo no n8n, Make, WuzAPI, Z-API ou bridge própria.',
		suportaGrupos: true,
		suportaQrCode: false
	}
];

export function metadadoProvedorWhatsapp(id: string): MetadadoProvedorWhatsapp {
	return CATALOGO_PROVEDORES_WHATSAPP.find((p) => p.id === id) ?? CATALOGO_PROVEDORES_WHATSAPP[0]!;
}
