import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

/**
 * Provedor de LLM externo, OPCIONAL (Onda 4).
 *
 * Desligado por padrão: sem `IA_PROVEDOR=anthropic`, o assistente responde
 * só com o motor determinístico e nada sai do servidor. Ligado, recebe uma
 * pergunta e um contexto JÁ filtrado pelo RBAC de quem pergunta e
 * pseudonimizado (`perguntas.ts`) — o modelo nunca vê nome, contato ou dado
 * fora do alcance da pessoa.
 *
 * Credencial: o SDK lê `ANTHROPIC_API_KEY` do ambiente. Nunca vai para o log.
 *
 * Variáveis:
 *   IA_PROVEDOR    'anthropic' | 'deterministico' (padrão)
 *   IA_MODELO      padrão 'claude-opus-5-5'
 *   IA_ESFORCO     'low' | 'medium' | 'high' (padrão 'medium')
 *   IA_TIMEOUT_MS  padrão 30000
 */

const envSchema = z.object({
	IA_PROVEDOR: z.enum(['anthropic', 'deterministico']).default('deterministico'),
	IA_MODELO: z.string().trim().min(1).default('claude-opus-5-5'),
	IA_ESFORCO: z.enum(['low', 'medium', 'high']).default('medium'),
	IA_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(120_000).default(30_000)
});

export type ConfigProvedor = z.infer<typeof envSchema> & { ativo: boolean };

export function configProvedor(
	ambiente: Record<string, string | undefined> = process.env
): ConfigProvedor {
	const parsed = envSchema.safeParse(ambiente);
	const config = parsed.success ? parsed.data : envSchema.parse({});
	return { ...config, ativo: config.IA_PROVEDOR === 'anthropic' };
}

/** O pedaço do cliente que usamos — permite injetar um falso nos testes. */
export type ClienteLlm = { beta: { messages: Pick<Anthropic['beta']['messages'], 'create'> } };

let clientePadrao: Anthropic | null = null;
function cliente(): ClienteLlm {
	clientePadrao ??= new Anthropic({ maxRetries: 1 });
	return clientePadrao;
}

export const INSTRUCOES = `Você é o assistente do app de gestão dos Eagles, um grupo de jovens de uma igreja.
Responda em português do Brasil, de forma curta e direta (no máximo uns 6 parágrafos curtos ou uma lista).

Use SOMENTE os dados do bloco <contexto>. Eles já são exatamente o que a pessoa que pergunta pode ver.
- Se a resposta não estiver no contexto, diga que não tem essa informação e sugira a tela do app que mostra isso (Agenda, Tarefas, Frequência, Financeiro, Pessoas).
- Tópicos marcados como "sem_permissao" a pessoa não pode ver: diga isso, sem tentar adivinhar.
- Pessoas aparecem como marcadores no formato [P3]. Escreva os marcadores exatamente assim, sem inventar nomes.
- Não invente números, datas, nomes nem conclusões que os dados não sustentam. Não faça juízo sobre a vida espiritual de ninguém.
- Datas estão no fuso de Brasília.`;

export type RespostaLlm =
	| { ok: true; texto: string; modelo: string; tokens: number }
	| { ok: false; motivo: 'recusa' | 'indisponivel' | 'vazia' };

/**
 * Faz a pergunta ao Claude. Nunca lança: qualquer falha volta como
 * `ok: false` e quem chama cai no motor determinístico.
 */
export async function perguntarAoLlm(
	pergunta: string,
	contexto: unknown,
	opcoes: { config?: ConfigProvedor; cliente?: ClienteLlm } = {}
): Promise<RespostaLlm> {
	const config = opcoes.config ?? configProvedor();
	try {
		const resposta = await (opcoes.cliente ?? cliente()).beta.messages.create(
			{
				model: config.IA_MODELO,
				max_tokens: 16000,
				// Se o modelo recusar por política, a API tenta outro modelo na mesma chamada.
				betas: ['server-side-fallback-2026-07-01'],
				fallbacks: 'default',
				output_config: { effort: config.IA_ESFORCO },
				system: INSTRUCOES,
				messages: [
					{
						role: 'user',
						content: `<contexto>\n${JSON.stringify(contexto)}\n</contexto>\n\nPergunta: ${pergunta}`
					}
				]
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
	} catch (erro) {
		// Erros tipados do SDK: sem chave, limite, indisponibilidade, timeout.
		if (erro instanceof Anthropic.AuthenticationError) {
			console.error('[IA] credencial do provedor inválida ou ausente');
		} else if (erro instanceof Anthropic.RateLimitError) {
			console.warn('[IA] limite de uso do provedor atingido');
		} else if (erro instanceof Anthropic.APIError) {
			console.error(`[IA] provedor respondeu ${erro.status ?? 'sem status'}`);
		} else {
			console.error('[IA] falha ao consultar o provedor', erro);
		}
		return { ok: false, motivo: 'indisponivel' };
	}
}
