/**
 * O que o banco sabe da equipe, com o número das telas e as permissões de quem pergunta.
 *
 * `responderDireto`: a resposta pronta, na hora. Nenhum dado sai do servidor e nenhum modelo
 * participa. Só vale quando o app entendeu a pergunta inteira (`../leitura.ts`): cada palavra foi reconhecida
 * ou é o título de um encontro, uma função, uma pessoa ou uma categoria. Senão, `null`, e a
 * mensagem segue para a conversa.
 *
 * `dadosDaEquipe`: o que ajuda numa pergunta aberta ("me ajuda a priorizar as tarefas").
 */
import type { Database } from '$server/db';
import type { Actor } from '$server/policy/policy';
import type { Atalho } from '$shared/conversa-ia';
import { horaDoEncontro } from '$shared/convite';
import { itensNavegacao } from '$lib/navegacao';
import { conhecidosDe } from '../acoes/contexto';
import { assuntosCitados } from '../conversa';
import { ler, lerConversa, naPaginaDoEncontro, type Assunto, type Leitura } from '../leitura';
import { hojeEmBrasilia, inicioDoDia, numeroDoDia } from '../periodos';
import { Pedido, type Opcoes, type Parte, type Resposta } from './comum';
import { financeiro } from './dinheiro';
import { agenda, confirmacoes } from './encontros';
import { feriados } from './feriados';
import { aniversarios, pessoas } from './pessoas';
import { atencao, frequencia } from './presenca';
import { escalas, funcoesCitadas, tarefas } from './servico';

export type RespostaDireta = {
	texto: string;
	atalhos: Atalho[];
	topicos: Assunto[];
	semPermissao: Assunto[];
};

const RESPOSTAS: Record<Assunto, Resposta> = {
	relogio,
	telas,
	semana,
	agenda,
	feriados,
	escalas,
	confirmacoes,
	tarefas,
	frequencia,
	atencao,
	financeiro,
	pessoas,
	aniversarios
};

/** Assuntos em que uma função da escala pode aparecer: "quem prega no culto?", "quem leva o lanche?". */
const COM_FUNCAO: ReadonlySet<Assunto> = new Set(['agenda', 'confirmacoes']);

type ParteDe = Parte & { assunto: Assunto };

/** `textos`: as mensagens da pessoa nesta conversa, a nova por último. */
export async function responderDireto(
	banco: Database,
	actor: Actor,
	textos: readonly string[],
	opcoes: Opcoes
): Promise<RespostaDireta | null> {
	const partes: ParteDe[] = [];
	const responder = (l: Leitura) => responderPergunta(new Pedido(banco, actor, l, opcoes, textos));
	const { agora, pagina } = opcoes;
	const conhecidos = await conhecidosDe(banco, actor, textos, agora);
	for (const l of lerConversa(textos, agora, pagina?.perguntas, conhecidos)) {
		const lidas =
			(await responder(l)) ??
			(l.senao && (!l.seRespondida || (await responder(l.seRespondida)))
				? await responder(l.senao)
				: null);
		if (!lidas) return null;
		partes.push(...lidas);
	}
	return partes.length > 0 ? juntar(partes) : null;
}

const juntar = (partes: readonly ParteDe[]): RespostaDireta => ({
	texto: partes.map((x) => x.texto).join('\n\n'),
	atalhos: atalhosDe(partes),
	topicos: [...new Set(partes.map((x) => x.assunto))],
	semPermissao: partes.filter((x) => x.semPermissao).map((x) => x.assunto)
});

/**
 * Os dados dos assuntos que uma pergunta aberta cita; `null` quando ela não fala da equipe. Com
 * `paraIa`, vão códigos no lugar dos nomes; sem, é o texto que a pessoa lê quando não há IA.
 */
export async function dadosDaEquipe(
	banco: Database,
	actor: Actor,
	texto: string,
	opcoes: Opcoes & { paraIa: boolean }
): Promise<RespostaDireta | null> {
	const { agora, p, pagina, paraIa } = opcoes;
	const lida = ler(texto, agora, pagina ? naPaginaDoEncontro() : {});
	const partes: ParteDe[] = [];
	for (const assunto of assuntosCitados(texto)) {
		// Os filtros que o app entendeu valem; as palavras que ele não conhece são da pergunta aberta.
		const { periodo, tipos, minhas, daTela, este } = lida;
		const filtros = { periodo, tipos, minhas, daTela, este, um: daTela };
		const inteira = { ...lida, assuntos: [assunto], sobra: [] };
		const simples = { ...ler('', agora), assuntos: [assunto], ...filtros };
		const pedir = (l: Leitura) => RESPOSTAS[assunto](new Pedido(banco, actor, l, opcoes, [texto]));
		const parte = (await pedir(inteira)) ?? (await pedir(simples));
		// "Como ajudar amigos afastados?" não pede a lista de quem sumiu.
		if (!parte || (parte.semPermissao && assunto === 'atencao')) continue;
		partes.push({ ...parte, assunto });
	}
	if (partes.length === 0) return null;
	const dados = juntar(partes);
	if (!paraIa) return dados;
	return {
		...dados,
		texto: p.semNomesInteiros(dados.texto),
		atalhos: dados.atalhos.map((a) => ({ ...a, rotulo: p.revelar(a.rotulo) }))
	};
}

