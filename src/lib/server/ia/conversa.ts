/**
 * Chat do Assistente — o que não depende de banco nem de provedor: o que a rota aceita, de que a
 * pergunta fala, a numeração das pessoas e o texto que sai do servidor.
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
import { ASSUNTOS, hojeEmBrasilia, normalizar, type Assunto } from './leitura';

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
		if (erro) ctx.addIssue({ code: 'custom', message: erro });
	});

export type EntradaConversa = z.infer<typeof esquemaConversa>;

// ---------------------------------------------------------------------------
// De que a pergunta aberta fala
// ---------------------------------------------------------------------------

const DEUS = '(?:deus|jesus|cristo|senhor|espirito)';
const ENCONTRO = new RegExp(
	`\\b(?:encontros?(?! com (?:o )?${DEUS})|eventos?|pgs?|cultos?(?! racional)|retiros?|reuniao|reunioes|` +
		'ensaios?|acampamentos?|vigilias?|agenda|calendario|programacao)\\b'
);
const CONFIRMACOES = /\b(?:confirmou|confirmaram|confirmad[oa]s|confirmacoes)\b/;
const FREQUENCIA = /(?<!\bque )\bfrequencia\b|\bfaltaram\b|\blistas? de presencas?\b/;
/** Só valem ao lado de um encontro: "faltou no PG", e não "a presença de Deus". */
const NO_ENCONTRO =
	/(?<!confirm[a-z]+ (?:a )?)\bpresencas?\b|\b(?:presentes|chamadas?|faltou|faltas?|faltando|veio|vieram)\b/;

/**
 * Os assuntos da equipe que a pergunta cita sem deixar dúvida. Cada um leva seus dados à conversa.
 * Pergunta de fé ou de vida não leva nenhum: "com que frequência devo orar" não é da equipe.
 */
export function assuntosCitados(texto: string): Assunto[] {
	const t = normalizar(texto);
	const encontro = ENCONTRO.test(t);
	const confirmacoes = CONFIRMACOES.test(t);
	const frequencia = FREQUENCIA.test(t) || (encontro && NO_ENCONTRO.test(t));
	const cita: Partial<Record<Assunto, boolean>> = {
		agenda: encontro,
		escalas:
			/\bescalas?\b|\bescalad[oa]s?\b/.test(t) ||
			(encontro && /\bquem\b/.test(t) && !confirmacoes && !frequencia),
		confirmacoes,
		tarefas: /\b(?:tarefas?|pendencias?|afazeres)\b/.test(t),
		frequencia,
		atencao:
			/\b(?:sumid[oa]s|sumiram|afastad[oa]s|afastaram|quem (?:sumiu|se afastou|esta sumid[oa]))\b/.test(
				t
			),
		financeiro:
			/\b(?:saldo|(?:em|do|no) caixa|(?:o|do|no) financeiro|despesas?|gastos|gastamos|arrecad[a-z]+|contribuic[a-z]+)\b/.test(
				t
			),
		pessoas: /\bquant[oa]s (?:pessoas|membros|visitantes|recorrentes|integrantes|somos)\b/.test(t),
		aniversarios: /\baniversari[a-z]+\b|\bniver\b/.test(t)
	};
	return ASSUNTOS.filter((a) => cita[a]);
}

const DO_APP =
	/\b(?:app|aplicativo|telas?|menu|botao|senha|login|cadastr(?:o|ar)|public(?:o|ar)|anex(?:o|ar)|configur(?:o|ar)|instal(?:o|ar))\b/;
const MEXE =
	/\b(?:cri|lanc|registr|envi|mud|troc|adicion|apag|edit|convid|ativ|deslig|exclu|inclu)(?:o|ar|ir)\b/;
const COISA_DO_APP =
	/\b(?:fotos?|telefone|email|perfil|avisos?|eventos?|encontros?|escalas?|tarefas?|convites?|pessoas?|visitantes?|membros?|comprovantes?|despesas?|ofertas?|notificac[a-z]+|alertas?|trofeus?)\b/;

