/** Escalas e tarefas: quem faz o quê, e o que falta. */
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Database } from '$server/db';
import { escala, eventRegistration, person, responsabilidade } from '$server/db/schema';
import { can, groupsWhere } from '$server/policy/policy';
import { presencaDeQuemEstaNaEscala } from '$server/responsabilidades/resposta';
import { listarTarefas } from '$server/tarefas/regras';
import { comMaiuscula } from '$shared/convite';
import { precisaDeOutraPessoa, situacaoNaEscala, type SituacaoNaEscala } from '$shared/escala';
import { diaDe } from '$shared/financeiro/meses';
import { palavrasDe } from '../frase';
import {
	contar,
	enumerar,
	lista,
	pessoasCitadas,
	quando,
	type Citada,
	type Parte,
	type Pedido
} from './comum';
import {
	aindaAberto,
	cancelado,
	comLugar,
	daPagina,
	encontrosPedidos,
	nomeDoTipo,
	semEncontro,
	type Encontro
} from './encontros';

export const VER_ESCALAS = { rotulo: 'Ver escalas', href: '/responsabilidades' };
export const VER_TAREFAS = { rotulo: 'Ver tarefas', href: '/tarefas' };

/** As escalas e as tarefas são da mesma permissão. */
export const podeVerServico = ({ actor }: Pedido) =>
	can(actor, 'responsibility.view', { personId: actor.personId }) ||
	groupsWhere(actor, 'responsibility.view').length > 0;

// ---------------------------------------------------------------------------
// Funções citadas
// ---------------------------------------------------------------------------

export type Funcao = { id: string; nome: string; tipoEventoId: string | null; ativo: boolean };

/** Como as pessoas falam de cada função. Só vale se a equipe tiver uma função com a palavra. */
const JEITOS_DE_DIZER: Array<[ditas: string, funcao: string[]]> = [
	['prega pregar pregou pregacao palavra mensagem', ['mensagem', 'palavra', 'pregacao']],
	['canta cantar cantou musica banda toca tocar tocou louva louvar louvor', ['louvor', 'musica']],
	['recebe receber recebeu porta recepcao', ['recepcao']],
	['comida lanche comer', ['comida', 'lanche', 'alimentacao']],
	['ora orar orou oracao', ['oracao']],
	['brincadeira dinamica', ['dinamica']],
	['convida convidar convite', ['convite']]
];
const DITAS = new Map(
	JEITOS_DE_DIZER.flatMap(([d, f]) => d.split(' ').map((x) => [x, f] as const))
);
/** Verbos que só fazem sentido ao lado de uma função: "fazer a dinâmica", "levar a comida". */
const VERBOS = new Set(
	'fazer faz fez dar deu levar leva levou trazer traz trouxe cuidar cuida cuidou conduzir conduz dirigir dirige puxar puxa'.split(
		' '
	)
);

/** As funções da equipe, na ordem da tela. */
export const funcoesDaEquipe = (banco: Database, teamId: string): Promise<Funcao[]> =>
	banco
		.select({
			id: responsabilidade.id,
			nome: responsabilidade.nome,
			tipoEventoId: responsabilidade.tipoEventoId,
			ativo: responsabilidade.ativo
		})
		.from(responsabilidade)
		.where(eq(responsabilidade.teamId, teamId))
		.orderBy(asc(responsabilidade.ordem), asc(responsabilidade.nome));

/** As funções que estas palavras citam, e as que elas gastaram com isso. */
export function citadasEm(todas: readonly Funcao[], palavras: readonly string[]) {
	const usou = new Set<string>();
	const funcoes = new Set<Funcao>();
	for (const w of palavras) {
		const procuradas = [w, ...(DITAS.get(w) ?? [])];
		for (const f of todas) {
			const nome = palavrasDe(f.nome);
			if (!procuradas.some((x) => nome.includes(x))) continue;
			funcoes.add(f);
			usou.add(w);
		}
	}
	if (funcoes.size > 0) for (const w of palavras) if (VERBOS.has(w)) usou.add(w);
	return { funcoes: [...funcoes], usou };
}

