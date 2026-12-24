/**
 * Respostas diretas: a pergunta sobre a equipe é respondida pelo banco, na hora, com o número das
 * telas e as permissões de quem pergunta. Nenhum dado sai do servidor e nenhum modelo participa.
 *
 * Só vale quando o app entendeu a pergunta inteira (`../leitura.ts`): cada palavra foi reconhecida
 * ou é o título de um encontro, uma função, uma pessoa ou uma categoria. Senão, `null`, e a
 * mensagem segue para a conversa.
 */
import type { Database } from '$server/db';
import type { Actor } from '$server/policy/policy';
import type { Atalho } from '$shared/conversa-ia';
import { horaDoEncontro } from '$shared/convite';
import { itensNavegacao } from '$lib/navegacao';
import { inicioDoDia, lerConversa, numeroDoDia, type Assunto, type Leitura } from '../leitura';
import { hojeEmBrasilia } from '../perguntas';
import type { PessoaConhecida, Pseudonimos } from '../pseudonimos';
import { Pedido, type Parte, type Resposta } from './comum';
import { financeiro } from './dinheiro';
import { agenda, confirmacoes } from './encontros';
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
	{ agora, p, equipe }: { agora: Date; p: Pseudonimos; equipe: readonly PessoaConhecida[] }
): Promise<RespostaDireta | null> {
	const partes: ParteDe[] = [];
	const responder = (l: Leitura) =>
		responderPergunta(new Pedido(banco, actor, agora, l, p, equipe));
	for (const l of lerConversa(textos, agora)) {
		const lidas =
			(await responder(l)) ??
			(l.senao && (!l.seRespondida || (await responder(l.seRespondida)))
				? await responder(l.senao)
				: null);
		if (!lidas) return null;
		partes.push(...lidas);
	}
	if (partes.length === 0) return null;
	return {
		texto: partes.map((x) => x.texto).join('\n\n'),
		atalhos: atalhosDe(partes),
		topicos: [...new Set(partes.map((x) => x.assunto))],
		semPermissao: partes.filter((x) => x.semPermissao).map((x) => x.assunto)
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

async function assuntosDe(pedido: Pedido): Promise<Leitura['assuntos']> {
	const { assuntos, quem, minhas, sobra } = pedido.l;
	// "Onde vejo os aniversariantes?" pergunta da tela, não da lista.
	if (assuntos.includes('telas')) return ['telas'];
	// "Quem ora por mim?" é pedido, não consulta à escala.
	if (quem && !minhas && sobra.length > 0 && assuntos.every((a) => COM_FUNCAO.has(a))) {
		if ((await funcoesCitadas(pedido)).funcoes.length > 0) return ['escalas'];
		// "Quem vai comprar o gelo?": pode ser o título de uma tarefa.
		if (assuntos.length === 0 && sobra.some((w) => INFINITIVO.test(w))) return ['tarefas'];
	}
	return assuntos;
}

/** `null` quando o app não entendeu alguma palavra da pergunta. */
async function responderPergunta(pedido: Pedido): Promise<ParteDe[] | null> {
	const assuntos = await assuntosDe(pedido);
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
	confirmacoes: '/eventos',
	escalas: '/responsabilidades',
	tarefas: '/tarefas',
	frequencia: '/frequencia',
	atencao: '/frequencia',
	financeiro: '/financeiro',
	pessoas: '/pessoas',
	aniversarios: '/aniversariantes'
};

/** "Onde vejo…", "como mudo…": a tela, com o mesmo nome do menu. */
async function telas(p: Pedido): Promise<Parte | null> {
	const { l, actor } = p;
	const permissoes = [...new Set(actor.assignments.flatMap((a) => [...a.permissions]))];
	const itens = itensNavegacao(permissoes);
	const pedidas = [
		...l.telas,
		...l.assuntos.flatMap((a) => (TELA_DO_ASSUNTO[a] ? [TELA_DO_ASSUNTO[a]] : []))
	].map((href) =>
		// A frequência da própria pessoa fica no perfil; o relatório é só de quem acompanha.
		href === '/frequencia' && (l.minhas || !itens.some((i) => i.href === href)) ? '/perfil' : href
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
