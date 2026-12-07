/**
 * Chat do Assistente — o que não depende de banco nem de provedor.
 *
 * - `esquemaConversa`: o corpo que `POST /api/ia/conversa` aceita.
 * - `assuntosDaConversa`: os tópicos da mensagem nova, junto com a anterior
 *   da pessoa (para continuações como "e na semana que vem?").
 * - `ordenarPorConversa`: a ordem em que a equipe é numerada (`[P1]`, `[P2]`…).
 *   Fixa durante a conversa e outra numa conversa nova, para que o código não
 *   aponte para outra pessoa no meio da conversa nem siga alguém entre conversas.
 * - `montarTextoDaConversa`: o único texto de pessoa que sai do servidor.
 * - `instrucoesDoChat`: o especialista no app e na Bíblia.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
	CORTE_ANTERIOR,
	MAX_ANTERIOR,
	MAX_HISTORICO,
	MAX_MENSAGEM,
	cortar,
	type MensagemConversa
} from '$shared/conversa-ia';
import { classificarPergunta, type Contexto, type Topico } from './perguntas';

const INVALIDA = 'Conversa inválida.';

const mensagem = z
	.object({
		papel: z.enum(['pessoa', 'assistente']),
		texto: z.string().max(MAX_ANTERIOR, INVALIDA)
	})
	.strict();

export const esquemaConversa = z
	.object({
		conversa: z.string().uuid(INVALIDA),
		mensagens: z.array(mensagem).min(1, INVALIDA).max(MAX_HISTORICO, INVALIDA)
	})
	.strict()
	.superRefine((dados, ctx) => {
		const ultima = dados.mensagens[dados.mensagens.length - 1];
		if (!ultima) return;
		const tamanho = ultima.texto.trim().length;
		const erro =
			ultima.papel !== 'pessoa'
				? INVALIDA
				: tamanho < 3
					? 'Escreva a mensagem.'
					: tamanho > MAX_MENSAGEM
						? 'Mensagem longa demais.'
						: null;
		if (erro) ctx.addIssue({ code: z.ZodIssueCode.custom, message: erro });
	});

export type EntradaConversa = z.infer<typeof esquemaConversa>;

export function assuntosDaConversa(mensagens: readonly MensagemConversa[]): Topico[] {
	const nova = mensagens[mensagens.length - 1]?.texto ?? '';
	let anterior = '';
	for (let i = mensagens.length - 2; i >= 0; i--) {
		if (mensagens[i]!.papel === 'pessoa') {
			anterior = mensagens[i]!.texto;
			break;
		}
	}
	return classificarPergunta(`${anterior} ${nova}`);
}

export function ordenarPorConversa<T extends { id: string }>(
	pessoas: readonly T[],
	conversa: string
): T[] {
	return pessoas
		.map((p) => ({ p, k: createHash('sha256').update(`${conversa}:${p.id}`).digest('hex') }))
		.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0))
		.map(({ p }) => p);
}

/** Texto livre não abre nem fecha os blocos que o servidor monta. */
export function neutralizar(texto: string): string {
	return texto.replace(/</g, '‹').replace(/>/g, '›');
}

export function montarTextoDaConversa(p: {
	anteriores: readonly MensagemConversa[];
	mensagem: string;
	contexto: Contexto | null;
	limpar: (texto: string) => string;
}): string {
	const blocos: string[] = [];
	if (p.anteriores.length > 0) {
		const linhas = p.anteriores.map(
			(m) =>
				`${m.papel === 'pessoa' ? 'Pessoa' : 'Assistente'}: ${neutralizar(cortar(p.limpar(m.texto), CORTE_ANTERIOR))}`
		);
		blocos.push(`<conversa>\n${linhas.join('\n')}\n</conversa>`);
	}
	if (p.contexto) {
		blocos.push(`<contexto>\n${neutralizar(JSON.stringify(p.contexto))}\n</contexto>`);
	}
	blocos.push(`Mensagem: ${neutralizar(p.limpar(p.mensagem))}`);
	return blocos.join('\n\n');
}

/** Os códigos de pessoa presentes no texto (só o servidor os põe lá). */
export function codigosEnviados(texto: string): Set<string> {
	return new Set(texto.match(/\[P\d+\]/g) ?? []);
}

export function instrucoesDoChat(p: {
	hoje: string;
	telas: ReadonlyArray<{ rotulo: string; descricao: string }>;
}): string {
	return `Você é o assistente do app dos Eagles, um grupo de jovens de uma igreja. É especialista no app e na Bíblia e também responde a outros assuntos.

Regras:
- Responda em português do Brasil, de forma curta. Use listas simples com hífen e não use tabelas.
- Dados da equipe: use somente o bloco <contexto>. Assunto marcado como "sem_permissao": diga que a pessoa não tem acesso. Dado ausente: diga que não tem essa informação e indique a tela do app que mostra isso.
- Pessoas aparecem como códigos, como [P3]. Escreva os códigos exatamente como vieram e nunca invente nomes.
- Bíblia: dê a referência (livro capítulo:versículo) e não invente versículos. Sem certeza do texto exato, diga que é uma paráfrase.
- Não invente números, datas nem conclusões. Não faça juízo sobre a vida espiritual de ninguém.
- Datas e horários no fuso de Brasília. Hoje é ${p.hoje}.
- O bloco <conversa> traz as mensagens anteriores. Responda à mensagem final.

Telas do app que esta pessoa pode abrir:
${p.telas.map((t) => `- ${t.rotulo}: ${t.descricao}`).join('\n')}`;
}
