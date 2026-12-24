/** Agenda e presença confirmada: o que está marcado, quando, onde e quem vai. */
import { and, asc, count, desc, eq, gte, inArray, lt, ne, type SQL } from 'drizzle-orm';
import type { Database } from '$server/db';
import { event, eventRegistration, eventType, group, person, presence } from '$server/db/schema';
import { quemFaltaResponder } from '$server/eventos/convidados';
import { respostaAoEncontro } from '$server/eventos/minha-resposta';
import { carregarPublico, filtroVisibilidadeEventos } from '$server/eventos/publico';
import { lerOpcoes } from '$server/eventos/regras';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import { encontroAberto } from '$server/responsabilidades/resposta';
import { comMaiuscula, horaDoEncontro } from '$shared/convite';
import { chavesQueConfirmam, textoDaResposta } from '$shared/rsvp';
import { palavrasDe } from '../frase';
import { numeroDoDia } from '../periodos';
import {
	contar,
	diasAte,
	enumerar,
	lista,
	nomesPorId,
	pessoasCitadas,
	quando,
	type Citada,
	type Parte,
	type Pedido
} from './comum';

const DIA_MS = 86_400_000;

export type Encontro = {
	id: string;
	tipoId: string;
	titulo: string;
	inicio: Date;
	fim: Date | null;
	status: string;
	local: string | null;
	groupId: string | null;
	responsavelId: string | null;
	audienceScope: string;
	rsvpEnabled: boolean;
	rsvpOptions: unknown;
	/** Título e tipo: "o próximo PG" procura só aqui, ou o encontro do "PG Norte" entraria. */
	doTipo: ReadonlySet<string>;
	/** Também o subgrupo e o lugar, para achar o encontro pelo que a pessoa escreveu. */
	palavras: ReadonlySet<string>;
};

export const podeVerEncontros = ({ actor }: Pedido) =>
	can(actor, 'event.view', { personId: actor.personId }) ||
	groupsWhere(actor, 'event.view').length > 0;

/** Os encontros que a pessoa vê, entre os que servem. */
async function buscar(
	banco: Database,
	actor: Actor,
	servem: SQL | undefined,
	ordem: SQL = asc(event.startsAt)
): Promise<Encontro[]> {
	const linhas = await banco
		.select({
			id: event.id,
			tipoId: event.eventTypeId,
			titulo: event.title,
			inicio: event.startsAt,
			fim: event.endsAt,
			status: event.status,
			local: event.location,
			groupId: event.groupId,
			responsavelId: event.responsiblePersonId,
			audienceScope: event.audienceScope,
			rsvpEnabled: event.rsvpEnabled,
			rsvpOptions: event.rsvpOptions,
			tipo: eventType.name,
			tipoSlug: eventType.slug,
			grupo: group.name
		})
		.from(event)
		.innerJoin(eventType, eq(eventType.id, event.eventTypeId))
		.leftJoin(group, eq(group.id, event.groupId))
		.where(
			and(eq(event.teamId, actor.teamId), servem, await filtroVisibilidadeEventos(banco, actor))
		)
		.orderBy(ordem)
		.limit(400);
	const todas = (...textos: Array<string | null>) =>
		new Set(textos.flatMap((t) => (t ? palavrasDe(t) : [])));
	return linhas.map(({ tipo, tipoSlug, grupo, ...e }) => ({
		...e,
		doTipo: todas(e.titulo, tipo, tipoSlug),
		palavras: todas(e.titulo, tipo, tipoSlug, grupo, e.local)
	}));
}

/** Os do período, os que vêm ou os que passaram, sem os cancelados. */
export async function encontros(
	{ banco, actor, agora, l }: Pedido,
	quais: 'periodo' | 'proximos' | 'passados'
): Promise<Encontro[]> {
	const passados = quais === 'passados';
	const [de, ate] =
		quais === 'periodo'
			? [l.periodo!.de, l.periodo!.ate]
			: passados
				? [new Date(agora.getTime() - 731 * DIA_MS), agora]
				: [agora, null];
	return buscar(
		banco,
		actor,
		and(
			ne(event.status, 'cancelled'),
			gte(event.startsAt, de),
			ate ? lt(event.startsAt, ate) : undefined
		),
		passados ? desc(event.startsAt) : asc(event.startsAt)
	);
}

/** O da página aberta, mesmo cancelado; `null` se a pessoa não o vê. */
export const encontroDaPagina = async (banco: Database, actor: Actor, id: string) =>
	(await buscar(banco, actor, eq(event.id, id)))[0] ?? null;

