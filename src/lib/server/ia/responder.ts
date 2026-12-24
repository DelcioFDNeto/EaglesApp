/**
 * A resposta a uma mensagem do chat, do que é mais certo para o que é aberto:
 *   1. só uma referência bíblica: o app confere e abre para ler (`biblia.ts`);
 *   2. pergunta sobre a equipe: o banco responde, com o número das telas (`direto/`);
 *   3. o resto: o modelo, com códigos no lugar dos nomes (`pseudonimos.ts`, ADR 0003).
 *
 * Ao modelo vai só o que a pessoa vê nas telas, e só dos assuntos que a pergunta cita. Sem modelo,
 * ou com falha dele, a pessoa recebe esses mesmos dados.
 */
import type { Database } from '$server/db';
import type { Actor } from '$server/policy/policy';
import { itensNavegacao } from '$lib/navegacao';
import type { Atalho, RespostaConversa } from '$shared/conversa-ia';
import { passagensCitadas, responderSobreBiblia, type Passagem } from './biblia';
import { carregarConfigIa } from './config';
import {
	INSTRUCOES,
	MARCAS_DO_PEDIDO,
	falaDoApp,
	montarPergunta,
	ordenarPorConversa,
	type EntradaConversa
} from './conversa';
import { lembreteDeCuidado } from './cuidado';
import { dadosDaEquipe, responderDireto, type RespostaDireta } from './direto';
import { encontroDaPagina } from './direto/encontros';
import { gerarRespostaLlm, type ChamadaLlm, type RespostaLlm } from './provedor';
import { Pseudonimos, codigosEnviados, nomesConhecidos } from './pseudonimos';

export type Respondida = Omit<RespostaConversa, 'ok' | 'restantes'> & { tokens: number };
type Motivo = Extract<RespostaLlm, { ok: false }>['motivo'];
/** Quem acompanha a resposta aos poucos: os pedaços, já com os nomes, e quantos há na frente. */
export type Escuta = Pick<ChamadaLlm, 'aoReceber' | 'aoEsperar' | 'sinal'>;
/** A página de encontro aberta, e quantas das últimas mensagens da pessoa foram feitas nela. */
export type PaginaAberta = { encontroId: string; perguntas: number };
/** O modelo falhou e não há dado para mostrar no lugar. */
export type SemResposta = { erro: string; motivo: Motivo };

const SEM_MODELO = `Nenhum modelo de IA está ligado, então respondo só o que o app sabe, dentro do que você pode ver:
• encontros, escalas e quem confirmou
• tarefas, frequência e aniversários
• pessoas e financeiro
• passagens da Bíblia, como João 3:16

Por exemplo: "Quando é o próximo PG?" ou "Quais são as minhas tarefas?"

Para conversar sobre outros assuntos, o Master liga um modelo em Assistente, no botão Configurar IA.`;

const FALHOU: Record<Motivo, [oque: string, eAgora: string]> = {
	ocupado: ['O assistente está respondendo a outras pessoas.', 'Tente de novo em um minuto.'],
	recusa: ['O assistente não respondeu a esta mensagem.', 'Tente escrever de outro jeito.'],
	indisponivel: ['O assistente não conseguiu responder agora.', 'Tente de novo em instantes.'],
	vazia: ['O assistente não conseguiu responder agora.', 'Tente de novo em instantes.'],
	cancelada: ['A resposta foi interrompida.', 'Tente de novo.']
};

/** Botões numa resposta: a tela do assunto, a tela citada e as passagens. */
const MAX_BOTOES = 4;

const pronta = (r: Partial<Respondida> & { resposta: string }): Respondida => ({
	topicos: [],
	semPermissao: [],
	provedor: 'deterministico',
	modelo: null,
	aviso: null,
	tokens: 0,
	...r
});

const daEquipe = (d: RespostaDireta, aviso: string | null = null): Respondida =>
	pronta({
		resposta: d.texto,
		topicos: d.topicos,
		semPermissao: d.semPermissao,
		atalhos: d.atalhos,
		aviso
	});

const ler = ({ nome, url }: Passagem): Atalho => ({ rotulo: `Ler ${nome}`, href: url });

/** Resposta sem modelo nenhum, igual em qualquer configuração. */
export const respostaPronta = (texto: string, atalhos: Atalho[]): Respondida =>
	pronta({ resposta: texto, atalhos });