/** Um botão por tela, no máximo três; os de mesmo nome dizem qual abrem. */
function atalhosDe(partes: readonly Parte[]): Atalho[] {
	const porTela = new Map(partes.flatMap((x) => (x.atalhos ?? []).map((a) => [a.href, a])));
	const atalhos = [...porTela.values()].slice(0, 3);
	return atalhos.map(({ rotulo, href, completo }) => {
		const repetido = atalhos.filter((a) => a.rotulo === rotulo).length > 1;
		return { rotulo: repetido && completo ? completo : rotulo, href };
	});
}

/** "Comprar", "trazer", "abrir": o que se faz numa tarefa. */
const INFINITIVO = /^\w{2,}[aei]r$/;

/** O pedido com o assunto que só dá para saber aqui: "quem prega?" é da escala. */
async function comAssunto(pedido: Pedido): Promise<Pedido> {
	const { assuntos, quem, minhas, sobra } = pedido.l;
	if (assuntos.includes('telas')) return pedido;
	// "Quem ora por mim?" é pedido, não consulta à escala.
	if (quem && !minhas && sobra.length > 0 && assuntos.every((a) => COM_FUNCAO.has(a))) {
		if ((await funcoesCitadas(pedido)).funcoes.length > 0) {
			return pedido.com({ assuntos: ['escalas'] });
		}
		// "Quem vai comprar o gelo?": pode ser o título de uma tarefa, de qualquer encontro.
		if (sobra.some((w) => INFINITIVO.test(w)) && (assuntos.length === 0 || pedido.l.daTela)) {
			return pedido.com({ assuntos: ['tarefas'], daTela: false });
		}
	}
	return pedido;
}

/** `null` quando o app não entendeu alguma palavra da pergunta. */
async function responderPergunta(cru: Pedido): Promise<ParteDe[] | null> {
	const pedido = await comAssunto(cru);
	// "Onde vejo os aniversariantes?" pergunta da tela, não da lista.
	const assuntos: Assunto[] = pedido.l.assuntos.includes('telas') ? ['telas'] : pedido.l.assuntos;
	if (assuntos.length === 0) return null;
	const partes: ParteDe[] = [];
	for (const assunto of assuntos) {
		const parte = await RESPOSTAS[assunto](pedido);
		if (!parte) return null;
		partes.push({ ...parte, assunto });
	}
	const usadas = new Set(partes.flatMap((x) => x.usou ?? []));
	return pedido.palavras.every((w) => usadas.has(w)) ? partes : null;
}

async function relogio({ agora }: Pedido): Promise<Parte> {
	const hora = horaDoEncontro(agora);
	return {
		texto: `Hoje é ${hojeEmBrasilia(agora)}. ${/^1h/.test(hora) ? 'É' : 'São'} ${hora} em Brasília.`
	};
}

/** Os próximos 7 dias da pessoa: os encontros que ela vê, a escala dela e as tarefas dela. */
async function semana(p: Pedido): Promise<Parte | null> {
	if (p.palavras.length > 0) return null;
	const hoje = numeroDoDia(p.agora);
	const periodo = p.l.periodo ?? {
		de: inicioDoDia(hoje),
		ate: inicioDoDia(hoje + 7),
		rotulo: 'nos próximos 7 dias'
	};
	const base = { periodo, minhas: true };
	const [encontros, escala, minhasTarefas] = await Promise.all([
		agenda(p.com({ ...base, minhas: false })),
		escalas(p.com(base)),
		tarefas(p.com({ ...base, periodo: null }))
	]);
	const partes = [encontros, escala, minhasTarefas].filter(
		(x): x is Parte => x !== null && !x.semPermissao
	);
	return partes.length === 0
		? null
		: {
				texto: partes.map((x) => x.texto).join('\n\n'),
				atalhos: partes.flatMap((x) => x.atalhos ?? [])
			};
}

const comMinuscula = (texto: string) => `${texto.charAt(0).toLowerCase()}${texto.slice(1)}`;

const TELA_DO_ASSUNTO: Partial<Record<Assunto, string>> = {
	semana: '/inicio',
	agenda: '/eventos',
	feriados: '/eventos',
	confirmacoes: '/eventos',
	escalas: '/responsabilidades',
	tarefas: '/tarefas',
	frequencia: '/frequencia',
	atencao: '/frequencia',
	financeiro: '/financeiro',
	pessoas: '/pessoas',
	aniversarios: '/aniversariantes'
};

/** A tela é de quem acompanha a equipe; o que é da própria pessoa fica no perfil dela. */
const TAMBEM_NO_PERFIL = ['/frequencia', '/emblemas'];

/** "Onde vejo…", "como mudo…": a tela, com o mesmo nome do menu. */
async function telas(p: Pedido): Promise<Parte | null> {
	const { l, actor } = p;
	const permissoes = [...new Set(actor.assignments.flatMap((a) => [...a.permissions]))];
	const itens = itensNavegacao(permissoes);
	const pedidas = [
		...l.telas,
		...l.assuntos.flatMap((a) => (TELA_DO_ASSUNTO[a] ? [TELA_DO_ASSUNTO[a]] : []))
	].map((href) =>
		TAMBEM_NO_PERFIL.includes(href) && (l.minhas || !itens.some((i) => i.href === href))
			? '/perfil'
			: href
	);
	if (pedidas.length === 0) return null;
	const achadas = itens.filter((i) => pedidas.includes(i.href));
	if (achadas.length === 0) {
		return { texto: 'Você não tem permissão para abrir essa tela.', semPermissao: true };
	}
	return {
		texto: achadas.map((i) => `É na tela ${i.rotulo}: ${comMinuscula(i.descricao)}.`).join('\n'),
		atalhos: achadas.map((i) => ({ rotulo: `Abrir ${i.rotulo}`, href: i.href })),
		usou: p.palavras
	};
}