/** Como cada tipo de encontro se escreve, para dizer que ele não foi encontrado. */
const NOMES_DE_TIPO: Record<string, [nome: string, marcado: string]> = {
	pg: ['PG', 'marcado'],
	culto: ['culto', 'marcado'],
	retiro: ['retiro', 'marcado'],
	reuniao: ['reunião', 'marcada'],
	ensaio: ['ensaio', 'marcado'],
	acampamento: ['acampamento', 'marcado'],
	vigilia: ['vigília', 'marcada'],
	confraternizacao: ['confraternização', 'marcada'],
	outside: ['Outside', 'marcado'],
	conferencia: ['conferência', 'marcada'],
	congresso: ['congresso', 'marcado']
};

/** O tipo de encontro como se escreve: "PG", "reunião". */
export const nomeDoTipo = (tipo: string) => NOMES_DE_TIPO[tipo]?.[0] ?? tipo;

/** Os encontros com todas as palavras. */
export function comPalavras(lista: readonly Encontro[], palavras: readonly string[]): Encontro[] {
	const soTipo = palavras.every((w) => Object.hasOwn(NOMES_DE_TIPO, w));
	return lista.filter((e) => {
		const dele = soTipo ? e.doTipo : e.palavras;
		return palavras.every((w) => dele.has(w));
	});
}

export const comLugar = (p: Pedido, e: Encontro) =>
	`${p.escrito(e.titulo)} (${quando(e.inicio, p.agora)})`;

const olhaParaTras = ({ l }: Pedido) => l.passado || l.ultimo;

/** Ainda recebe resposta: não foi cancelado nem terminou. */
export const aindaAberto = ({ agora }: Pedido, e: Encontro) =>
	encontroAberto({ status: e.status, startsAt: e.inicio, endsAt: e.fim }, agora);

/**
 * O encontro da página aberta, quando a pergunta é dele. "Quem vai no PG?" na página de um PG que
 * já passou é do próximo; "nesse PG", não.
 */
export function daPagina(p: Pedido, palavras: readonly string[] = p.palavras): Encontro | null {
	const { aberto, l } = p;
	if (!aberto || !l.daTela || comPalavras([aberto], palavras).length === 0) return null;
	const noSentido = aberto.inicio < p.agora === olhaParaTras(p);
	return palavras.length === 0 || l.este || noSentido ? aberto : null;
}

/** Do encontro cancelado, que só a página aberta traz, não há mais o que dizer. */
export const cancelado = (p: Pedido, achados: readonly Encontro[]): Parte | null =>
	achados[0]?.status === 'cancelled'
		? {
				texto: `${comLugar(p, achados[0])} foi cancelado.`,
				atalhos: [abrir(p, achados[0])],
				usou: p.palavras
			}
		: null;

/**
 * Os encontros de que a pergunta fala. `[]` quando não há nenhum; `null` quando ela cita uma
 * palavra que não é de encontro nenhum, e então a pergunta não é esta.
 */
export async function encontrosPedidos(
	p: Pedido,
	palavras: readonly string[] = p.palavras
): Promise<Encontro[] | null> {
	const este = daPagina(p, palavras);
	if (este) return [este];
	const direcao = p.l.periodo ? 'periodo' : olhaParaTras(p) ? 'passados' : 'proximos';
	const achados = comPalavras(await encontros(p, direcao), palavras);
	if (achados.length > 0 || palavras.every((w) => p.l.tipos.includes(w))) return achados;
	// O título existe, mas não no período ou no sentido perguntado: a resposta diz isso.
	for (const outra of ['proximos', 'passados'] as const) {
		if (outra !== direcao && comPalavras(await encontros(p, outra), palavras).length > 0) return [];
	}
	return null;
}