/** As da pergunta. */
export async function funcoesCitadas({ banco, actor, l }: Pedido) {
	const todas = await funcoesDaEquipe(banco, actor.teamId);
	return { todas, ...citadasEm(todas, l.sobra) };
}

// ---------------------------------------------------------------------------
// Escalas
// ---------------------------------------------------------------------------

type Item = {
	encontro: Encontro;
	funcaoId: string;
	funcao: string;
	personId: string | null;
	nome: string;
	proposta: boolean;
	/** Só para quem cuida da escala e para a própria pessoa, como na tela. */
	situacao: SituacaoNaEscala | null;
};

const DITO: Record<SituacaoNaEscala, string> = {
	pode: '',
	nao_pode: 'não pode',
	nao_vai: 'não vai ao encontro',
	sem_resposta: 'ainda não respondeu'
};
const DITO_A_MIM: Record<SituacaoNaEscala, string> = {
	pode: '',
	nao_pode: 'você disse que não pode',
	nao_vai: 'você disse que não vai ao encontro',
	sem_resposta: 'falta dizer se você pode'
};

export const cuidaDaEscala = ({ actor }: Pedido, e: Encontro) =>
	can(actor, 'responsibility.manage', { groupId: e.groupId });

async function itensDe(p: Pedido, alvo: readonly Encontro[]): Promise<Item[]> {
	if (alvo.length === 0) return [];
	const porId = new Map(alvo.map((e, i) => [e.id, { e, i }]));
	const linhas = await p.banco
		.select({
			eventId: escala.eventId,
			funcaoId: escala.responsabilidadeId,
			funcao: responsabilidade.nome,
			personId: escala.personId,
			nome: sql<string>`coalesce(${person.fullName}, ${escala.nomeLivre})`,
			status: escala.status,
			resposta: escala.resposta,
			presenca: eventRegistration.option
		})
		.from(escala)
		.innerJoin(responsabilidade, eq(responsabilidade.id, escala.responsabilidadeId))
		.leftJoin(person, eq(person.id, escala.personId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.where(and(inArray(escala.eventId, [...porId.keys()]), ne(escala.status, 'trocada')))
		.orderBy(asc(escala.ordem), asc(responsabilidade.nome), asc(escala.createdAt));
	return linhas
		.map((l) => {
			const { e } = porId.get(l.eventId)!;
			const ve = l.personId === p.actor.personId || cuidaDaEscala(p, e);
			return {
				encontro: e,
				funcaoId: l.funcaoId,
				funcao: p.escrito(l.funcao),
				personId: l.personId,
				nome: l.personId ? p.nomeDe(l.personId, l.nome) : p.escrito(l.nome),
				proposta: l.status === 'proposta',
				situacao: ve ? situacaoNaEscala(l, l.presenca, aindaAberto(p, e)) : null
			};
		})
		.sort((a, b) => porId.get(a.encontro.id)!.i - porId.get(b.encontro.id)!.i);
}

/** "Ciclano Souza (não pode)". */
function comSituacao(i: Item): string {
	const nota = [i.proposta ? 'proposta' : '', i.situacao ? DITO[i.situacao] : ''].filter(Boolean);
	return nota.length > 0 ? `${i.nome} (${nota.join(', ')})` : i.nome;
}

export async function escalas(p: Pedido): Promise<Parte | null> {
	const { actor, l } = p;
	if (!podeVerServico(p)) {
		return {
			texto: 'Você não tem permissão para ver as escalas.',
			semPermissao: true,
			usou: l.tipos
		};
	}

	const { funcoes, todas, usou } = await funcoesCitadas(p);
	const doEncontro = p.palavras.filter((w) => !usou.has(w));
	const pessoas = await pessoasCitadas(
		p,
		doEncontro.filter((w) => !l.tipos.includes(w))
	);
	const palavras = pessoas.length > 0 ? l.tipos : doEncontro;
	const achados = await encontrosPedidos(p, palavras);
	if (!achados) return null;
	const fim = cancelado(p, achados);
	if (fim) return fim;
	if (achados.length === 0 && doEncontro.length > 0 && pessoas.length === 0 && !l.minhas) {
		const doTitulo = l.sobra.filter((w) => !usou.has(w));
		return { ...(await semEncontro(p.com({ sobra: doTitulo }))), usou: p.palavras };
	}
	const pronta = (texto: string, semPermissao?: true): Parte => ({
		texto,
		atalhos: [VER_ESCALAS],
		usou: p.palavras,
		...(semPermissao ? { semPermissao } : {})
	});
	/** Um encontro só: "o próximo culto", "a escala do PG". */
	const soUm =
		!l.minhas && pessoas.length === 0 && !l.periodo && (l.um || l.ultimo || doEncontro.length > 0);
	const alvo = soUm ? achados.slice(0, 1) : achados;
	const onde = l.periodo?.rotulo ?? 'nos próximos encontros';

	if (l.semResposta || l.faltaGente || l.naoVai) {
		const meus = alvo.filter((e) => cuidaDaEscala(p, e));
		if (meus.length === 0 && !cuidaDeAlguma(p)) {
			return pronta('As respostas da escala só aparecem para quem cuida dela.', true);
		}
		return pronta(await faltasDaEscala(p, meus, todas));
	}

	const itens = await itensDe(p, alvo);

	if (l.minhas || pessoas.length > 0) {
		const ids = new Set(l.minhas ? [actor.personId] : pessoas.map((x) => x.id));
		const deles = itens.filter((i) => i.personId && ids.has(i.personId) && serve(i, funcoes));
		return pronta(funcoesDe(p, deles, l.minhas ? null : pessoas, daPagina(p, palavras)));
	}
	if (funcoes.length > 0) return pronta(quemFaz(p, itens, funcoes, soUm ? alvo[0] : undefined));

	const comGente = alvo.filter((e) => soUm || itens.some((i) => i.encontro.id === e.id));
	if (comGente.length === 0) return pronta(`Ninguém escalado ${onde}.`);
	const textos = comGente.slice(0, l.periodo ? 6 : 3).map((e) => {
		const dele = itens.filter((i) => i.encontro.id === e.id);
		const vazias = todas.filter(
			(f) => f.ativo && f.tipoEventoId === e.tipoId && !dele.some((i) => i.funcaoId === f.id)
		);
		const linhas = [
			...dele.map((i) => `• ${i.funcao}: ${comSituacao(i)}`),
			...(aindaAberto(p, e) ? vazias.map((f) => `• ${p.escrito(f.nome)}: ninguém ainda`) : [])
		];
		return linhas.length > 0
			? `${comLugar(p, e)}:\n${linhas.join('\n')}`
			: `Ninguém escalado ainda para ${comLugar(p, e)}.`;
	});
	return pronta(textos.join('\n\n'));
}

const serve = (i: Item, funcoes: readonly Funcao[]) =>
	funcoes.length === 0 || funcoes.some((f) => f.id === i.funcaoId);

const cuidaDeAlguma = ({ actor }: Pedido) =>
	can(actor, 'responsibility.manage') || groupsWhere(actor, 'responsibility.manage').length > 0;

/** Onde a própria pessoa, ou quem ela citou, serve. `pessoas` nula: a própria. */
function funcoesDe(
	p: Pedido,
	itens: readonly Item[],
	pessoas: readonly Citada[] | null,
	so: Encontro | null
): string {
	const { l } = p;
	const passado = so ? so.inicio < p.agora : l.passado || l.ultimo;
	const quem = comMaiuscula(
		pessoas ? enumerar(pessoas.map((x) => p.nomeDe(x.id, x.nome))) : 'você'
	);
	if (itens.length === 0) {
		const onde = so
			? `de ${comLugar(p, so)}`
			: (l.periodo?.rotulo ?? (passado ? 'até aqui' : 'dos próximos encontros'));
		return `${quem} não ${passado ? 'aparece' : pessoas && pessoas.length > 1 ? 'estão' : 'está'} na escala ${onde}.`;
	}
	const mostrar = l.um || l.ultimo ? itens.slice(0, 1) : itens;
	return lista(
		`${quem} ${pessoas && pessoas.length > 1 ? 'estão' : passado ? 'esteve' : 'está'} na escala:`,
		mostrar.map((i) => {
			const nota = [
				i.proposta ? 'ainda é uma proposta' : '',
				i.situacao ? (pessoas ? DITO : DITO_A_MIM)[i.situacao] : ''
			].filter(Boolean);
			const nome = pessoas && pessoas.length > 1 ? `${i.nome}, ` : '';
			return `${quando(i.encontro.inicio, p.agora)}: ${nome}${i.funcao} em ${p.escrito(i.encontro.titulo)}${
				nota.length > 0 ? ` (${nota.join(', ')})` : ''
			}`;
		})
	);
}

/** "Quem vai pregar no culto?" */
function quemFaz(
	p: Pedido,
	itens: readonly Item[],
	funcoes: readonly Funcao[],
	encontro: Encontro | undefined
): string {
	const deles = itens.filter((i) => serve(i, funcoes));
	const nomes = enumerar(funcoes.map((f) => p.escrito(f.nome)));
	if (deles.length === 0) {
		const onde = encontro
			? `em ${comLugar(p, encontro)}`
			: (p.l.periodo?.rotulo ?? 'nos próximos encontros');
		return `Ninguém escalado para ${nomes} ${onde}.`;
	}
	const grupos = new Map<string, Item[]>();
	for (const i of deles) {
		const chave = `${i.encontro.id}|${i.funcaoId}`;
		grupos.set(chave, [...(grupos.get(chave) ?? []), i]);
	}
	const linhas = [...grupos.values()].map(
		(g) => `${g[0]!.funcao}: ${enumerar(g.map(comSituacao))}, em ${comLugar(p, g[0]!.encontro)}.`
	);
	// Sem período, vale o encontro mais perto; com ele, todos do período.
	const mostrar = p.l.periodo ? linhas : linhas.slice(0, funcoes.length);
	return mostrar.length === 1 ? mostrar[0]! : mostrar.map((x) => `• ${x}`).join('\n');
}

/** O que falta resolver, para quem cuida da escala: quem não pode, quem não respondeu e onde não há ninguém. */
async function faltasDaEscala(
	p: Pedido,
	alvo: readonly Encontro[],
	todas: readonly Funcao[]
): Promise<string> {
	const { l } = p;
	const itens = await itensDe(p, alvo);
	const onde = (i: Item) => `${i.nome}: ${i.funcao} em ${comLugar(p, i.encontro)}`;
	const blocos: string[] = [];

	if (!l.semResposta) {
		const trocar = itens.filter((i) => precisaDeOutraPessoa(i.situacao));
		if (trocar.length > 0) {
			blocos.push(
				lista(
					'Precisam de outra pessoa:',
					trocar.map((i) => `${onde(i)}, ${DITO[i.situacao!]}`)
				)
			);
		} else if (l.naoVai) blocos.push('Ninguém da escala avisou que não pode.');
	}
	if (l.faltaGente) {
		const vazias = alvo
			.filter((e) => l.periodo || diasDeAntecedencia(p, e) <= 14)
			.flatMap((e) =>
				todas
					.filter(
						(f) =>
							f.ativo &&
							f.tipoEventoId === e.tipoId &&
							!itens.some((i) => i.encontro.id === e.id && i.funcaoId === f.id)
					)
					.map((f) => `${p.escrito(f.nome)} em ${comLugar(p, e)}`)
			);
		if (vazias.length > 0) blocos.push(lista('Sem ninguém ainda:', vazias));
	}
	const calados = itens.filter((i) => i.situacao === 'sem_resposta');
	if (l.semResposta) {
		blocos.push(
			calados.length > 0
				? lista('Ainda não responderam:', calados.map(onde))
				: 'Todo mundo da escala já respondeu.'
		);
	} else if (l.faltaGente) {
		if (blocos.length === 0) blocos.push('Ninguém avisou que não pode.');
		if (calados.length > 0) {
			blocos.push(
				`${contar(calados.length, 'pessoa ainda não respondeu', 'pessoas ainda não responderam')}.`
			);
		}
	}
	return blocos.join('\n\n');
}

const diasDeAntecedencia = ({ agora }: Pedido, e: Encontro) =>
	(e.inicio.getTime() - agora.getTime()) / 86_400_000;

// ---------------------------------------------------------------------------
// Tarefas
// ---------------------------------------------------------------------------

const dataCurta = (iso: string) => iso.slice(5).split('-').reverse().join('/');

export async function tarefas(p: Pedido): Promise<Parte | null> {
	const { actor, l, agora } = p;
	if (!podeVerServico(p)) {
		return {
			texto: 'Você não tem permissão para ver as tarefas.',
			semPermissao: true,
			usou: l.tipos
		};
	}

	let itens = await listarTarefas(p.banco, actor, { status: 'aberta', somenteMinhas: l.minhas });
	let pessoas: Citada[] = [];
	const encontro = daPagina(p);
	if (encontro) itens = itens.filter((t) => t.evento?.id === encontro.id);
	else if (p.palavras.length > 0) {
		pessoas = await pessoasCitadas(p, p.palavras);
		const doTexto = itens.filter((t) => {
			const palavras = new Set(
				[t.titulo, t.evento?.titulo, t.grupo?.nome].flatMap((x) => (x ? palavrasDe(x) : []))
			);
			return p.palavras.every((w) => palavras.has(w));
		});
		const soTipo = l.sobra.length === 0;
		if (pessoas.length > 0) {
			const ids = new Set(pessoas.map((x) => x.id));
			itens = itens.filter((t) => t.responsavel && ids.has(t.responsavel.id));
		} else if (doTexto.length > 0 || soTipo) itens = doTexto;
		else return null;
	}

	const hoje = diaDe(agora);
	const atrasada = (t: (typeof itens)[number]) => t.prazo !== null && t.prazo < hoje;
	const { periodo } = l;
	if (l.atrasadas) itens = itens.filter(atrasada);
	else if (periodo) {
		const [de, ate] = [diaDe(periodo.de), diaDe(periodo.ate)];
		itens = itens.filter((t) => t.prazo !== null && t.prazo >= de && t.prazo < ate);
	}

	const [tipo, tipos] = l.atrasadas
		? ['tarefa atrasada', 'tarefas atrasadas']
		: periodo
			? [`tarefa com prazo ${periodo.rotulo}`, `tarefas com prazo ${periodo.rotulo}`]
			: ['tarefa aberta', 'tarefas abertas'];
	const nomes = enumerar(pessoas.map((x) => p.nomeDe(x.id, x.nome)));
	const pronta = (texto: string): Parte => ({ texto, atalhos: [VER_TAREFAS], usou: p.palavras });
	const deste = encontro ? ` de ${p.escrito(encontro.titulo)}` : '';
	if (itens.length === 0) {
		if (l.minhas) return pronta(`Você não tem ${tipo}${deste}.`);
		const deQue = l.tipos.length > 0 ? ` de ${enumerar(l.tipos.map(nomeDoTipo))}` : '';
		return pronta(nomes ? `Nenhuma ${tipo} com ${nomes}.` : `Nenhuma ${tipo}${deste || deQue}.`);
	}

	const total = contar(itens.length, tipo!, tipos!);
	const nAtrasadas = l.atrasadas ? 0 : itens.filter(atrasada).length;
	const atraso =
		itens.length > 1 && nAtrasadas > 0 ? `, ${contar(nAtrasadas, 'atrasada', 'atrasadas')}` : '';
	const titulo = nomes
		? `Tarefas de ${nomes} (${itens.length}${atraso}):`
		: `${l.minhas ? 'Você tem ' : ''}${total}${deste}${atraso}:`;
	return pronta(
		lista(
			titulo,
			itens.map((t) => {
				const quem =
					l.minhas || !t.responsavel ? '' : `: ${p.nomeDe(t.responsavel.id, t.responsavel.nome)}`;
				const prazo = t.prazo
					? ` (prazo ${dataCurta(t.prazo)}${atrasada(t) ? ', atrasada' : ''})`
					: '';
				return `${p.escrito(t.titulo)}${quem}${prazo}`;
			})
		)
	);
}