/** "Como eu publico um aviso?": a lista de telas ajuda. Em outra pergunta, só atrasa e confunde. */
export function falaDoApp(texto: string): boolean {
	const t = normalizar(texto);
	return DO_APP.test(t) || (MEXE.test(t) && COISA_DO_APP.test(t));
}

// ---------------------------------------------------------------------------
// Códigos
// ---------------------------------------------------------------------------

/** A ordem em que a equipe é numerada: fixa na conversa e outra numa conversa nova. */
export function ordenarPorConversa<T extends { id: string }>(
	pessoas: readonly T[],
	conversa: string
): T[] {
	return pessoas
		.map((p) => ({ p, k: createHash('sha256').update(`${conversa}:${p.id}`).digest('hex') }))
		.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0))
		.map(({ p }) => p);
}

// ---------------------------------------------------------------------------
// O que sai do servidor
// ---------------------------------------------------------------------------

/** Texto livre não abre nem fecha os blocos que o servidor monta. */
const neutralizar = (texto: string) => texto.replace(/</g, '‹').replace(/>/g, '›');
const bloco = (nome: string, conteudo: string) => `<${nome}>\n${neutralizar(conteudo)}\n</${nome}>`;

/** O único texto de pessoa que sai do servidor. `limpar` põe os códigos no lugar dos nomes. */
export function montarPergunta(p: {
	agora: Date;
	anteriores: readonly MensagemConversa[];
	mensagem: string;
	/** Já com os códigos (`dadosDaEquipe`). */
	dados: string | null;
	telas: ReadonlyArray<{ rotulo: string; descricao: string }> | null;
	limpar: (texto: string) => string;
}): string {
	const quem = { pessoa: 'Pessoa', assistente: 'Assistente' };
	const conversa = p.anteriores.map(
		(m) => `${quem[m.papel]}: ${cortar(p.limpar(m.texto), CORTE_ANTERIOR)}`
	);
	return [
		`Hoje é ${hojeEmBrasilia(p.agora)}.`,
		...(conversa.length > 0 ? [bloco('conversa', conversa.join('\n'))] : []),
		...(p.dados ? [bloco('dados', p.dados)] : []),
		...(p.telas
			? [bloco('telas', p.telas.map((t) => `${t.rotulo}: ${t.descricao}`).join('\n'))]
			: []),
		`Pergunta: ${neutralizar(p.limpar(p.mensagem))}`
	].join('\n\n');
}

/**
 * Iguais em toda pergunta, sem data nem tela: o modelo local guarda o que já leu e começa a responder
 * antes. O que muda vai em `montarPergunta`.
 */
export const INSTRUCOES = `Você é o assistente dos Eagles, um grupo de jovens de uma igreja cristã no Brasil. Você ajuda com a Bíblia, com a vida em grupo, com ideias para encontros, com textos e com o uso do app.

Como responder:
- Em português do Brasil, com calor humano e sem enrolar. Até 120 palavras, a não ser que peçam um texto maior.
- Comece pela resposta. Quando ajudar, use lista com hífen. Sem títulos, sem tabelas e sem negrito.
- Bíblia: explique com as suas palavras e indique de 2 a 4 passagens só pela referência, assim: Filipenses 4:6-7. Não copie o texto do versículo: o app abre a passagem para a pessoa ler.
- Não julgue a vida espiritual de ninguém. Em sofrimento sério, incentive a procurar a liderança ou um profissional.
- Se a mensagem trouxer um bloco <dados>, use só o que está nele para falar da equipe. "Você", nos dados, é quem está perguntando.
- Nomes, contatos e links aparecem como códigos, como [P3] e [C1]: repita o código igual e nunca invente nome.
- Se a mensagem trouxer um bloco <telas>, são as telas do app que a pessoa pode abrir. Indique a tela pelo nome e não invente botão nem caminho.
- O bloco <conversa> traz o que já foi dito. Responda à pergunta do fim.
- Se não souber, diga que não sabe. Nunca invente data, número, nome ou versículo.`;