/** Nada no período ou do tipo pedido: diz isso e aponta o encontro mais perto. */
export async function semEncontro(p: Pedido): Promise<Parte> {
	const { l } = p;
	const proximos = await encontros(p, 'proximos');
	const proximo = comPalavras(proximos, p.palavras)[0];
	const passado =
		!proximo && p.palavras.length > 0
			? comPalavras(await encontros(p, 'passados'), p.palavras)[0]
			: undefined;
	const pronta = (texto: string, e?: Encontro): Parte => ({
		texto,
		...(e ? { atalhos: [abrir(p, e)] } : {}),
		usou: p.palavras
	});

	// Citado pelo título, ele existe, mas não quando a pergunta supõe.
	const citado = l.sobra.length > 0 ? (proximo ?? passado) : undefined;
	if (citado) {
		const dito = l.periodo
			? `não ${proximo ? 'é' : 'foi'} ${l.periodo.rotulo}`
			: proximo
				? 'ainda não aconteceu'
				: 'já aconteceu';
		const titulo = p.escrito(citado.titulo);
		return pronta(`${titulo} ${dito}: ${quando(citado.inicio, p.agora)}.`, citado);
	}

	const periodo = l.periodo ? ` ${l.periodo.rotulo}` : '';
	const tipo = l.tipos.length === 1 ? NOMES_DE_TIPO[l.tipos[0]!] : undefined;
	const nada = tipo
		? olhaParaTras(p)
			? `Não encontrei ${tipo[0]}${periodo || ' que já tenha acontecido'}.`
			: `Não encontrei ${tipo[0]} ${tipo[1]}${periodo}.`
		: l.periodo
			? `${l.periodo.ate <= p.agora ? 'Nenhum encontro' : 'Nada marcado'}${periodo}.`
			: `Nenhum encontro ${olhaParaTras(p) ? 'registrado' : 'marcado'}.`;
	const perto = proximo ?? (passado ? undefined : proximos[0]);
	if (perto) {
		const qual = proximo && p.palavras.length > 0 ? 'O próximo é' : 'O próximo encontro é';
		return pronta(
			`${nada} ${qual} ${p.escrito(perto.titulo)}: ${quando(perto.inicio, p.agora)}.`,
			perto
		);
	}
	return passado
		? pronta(
				`${nada} O último foi ${p.escrito(passado.titulo)}: ${quando(passado.inicio, p.agora)}.`,
				passado
			)
		: pronta(nada);
}

export const abrir = (p: Pedido, e: Encontro) => ({
	rotulo: 'Abrir encontro',
	completo: `Abrir ${p.escrito(e.titulo)}`,
	href: `/eventos/${e.id}`
});
const responder = (p: Pedido, e: Encontro) => ({
	rotulo: 'Responder',
	completo: `Responder: ${p.escrito(e.titulo)}`,
	href: `/eventos/${e.id}`
});
export const VER_EVENTOS = { rotulo: 'Ver eventos', href: '/eventos' };

export async function agenda(p: Pedido): Promise<Parte | null> {
	if (!podeVerEncontros(p)) return semAcessoAosEncontros;
	const { l } = p;
	// "O Fulano vai no PG?" é dele, mesmo quando o encontro é na casa do Fulano; "onde é o PG do
	// Fulano?" é do encontro.
	const pessoas = l.quando ? [] : await pessoasCitadas(p, l.sobra);
	if (pessoas.length > 0) return confirmacoesDe(p, pessoas);
	const achados = await encontrosPedidos(p);
	if (!achados) return null;
	if (achados.length === 0) return semEncontro(p);
	const fim = cancelado(p, achados);
	if (fim) return fim;
	if (l.responsavel) return responsavel(p, achados[0]!);
	if (l.um || l.ultimo) return umEncontro(p, achados[0]!);

	const umDia = l.periodo && numeroDoDia(l.periodo.ate) - numeroDoDia(l.periodo.de) === 1;
	const linhas = achados.map(
		(e) => `${umDia ? horaDoEncontro(e.inicio) : quando(e.inicio, p.agora)}: ${p.escrito(e.titulo)}`
	);
	const onde = l.periodo?.rotulo;
	const titulo = l.quantos
		? `${contar(achados.length, 'encontro', 'encontros')} ${onde ?? 'pela frente'}:`
		: onde
			? `Encontros ${onde}:`
			: l.passado
				? 'Encontros que já aconteceram:'
				: 'Próximos encontros:';
	return { texto: lista(titulo, linhas), atalhos: [VER_EVENTOS], usou: p.palavras };
}

export const semAcessoAosEncontros: Parte = {
	texto: 'Você não tem permissão para ver os encontros.',
	semPermissao: true
};

async function umEncontro(p: Pedido, e: Encontro): Promise<Parte> {
	const dias = diasAte(e.inicio, p.agora);
	const linhas = [
		`${p.escrito(e.titulo)}: ${quando(e.inicio, p.agora)}.${dias > 1 ? ` Faltam ${dias} dias.` : ''}`
	];
	if (e.local) {
		linhas.push(p.paraIa ? 'O local está na tela do encontro.' : `Local: ${p.escrito(e.local)}`);
	} else if (e.inicio > p.agora) linhas.push('O local ainda não foi informado.');
	if (e.inicio <= p.agora) {
		const vieram = await quantosVieram(p, e);
		if (vieram) linhas.push(`${contar(vieram, 'pessoa veio', 'pessoas vieram')}.`);
	}
	const minha = await minhaResposta(p, e);
	if (minha) linhas.push(minha.texto);
	return {
		texto: linhas.join('\n'),
		atalhos: [minha?.falta ? responder(p, e) : abrir(p, e)],
		usou: p.palavras
	};
}