export async function responderConversa(
	banco: Database,
	actor: Actor,
	{ conversa, mensagens }: EntradaConversa,
	{
		agora,
		aberta,
		aoReceber,
		aoEsperar,
		sinal
	}: { agora: Date; aberta?: PaginaAberta | null } & Escuta
): Promise<Respondida | SemResposta> {
	const nova = mensagens.at(-1)!.texto.trim();
	const biblia = responderSobreBiblia(nova);
	if (biblia) return respostaPronta(biblia.texto, biblia.passagens.map(ler));

	// A equipe inteira, numa ordem que só esta conversa usa: o mesmo código é a mesma pessoa a
	// conversa toda, e nome digitado em qualquer mensagem vira código.
	const equipe = ordenarPorConversa(await nomesConhecidos(banco, actor.teamId), conversa);
	const p = new Pseudonimos();
	p.conhecer(equipe);

	const daPessoa = mensagens.filter((m) => m.papel === 'pessoa').map((m) => m.texto);
	const encontro = aberta && (await encontroDaPagina(banco, actor, aberta.encontroId));
	const pagina = encontro && {
		encontro,
		perguntas: Math.min(aberta.perguntas, daPessoa.length)
	};
	const opcoes = { agora, p, equipe, pagina };
	const direta = await responderDireto(banco, actor, daPessoa, opcoes);
	if (direta) return daEquipe(direta);

	const citados = (paraIa: boolean) => dadosDaEquipe(banco, actor, nova, { ...opcoes, paraIa });
	const lembrete = lembreteDeCuidado(nova);
	const config = await carregarConfigIa(banco, actor.teamId);
	if (!config.ativo) {
		const dados = await citados(false);
		if (!dados) return pronta({ resposta: SEM_MODELO, aviso: lembrete });
		const soDados = 'Nenhum modelo de IA está ligado: estes são só os dados que a pergunta cita.';
		return daEquipe(dados, [lembrete, soDados].filter(Boolean).join(' '));
	}

	const dados = await citados(true);
	const telas = falaDoApp(nova) ? telasDe(actor) : null;
	const user = montarPergunta({
		agora,
		anteriores: mensagens.slice(0, -1),
		mensagem: nova,
		dados: dados?.texto ?? null,
		telas,
		limpar: (texto) => p.limparTexto(texto)
	});
	const r = await gerarRespostaLlm({
		system: INSTRUCOES,
		user,
		config,
		// O modelo local escreve devagar: o limite dele cobre o texto mais longo que ele faz bem.
		maxTokens: config.IA_PROVEDOR === 'ollama' ? 800 : 2500,
		pararEm: MARCAS_DO_PEDIDO,
		aoReceber: aoReceber && mostrar(p.aosPoucos(codigosEnviados(user)), aoReceber),
		aoEsperar,
		sinal
	});
	if (!r.ok) {
		const [oque, eAgora] = FALHOU[r.motivo];
		const visiveis = dados && (await citados(false));
		if (!visiveis) return { erro: `${oque} ${eAgora}`, motivo: r.motivo };
		return daEquipe(visiveis, `${oque} Estes são os dados que a pergunta cita.`);
	}

	const resposta = p.revelar(r.texto, codigosEnviados(user));
	const { achadas, inexistentes } = passagensCitadas(`${nova}\n${resposta}`);
	const avisos = [
		lembrete,
		...inexistentes,
		inexistentes.length > 0 ? 'Confira antes de usar.' : null,
		r.cortada ? 'A resposta parou no meio. Se quiser, peça para continuar.' : null
	].filter((x) => x !== null);
	const botoes = [
		...(dados?.atalhos ?? []),
		...(telas ?? []).filter((t) => citaTela(resposta, t.rotulo)).map(abrir),
		...achadas.map(ler)
	];
	return pronta({
		resposta,
		topicos: dados?.topicos ?? [],
		semPermissao: dados?.semPermissao ?? [],
		provedor: config.IA_PROVEDOR,
		modelo: r.modelo,
		aviso: avisos.join(' ') || null,
		tokens: r.tokens,
		atalhos: [...new Map(botoes.map((a) => [a.href, a])).values()].slice(0, MAX_BOTOES)
	});
}

/** Pedaço que ainda não dá para mostrar não vira evento vazio. */
const mostrar = (revelar: (pedaco: string) => string, aoReceber: (texto: string) => void) => {
	return (pedaco: string) => {
		const texto = revelar(pedaco);
		if (texto) aoReceber(texto);
	};
};

type Tela = { rotulo: string; descricao: string; href: string };

const telasDe = (actor: Actor): Tela[] =>
	itensNavegacao([...new Set(actor.assignments.flatMap((a) => [...a.permissions]))]);

const abrir = ({ rotulo, href }: Tela): Atalho => ({ rotulo: `Abrir ${rotulo}`, href });

const citaTela = (texto: string, rotulo: string) =>
	new RegExp(`(?<!\\p{L})${rotulo}(?!\\p{L})`, 'u').test(texto);