/** Pela chamada, para quem acompanha a frequência; `null` sem permissão. */
async function quantosVieram(p: Pedido, e: Encontro): Promise<number | null> {
	if (!can(p.actor, 'attendance.report', { groupId: e.groupId })) return null;
	const [linha] = await p.banco
		.select({ n: count() })
		.from(presence)
		.where(and(eq(presence.eventId, e.id), inArray(presence.status, ['present', 'late'])));
	return linha?.n ?? 0;
}

async function responsavel(p: Pedido, e: Encontro): Promise<Parte> {
	const nome = e.responsavelId
		? (await nomesPorId(p.banco, [e.responsavelId])).get(e.responsavelId)
		: undefined;
	return {
		texto: nome
			? `Responsável por ${comLugar(p, e)}: ${p.nomeDe(e.responsavelId!, nome)}.`
			: `${comLugar(p, e)} ainda não tem responsável.`,
		atalhos: [abrir(p, e)],
		usou: p.palavras
	};
}

/** O que a pessoa respondeu ao encontro; `null` quando ele não espera resposta dela. */
async function minhaResposta(
	p: Pedido,
	e: Encontro
): Promise<{ texto: string; falta: boolean } | null> {
	if (!aindaAberto(p, e)) return null;
	const r = await respostaAoEncontro(p.banco, p.actor, e);
	if (!r) return null;
	if (!r.minha) return { texto: 'Você ainda não respondeu se vai.', falta: true };
	const dito = p.escrito(textoDaResposta(r.opcoes, r.minha.option));
	return { texto: dito.startsWith('Você ') ? `${dito}.` : `Sua resposta: ${dito}.`, falta: false };
}

// ---------------------------------------------------------------------------
// Quem vai
// ---------------------------------------------------------------------------

type Inscricao = { id: string; nome: string; option: string; guests: number };

const inscricoesDe = (p: Pedido, eventId: string): Promise<Inscricao[]> =>
	p.banco
		.select({
			id: person.id,
			nome: person.fullName,
			option: eventRegistration.option,
			guests: eventRegistration.guests
		})
		.from(eventRegistration)
		.innerJoin(person, eq(person.id, eventRegistration.personId))
		.where(eq(eventRegistration.eventId, eventId))
		.orderBy(asc(person.fullName));

export async function confirmacoes(p: Pedido): Promise<Parte | null> {
	if (!podeVerEncontros(p)) return semAcessoAosEncontros;
	const { l } = p;
	const pessoas = await pessoasCitadas(p, l.sobra);
	if (pessoas.length > 0) return confirmacoesDe(p, pessoas);
	const achados = await encontrosPedidos(p);
	if (!achados) return null;
	if (achados.length === 0) return semEncontro(p);
	const fim = cancelado(p, achados);
	if (fim) return fim;

	const alvo = l.periodo && !l.um ? achados.slice(0, 3) : achados.slice(0, 1);
	if (l.minhas) return minhasRespostas(p, alvo);
	if (l.semResposta && !alvo.some((e) => organiza(p, e))) {
		return {
			texto: 'Quem falta responder só aparece para quem organiza o encontro.',
			semPermissao: true,
			usou: p.palavras
		};
	}
	const textos = await Promise.all(alvo.map((e) => quemVai(p, e)));
	return {
		texto: textos.join('\n\n'),
		atalhos: alvo.length === 1 ? [abrir(p, alvo[0]!)] : [VER_EVENTOS],
		usou: p.palavras
	};
}

const organiza = ({ actor }: Pedido, e: Encontro) =>
	can(actor, 'event.manage', { groupId: e.groupId });

async function minhasRespostas(p: Pedido, alvo: readonly Encontro[]): Promise<Parte> {
	const respostas = await Promise.all(alvo.map((e) => minhaResposta(p, e)));
	const falta = alvo.find((_, i) => respostas[i]?.falta);
	return {
		texto: alvo
			.map(
				(e, i) => `${comLugar(p, e)}\n${respostas[i]?.texto ?? 'Este encontro não pede resposta.'}`
			)
			.join('\n\n'),
		atalhos: [falta ? responder(p, falta) : abrir(p, alvo[0]!)],
		usou: p.palavras
	};
}

async function quemVai(p: Pedido, e: Encontro): Promise<string> {
	const { l } = p;
	const opcoes = lerOpcoes(e.rsvpOptions);
	const confirmam = chavesQueConfirmam(opcoes);
	const inscricoes = await inscricoesDe(p, e.id);
	const com = (teste: (option: string) => boolean) => inscricoes.filter((i) => teste(i.option));
	const vao = com((o) => confirmam.has(o));
	const naoVao = com((o) => o === 'nao_vou');
	const outras = opcoes
		.filter((o) => !confirmam.has(o.key) && o.key !== 'nao_vou')
		.map((o) => ({ rotulo: p.escrito(o.label), pessoas: com((x) => x === o.key) }))
		.filter((o) => o.pessoas.length > 0);
	const convidados = vao.reduce((soma, i) => soma + i.guests, 0);
	const levam = convidados > 0 ? `, mais ${contar(convidados, 'convidado', 'convidados')}` : '';

	const faltam =
		!l.naoVai && aindaAberto(p, e) && e.rsvpEnabled && organiza(p, e)
			? await quemFaltaResponder(p.banco, {
					teamId: p.actor.teamId,
					publico: await carregarPublico(p.banco, e),
					responderam: inscricoes.map((i) => i.id),
					verContatos: false
				})
			: null;

	const soVao = !l.semResposta && !l.naoVai;
	const partes: string[] = [];
	if (l.quantos && !l.quem) {
		if (soVao) {
			partes.push(
				vao.length > 0
					? `${contar(vao.length, 'pessoa vai', 'pessoas vão')}${levam}.`
					: 'Ninguém confirmou ainda.'
			);
			for (const o of outras) {
				partes.push(`${contar(o.pessoas.length, 'respondeu', 'responderam')} "${o.rotulo}".`);
			}
		}
		if (!l.semResposta && (naoVao.length > 0 || l.naoVai)) {
			partes.push(
				naoVao.length > 0
					? `${contar(naoVao.length, 'não vai', 'não vão')}.`
					: 'Ninguém disse que não vai.'
			);
		}
		if (faltam?.length) partes.push(`Falta a resposta de ${faltam.length}.`);
		else if (faltam && l.semResposta) partes.push('Todo mundo já respondeu.');
		return `${comLugar(p, e)}\n${partes.join(' ')}`;
	}

	const linha = (rotulo: string, pessoas: readonly { id: string; nome: string }[], extra = '') =>
		`${rotulo} (${pessoas.length}${extra}): ${enumerar(pessoas.map((x) => p.nomeDe(x.id, x.nome)))}.`;
	if (soVao) {
		partes.push(
			vao.length > 0
				? linha(vao.length === 1 ? 'Vai' : 'Vão', vao, levam)
				: 'Ninguém confirmou ainda.'
		);
	}
	if (!l.semResposta) {
		if (naoVao.length > 0) partes.push(linha(naoVao.length === 1 ? 'Não vai' : 'Não vão', naoVao));
		else if (l.naoVai) partes.push('Ninguém disse que não vai.');
		if (soVao) for (const o of outras) partes.push(linha(o.rotulo, o.pessoas));
	}
	if (faltam?.length) partes.push(linha('Falta responder', faltam));
	else if (faltam && l.semResposta) partes.push('Todo mundo já respondeu.');
	if (partes.length === 0) partes.push('Este encontro não está recebendo respostas.');
	return [comLugar(p, e), ...partes].join('\n');
}

/** "O Fulano vai no PG?" */
async function confirmacoesDe(p: Pedido, pessoas: readonly Citada[]): Promise<Parte | null> {
	const achados = await encontrosPedidos(p, p.l.tipos);
	if (!achados) return null;
	if (achados.length === 0) return semEncontro(p.com({ sobra: [] }));
	const fim = cancelado(p, achados);
	if (fim) return fim;
	const e = achados[0]!;
	const inscricoes = await inscricoesDe(p, e.id);
	const opcoes = lerOpcoes(e.rsvpOptions);
	const confirmam = chavesQueConfirmam(opcoes);
	const linhas = pessoas.map(({ id, nome }) => {
		const i = inscricoes.find((x) => x.id === id);
		const dito = !i
			? 'ainda não respondeu'
			: confirmam.has(i.option)
				? 'disse que vai'
				: i.option === 'nao_vou'
					? 'disse que não vai'
					: `respondeu "${p.escrito(opcoes.find((o) => o.key === i.option)?.label ?? i.option)}"`;
		return `${comMaiuscula(p.nomeDe(id, nome))} ${dito}.`;
	});
	return {
		texto: [comLugar(p, e), ...linhas].join('\n'),
		atalhos: [abrir(p, e)],
		usou: p.palavras
	};
}
