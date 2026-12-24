import { and, asc, eq, gte, inArray, isNull, lte, ne } from 'drizzle-orm';
import type { Database } from '$server/db';
import {
	escala,
	event,
	eventRegistration,
	financeCategory,
	financeTransaction,
	group,
	groupMember,
	person,
	personProfile,
	presence,
	responsabilidade
} from '$server/db/schema';
import { can, groupsWhere, type Actor } from '$server/policy/policy';
import { naoEhMaster } from '$server/lideranca/regras';
import { filtroVisibilidadeEventos } from '$server/eventos/publico';
import { dataLocal } from '$server/eventos/recorrencia';
import { MAIORIDADE, idadeEm } from '$server/pessoas/menores';
import { listarEstagios } from '$server/pessoas/jornada';
import { listarTarefas } from '$server/tarefas/regras';
import { calcularResumoFinanceiro, formatarCentavos } from '$server/financeiro/calculos';
import { presencaDeQuemEstaNaEscala } from '$server/responsabilidades/resposta';
import { precisaDeOutraPessoa, situacaoNaEscala, type SituacaoNaEscala } from '$shared/escala';
import { NOMES_BIBLICOS, PALAVRAS_COMUNS } from './nomes-biblicos';
import { detectarSinaisDeAtencao } from './motor';

/**
 * Perguntas abertas ao assistente (ESCOPO §20, Onda 4).
 *
 * O caminho de toda pergunta:
 *   1. classificar em tópicos (agenda, escalas, tarefas, frequência, atenção,
 *      financeiro, pessoas);
 *   2. coletar os dados de cada tópico com o MESMO RBAC das telas — um tópico
 *      sem permissão vira "sem_permissao" e nenhum dado dele é lido;
 *   3. trocar cada pessoa por um marcador `[P1]`, `[P2]`… (menores também
 *      entram só como código);
 *   4. responder: com o LLM externo, se configurado, senão com texto
 *      determinístico. Os marcadores só viram nome de novo no servidor.
 *
 * O LLM só vê o que a pessoa já vê na tela, sem nome e sem contato.
 */

export const TOPICOS = [
	'agenda',
	'escalas',
	'tarefas',
	'frequencia',
	'atencao',
	'financeiro',
	'pessoas'
] as const;
export type Topico = (typeof TOPICOS)[number];

export const ROTULO_TOPICO: Record<Topico, string> = {
	agenda: 'agenda',
	escalas: 'escalas',
	tarefas: 'tarefas',
	frequencia: 'frequência',
	atencao: 'pessoas que precisam de atenção',
	financeiro: 'financeiro',
	pessoas: 'pessoas da equipe'
};

const PALAVRAS: Record<Topico, RegExp> = {
	agenda:
		/\b(proxim[oa]s?|quando|agenda|encontros?|eventos?|pgs?|culto|retiro|reuni[aoõ]e?s?|calendario|semana que vem|amanha)\b/,
	escalas: /\b(escal[ao]s?|escalad[oa]s?|servir|louvor|recep[cç][aã]o|responsabilidades?)\b/,
	tarefas: /\b(tarefas?|pendencias?|pendentes?|prazos?|atrasad[oa]s?|a fazer|acoes|ata)\b/,
	frequencia:
		/\b(frequencia|presencas?|faltas?|faltou|faltaram|compareceu|vieram|veio|chamadas?)\b/,
	atencao:
		/\b(sumid[oa]s?|sumiu|afastad[oa]s?|atencao|acompanhar|cuidar|visitantes? pront[oa]s?)\b/,
	financeiro:
		/\b(saldo|caixa|dinheiro|gast[oa]s?|gastamos|despesas?|arrecad\w*|ofertas?|contribui\w*|financeiro|reais)\b/,
	pessoas:
		/\b(quant[oa]s (membros|pessoas|visitantes|recorrentes)|membros|visitantes|recorrentes)\b/
};

function normalizar(texto: string): string {
	return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Tópicos que a pergunta menciona, na ordem do catálogo. */
export function classificarPergunta(pergunta: string): Topico[] {
	const t = normalizar(pergunta);
	return TOPICOS.filter((k) => PALAVRAS[k].test(t));
}

const VARIANTES: Record<string, string> = {
	a: 'aáàâã',
	e: 'eéèê',
	i: 'iíì',
	o: 'oóòôõ',
	u: 'uúùü',
	c: 'cç'
};

function corpoSemAcento(palavra: string): string {
	return normalizar(palavra)
		.split('')
		.map((ch) => {
			if (VARIANTES[ch]) return `[${VARIANTES[ch]}]`;
			return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		})
		.join('');
}

/**
 * Regex da palavra inteira, sem diferenciar acento nem maiúscula. Com
 * `foraDeReferencia`, não pega a palavra numa referência bíblica: antes de um
 * capítulo ("João 3:16") nem depois do número do livro ("1 Pedro").
 */
function padraoSemAcento(palavra: string, foraDeReferencia = false): RegExp {
	const antes = foraDeReferencia ? '(?<!\\p{L})(?<![1-3]\\s+)' : '(?<!\\p{L})';
	const depois = foraDeReferencia ? '(?!\\p{L})(?!\\s*\\d)' : '(?!\\p{L})';
	return new RegExp(`${antes}${corpoSemAcento(palavra)}${depois}`, 'giu');
}

/** Duas ou mais partes seguidas do mesmo nome ("Pedro Henrique", "Camila Nascimento"). */
function padraoSequencia(partes: readonly string[]): RegExp {
	const alternativas = [...partes]
		.sort((a, b) => b.length - a.length)
		.map(corpoSemAcento)
		.join('|');
	return new RegExp(
		`(?<!\\p{L})(?:${alternativas})(?:\\s+(?:(?:d[aeo]s?|del)\\s+)?(?:${alternativas}))+(?!\\p{L})`,
		'giu'
	);
}

const CONECTIVOS = new Set(['das', 'dos', 'del']);

/** As partes de um nome que contam sozinhas: 3+ letras, sem "das", "dos" e "del". */
function partesDoNome(nome: string): string[] {
	return nome
		.split(/\s+/)
		.filter((parte) => parte.length >= 3 && !CONECTIVOS.has(parte.toLowerCase()));
}

// ---------------------------------------------------------------------------
// Pseudônimos
// ---------------------------------------------------------------------------

/** Alguém da equipe, como a limpeza de texto livre conhece. */
export type PessoaConhecida = { id: string; nome: string; nascimento: string | null };

/**
 * Registro de pessoas citadas no contexto. Cada pessoa vira `[Pn]`; o nome
 * real fica no servidor e só volta na resposta final. Menor aparece como
 * "participante" mesmo para quem pergunta, e o nome dele também sai do texto
 * livre: nunca vai à IA (ADR 0003).
 */
export class Pseudonimos {
	private porId = new Map<string, string>();
	private exibicao = new Map<string, string>();
	private nomes: Array<{ nome: string; marcador: string; menor: boolean }> = [];

	marcar(id: string, nome: string, nascimento: string | null): string {
		const existente = this.porId.get(id);
		if (existente) return existente;
		const marcador = `[P${this.porId.size + 1}]`;
		const menor = nascimento !== null && idadeEm(nascimento) < MAIORIDADE;
		this.porId.set(id, marcador);
		this.exibicao.set(marcador, menor ? `participante ${marcador.slice(1, -1)}` : nome);
		this.nomes.push({ nome, marcador, menor });
		return marcador;
	}

	/**
	 * Tira nomes conhecidos de texto livre (títulos de tarefa, mensagens do
	 * chat), sem diferenciar acento nem maiúscula. Prefere trocar uma palavra a
	 * mais a deixar um nome passar:
	 * - o nome inteiro e duas ou mais partes seguidas dele sempre viram código;
	 * - cada parte com 3+ letras sozinha também vira, menos a referência bíblica
	 *   ("João 3:16", "1 Pedro") e, de adulto, o nome bíblico ou a palavra comum
	 *   da lista (`nomes-biblicos.ts`), para a pergunta sobre a Bíblia chegar
	 *   inteira. Nome de menor não tem essa exceção (ADR 0003).
	 * Um `[Pn]` escrito por alguém vira `(Pn)`: só o servidor põe códigos no
	 * texto, e só eles voltam como nome.
	 */
	limparTexto(texto: string | null): string | null {
		if (!texto) return texto;
		let saida = texto.replace(/\[P(\d+)\]/gi, '(P$1)');

		const inteiros = [...this.nomes].sort((a, b) => b.nome.length - a.nome.length);
		for (const { nome, marcador } of inteiros) {
			saida = saida.replace(padraoSemAcento(nome), marcador);
		}
		for (const { nome, marcador } of this.nomes) {
			const partes = partesDoNome(nome);
			if (partes.length >= 2) saida = saida.replace(padraoSequencia(partes), marcador);
		}

		const sozinhas = this.nomes
			.flatMap(({ nome, marcador, menor }) =>
				partesDoNome(nome).flatMap((parte) => {
					const chave = normalizar(parte);
					const biblico = NOMES_BIBLICOS.has(chave);
					if (!menor && (biblico || PALAVRAS_COMUNS.has(chave))) return [];
					return [{ padrao: padraoSemAcento(parte, biblico), marcador, tamanho: parte.length }];
				})
			)
			.sort((a, b) => b.tamanho - a.tamanho);
		for (const { padrao, marcador } of sozinhas) {
			saida = saida.replace(padrao, marcador);
		}
		return saida;
	}

	/** Título ou endereço como foi escrito, com os nomes de menores trocados por "participante Pn". */
	semMenores(texto: string): string {
		const menores = new Pseudonimos();
		menores.nomes = this.nomes.filter((n) => n.menor);
		if (menores.nomes.length === 0) return texto;
		const limpo = menores.limparTexto(texto) ?? '';
		return this.revelar(limpo, new Set(menores.nomes.map((n) => n.marcador)));
	}

	/** O nome como a pessoa que pergunta o vê: de menor, "participante Pn". */
	nomeVisivel(id: string, nome: string, nascimento: string | null): string {
		return this.revelar(this.marcar(id, nome, nascimento));
	}

	conhecer(pessoas: readonly PessoaConhecida[]): void {
		for (const p of pessoas) this.marcar(p.id, p.nome, p.nascimento);
	}

	/**
	 * Troca os marcadores pelos nomes (só os que este registro conhece). Com
	 * `somente`, troca apenas esses: um código que o servidor não enviou fica
	 * como está, em vez de virar o nome de alguém.
	 */
	revelar(texto: string, somente?: ReadonlySet<string>): string {
		return texto.replace(/\[P(\d+)\]/g, (m) =>
			somente && !somente.has(m) ? m : (this.exibicao.get(m) ?? m)
		);
	}
}

// ---------------------------------------------------------------------------
// Coleta por tópico (cada uma confere a própria permissão)
// ---------------------------------------------------------------------------

export type Contexto = {
	hoje: string;
	topicos: Partial<Record<Topico, unknown>>;
};

const SEM_PERMISSAO = 'sem_permissao' as const;
const fmtData = (d: Date) =>
	d.toLocaleString('pt-BR', {
		timeZone: 'America/Sao_Paulo',
		weekday: 'short',
		day: '2-digit',
		month: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	});

async function agenda(banco: Database, actor: Actor) {
	const pode =
		can(actor, 'event.view', { personId: actor.personId }) ||
		groupsWhere(actor, 'event.view').length > 0;
	if (!pode) return SEM_PERMISSAO;
	const visibilidade = await filtroVisibilidadeEventos(banco, actor);
	const linhas = await banco
		.select({
			titulo: event.title,
			inicio: event.startsAt,
			local: event.location,
			grupo: group.name
		})
		.from(event)
		.leftJoin(group, eq(group.id, event.groupId))
		.where(
			and(
				eq(event.teamId, actor.teamId),
				ne(event.status, 'cancelled'),
				gte(event.startsAt, new Date()),
				visibilidade
			)
		)
		.orderBy(asc(event.startsAt))
		.limit(8);
	return linhas.map((e) => ({
		titulo: e.titulo,
		quando: fmtData(e.inicio),
		local: e.local,
		subgrupo: e.grupo
	}));
}

const ROTULO_DA_RESPOSTA: Record<SituacaoNaEscala, string> = {
	pode: 'pode',
	nao_pode: 'não pode',
	nao_vai: 'não vai ao encontro',
	sem_resposta: 'ainda não respondeu'
};

async function escalas(banco: Database, actor: Actor, p: Pseudonimos) {
	const veTodas = can(actor, 'responsibility.manage');
	const grupos = groupsWhere(actor, 'responsibility.manage');
	const pode =
		can(actor, 'responsibility.view', { personId: actor.personId }) || veTodas || grupos.length > 0;
	if (!pode) return SEM_PERMISSAO;

	const agora = new Date();
	const linhas = await banco
		.select({
			evento: event.title,
			inicio: event.startsAt,
			eventoGrupo: event.groupId,
			funcao: responsabilidade.nome,
			pessoaId: person.id,
			pessoa: person.fullName,
			nascimento: person.birthDate,
			status: escala.status,
			resposta: escala.resposta,
			presenca: eventRegistration.option
		})
		.from(escala)
		.innerJoin(event, eq(event.id, escala.eventId))
		.innerJoin(responsabilidade, eq(responsabilidade.id, escala.responsabilidadeId))
		.innerJoin(person, eq(person.id, escala.personId))
		.leftJoin(eventRegistration, presencaDeQuemEstaNaEscala)
		.where(
			and(
				eq(event.teamId, actor.teamId),
				ne(event.status, 'cancelled'),
				ne(escala.status, 'trocada'),
				gte(event.startsAt, agora),
				lte(event.startsAt, new Date(agora.getTime() + 21 * 86_400_000))
			)
		)
		.orderBy(asc(event.startsAt));

	return linhas
		.filter(
			(l) =>
				l.pessoaId === actor.personId ||
				veTodas ||
				(l.eventoGrupo !== null && grupos.includes(l.eventoGrupo))
		)
		.map((l) => {
			const situacao = situacaoNaEscala({ ...l, personId: l.pessoaId }, l.presenca);
			return {
				encontro: l.evento,
				quando: fmtData(l.inicio),
				funcao: l.funcao,
				pessoa: p.marcar(l.pessoaId, l.pessoa, l.nascimento),
				ehVoce: l.pessoaId === actor.personId,
				status: l.status,
				// Sem o motivo: ele é da pessoa com a liderança, e este contexto sai do sistema.
				...(situacao ? { resposta: ROTULO_DA_RESPOSTA[situacao] } : {}),
				...(precisaDeOutraPessoa(situacao) ? { precisaDeOutraPessoa: true } : {})
			};
		});
}

/** Pessoas ativas da equipe: a lista que a limpeza de texto livre conhece. */
export async function pessoasDaEquipe(banco: Database, teamId: string): Promise<PessoaConhecida[]> {
	return banco
		.select({ id: person.id, nome: person.fullName, nascimento: person.birthDate })
		.from(person)
		.where(and(eq(person.teamId, teamId), isNull(person.deletedAt)));
}

async function tarefas(banco: Database, actor: Actor, p: Pseudonimos) {
	const pode =
		can(actor, 'responsibility.view', { personId: actor.personId }) ||
		can(actor, 'responsibility.view') ||
		groupsWhere(actor, 'responsibility.view').length > 0;
	if (!pode) return SEM_PERMISSAO;
	const lista = await listarTarefas(banco, actor, { status: 'aberta' });
	// Títulos são texto livre e podem citar qualquer pessoa da equipe.
	p.conhecer(await pessoasDaEquipe(banco, actor.teamId));
	const ids = lista.flatMap((t) => (t.responsavel ? [t.responsavel.id] : []));
	const nasc = new Map(
		ids.length === 0
			? []
			: (
					await banco
						.select({ id: person.id, nascimento: person.birthDate })
						.from(person)
						.where(inArray(person.id, ids))
				).map((x) => [x.id, x.nascimento])
	);
	const hoje = dataLocal(new Date());
	const saida = lista.slice(0, 40).map((t) => ({
		titulo: t.titulo,
		prazo: t.prazo,
		atrasada: t.prazo !== null && t.prazo < hoje,
		responsavel: t.responsavel
			? p.marcar(t.responsavel.id, t.responsavel.nome, nasc.get(t.responsavel.id) ?? null)
			: null,
		ehSua: t.responsavel?.id === actor.personId,
		subgrupo: t.grupo?.nome ?? null
	}));
	// Títulos são texto livre: nomes conhecidos viram marcador.
	return saida.map((t) => ({ ...t, titulo: p.limparTexto(t.titulo) }));
}

/** Pessoas no alcance analítico do ator, sem menores que não autorizaram IA. */
export async function pessoasNoAlcance(
	banco: Database,
	actor: Actor,
	permissao: 'ai.use_analytics' | 'person.view'
) {
	const global = can(actor, permissao);
	const grupos = groupsWhere(actor, permissao);
	if (!global && grupos.length === 0) return null;

	const linhas = await banco
		.select({
			id: person.id,
			nome: person.fullName,
			nascimento: person.birthDate,
			status: personProfile.status,
			groupId: groupMember.groupId
		})
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.leftJoin(groupMember, eq(groupMember.personId, person.id))
		.where(and(eq(person.teamId, actor.teamId), isNull(person.deletedAt), naoEhMaster(person.id)));

	const noEscopo = global
		? linhas
		: linhas.filter((l) => l.groupId !== null && grupos.includes(l.groupId));

	// ADR 0003 (emenda de 10/12/2026): menores entram sem pedir consentimento,
	// só como código.
	return noEscopo;
}

/** Quem vale a pena procurar; `null` sem permissão. */
export async function sinaisDaEquipe(
	banco: Database,
	actor: Actor
): Promise<{
	/** Sem nenhuma chamada em 60 dias, a falta de presença não diz nada. */
	houveChamada: boolean;
	pessoas: Array<PessoaConhecida & { sinal: string; presencas60dias: number }>;
} | null> {
	const pessoas = await pessoasNoAlcance(banco, actor, 'ai.use_analytics');
	if (!pessoas) return null;
	const desde = new Date(Date.now() - 60 * 86_400_000);
	const ids = pessoas.map((x) => x.id);
	const presencas =
		ids.length === 0
			? []
			: await banco
					.select({ personId: presence.personId, status: presence.status })
					.from(presence)
					.where(and(inArray(presence.personId, ids), gte(presence.registeredAt, desde)));
	const conta = new Map<string, number>();
	for (const pr of presencas) {
		if (pr.status === 'present' || pr.status === 'late') {
			conta.set(pr.personId, (conta.get(pr.personId) ?? 0) + 1);
		}
	}
	const { sinais } = detectarSinaisDeAtencao({
		pessoas: pessoas.map((x) => ({
			id: x.id,
			nome: x.nome,
			birthDate: x.nascimento,
			status: x.status ?? 'visitante',
			presencasUltimos60Dias: conta.get(x.id) ?? 0
		}))
	});
	const porId = new Map(pessoas.map((x) => [x.id, x]));
	return {
		houveChamada: presencas.length > 0,
		pessoas: sinais.map((s) => {
			const { id, nome, nascimento } = porId.get(s.personId)!;
			return {
				id,
				nome,
				nascimento,
				sinal:
					s.tipo === 'afastamento' ? 'sem presença em 60 dias' : 'visitante frequente (3+ vezes)',
				presencas60dias: conta.get(id) ?? 0
			};
		})
	};
}

async function atencao(banco: Database, actor: Actor, p: Pseudonimos) {
	const sinais = await sinaisDaEquipe(banco, actor);
	if (!sinais) return SEM_PERMISSAO;
	return sinais.pessoas.map((s) => ({
		pessoa: p.marcar(s.id, s.nome, s.nascimento),
		tipo: s.sinal,
		presencas60dias: s.presencas60dias
	}));
}

async function frequencia(banco: Database, actor: Actor) {
	const propria = can(actor, 'attendance.view', { personId: actor.personId });
	const relatorioGlobal = can(actor, 'attendance.report');
	const gruposRelatorio = groupsWhere(actor, 'attendance.report');
	if (!propria && !relatorioGlobal && gruposRelatorio.length === 0) return SEM_PERMISSAO;

	const desde = new Date(Date.now() - 60 * 86_400_000);
	const eventos = await banco
		.select({ id: event.id, titulo: event.title, inicio: event.startsAt, groupId: event.groupId })
		.from(event)
		.where(
			and(
				eq(event.teamId, actor.teamId),
				ne(event.status, 'cancelled'),
				gte(event.startsAt, desde),
				lte(event.startsAt, new Date())
			)
		)
		.orderBy(asc(event.startsAt));
	const ids = eventos.map((e) => e.id);
	const presencas =
		ids.length === 0
			? []
			: await banco
					.select({
						eventId: presence.eventId,
						personId: presence.personId,
						status: presence.status
					})
					.from(presence)
					.where(inArray(presence.eventId, ids));
	const veio = (s: string) => s === 'present' || s === 'late';

	const comChamada = eventos.filter((e) => presencas.some((p) => p.eventId === e.id));
	const minhas = presencas.filter((p) => p.personId === actor.personId);

	const visiveis = relatorioGlobal
		? comChamada
		: comChamada.filter((e) => e.groupId !== null && gruposRelatorio.includes(e.groupId));

	return {
		periodo: 'últimos 60 dias',
		suaPresenca: propria
			? {
					encontrosComChamada: comChamada.length,
					veio: minhas.filter((p) => veio(p.status)).length
				}
			: null,
		encontros: visiveis.slice(-12).map((e) => ({
			titulo: e.titulo,
			quando: fmtData(e.inicio),
			presentes: presencas.filter((p) => p.eventId === e.id && veio(p.status)).length
		}))
	};
}

async function financeiro(banco: Database, actor: Actor) {
	// Mesma regra do resumo financeiro da IA (RF-10.2): `ai.use_finance` + ver tudo.
	if (!can(actor, 'ai.use_finance') || !can(actor, 'finance.view_all')) return SEM_PERMISSAO;
	const desde = new Date(Date.now() - 90 * 86_400_000);
	const movs = await banco
		.select({
			kind: financeTransaction.kind,
			amountCents: financeTransaction.amountCents,
			status: financeTransaction.status,
			reversesTransactionId: financeTransaction.reversesTransactionId,
			systemKind: financeCategory.systemKind
		})
		.from(financeTransaction)
		.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
		.where(
			and(eq(financeTransaction.teamId, actor.teamId), gte(financeTransaction.occurredAt, desde))
		);
	const r = calcularResumoFinanceiro(movs);
	return {
		periodo: 'últimos 90 dias',
		arrecadado: formatarCentavos(r.arrecadadoCents),
		despesas: formatarCentavos(r.despesasCents),
		saldoDoPeriodo: formatarCentavos(r.saldoCents),
		pendentesDeAprovacao: formatarCentavos(r.pendentesAprovacaoCents),
		movimentacoes: r.totalMovimentacoes
	};
}

async function pessoasTopico(banco: Database, actor: Actor) {
	const pessoas = await pessoasNoAlcance(banco, actor, 'person.view');
	if (!pessoas) return SEM_PERMISSAO;
	const estagios = await listarEstagios(banco, actor.teamId);
	const rotulo = new Map(estagios.map((e) => [e.key, e.label]));
	const porEstagio: Record<string, number> = {};
	for (const x of pessoas) {
		const chave = rotulo.get(x.status ?? 'visitante') ?? x.status ?? 'Visitante';
		porEstagio[chave] = (porEstagio[chave] ?? 0) + 1;
	}
	return {
		alcance: can(actor, 'person.view') ? 'equipe toda' : 'seus subgrupos',
		total: pessoas.length,
		porEstagio
	};
}

/** "segunda-feira, 07 de dezembro de 2026", no fuso de Brasília. */
export function hojeEmBrasilia(agora: Date = new Date()): string {
	return agora.toLocaleDateString('pt-BR', {
		timeZone: 'America/Sao_Paulo',
		weekday: 'long',
		day: '2-digit',
		month: 'long',
		year: 'numeric'
	});
}

/** Coleta os tópicos pedidos, cada um com sua própria checagem de permissão. */
export async function coletarContexto(
	banco: Database,
	actor: Actor,
	topicos: readonly Topico[],
	p: Pseudonimos
): Promise<Contexto> {
	const contexto: Contexto = { hoje: hojeEmBrasilia(), topicos: {} };
	for (const t of topicos) {
		contexto.topicos[t] =
			t === 'agenda'
				? await agenda(banco, actor)
				: t === 'escalas'
					? await escalas(banco, actor, p)
					: t === 'tarefas'
						? await tarefas(banco, actor, p)
						: t === 'frequencia'
							? await frequencia(banco, actor)
							: t === 'atencao'
								? await atencao(banco, actor, p)
								: t === 'financeiro'
									? await financeiro(banco, actor)
									: await pessoasTopico(banco, actor);
	}
	return contexto;
}

// ---------------------------------------------------------------------------
// Resposta determinística (sem LLM)
// ---------------------------------------------------------------------------

export const AJUDA =
	'Posso responder sobre: próximos encontros, escalas, tarefas abertas, frequência, ' +
	'quem precisa de atenção, financeiro e quantas pessoas há em cada estágio — sempre ' +
	'dentro do que você tem permissão para ver. Ex.: "Quais são minhas tarefas?", ' +
	'"Quando é o próximo PG?", "Quem está sumido?".';

type Linha = Record<string, unknown>;

export function responderDeterministico(contexto: Contexto): string {
	const partes: string[] = [];
	for (const [topico, dados] of Object.entries(contexto.topicos) as Array<[Topico, unknown]>) {
		const nome = ROTULO_TOPICO[topico];
		if (dados === SEM_PERMISSAO) {
			partes.push(`Sobre ${nome}: você não tem permissão para ver esses dados.`);
			continue;
		}
		if (topico === 'agenda') {
			const l = dados as Linha[];
			partes.push(
				l.length === 0
					? 'Não há encontros marcados.'
					: `Próximos encontros:\n${l.map((e) => `• ${e.titulo} — ${e.quando}${e.local ? ` (${e.local})` : ''}`).join('\n')}`
			);
		} else if (topico === 'escalas') {
			const l = dados as Linha[];
			const minhas = l.filter((e) => e.ehVoce);
			partes.push(
				l.length === 0
					? 'Ninguém escalado nas próximas três semanas.'
					: `Escalas das próximas três semanas${minhas.length ? ` (você está em ${minhas.length})` : ''}:\n${l
							.slice(0, 15)
							.map(
								(e) =>
									`• ${e.encontro} — ${e.quando}: ${e.funcao} com ${e.pessoa}${e.precisaDeOutraPessoa ? ` (${e.resposta})` : ''}`
							)
							.join('\n')}`
			);
		} else if (topico === 'tarefas') {
			const l = dados as Linha[];
			const atrasadas = l.filter((t) => t.atrasada).length;
			partes.push(
				l.length === 0
					? 'Nenhuma tarefa aberta.'
					: `${l.length} tarefa(s) aberta(s)${atrasadas ? `, ${atrasadas} atrasada(s)` : ''}:\n${l
							.slice(0, 15)
							.map(
								(t) =>
									`• ${t.titulo}${t.responsavel ? ` — ${t.responsavel}` : ''}${t.prazo ? ` (prazo ${String(t.prazo).split('-').reverse().join('/')})` : ''}`
							)
							.join('\n')}`
			);
		} else if (topico === 'frequencia') {
			const f = dados as {
				suaPresenca: { encontrosComChamada: number; veio: number } | null;
				encontros: Linha[];
			};
			const linhas: string[] = [];
			if (f.suaPresenca) {
				linhas.push(
					`Nos últimos 60 dias você veio a ${f.suaPresenca.veio} encontro(s) com chamada.`
				);
			}
			if (f.encontros.length > 0) {
				linhas.push(
					`Presentes por encontro:\n${f.encontros.map((e) => `• ${e.titulo} (${e.quando}): ${e.presentes}`).join('\n')}`
				);
			}
			partes.push(linhas.join('\n') || 'Nenhuma chamada nos últimos 60 dias.');
		} else if (topico === 'atencao') {
			const l = dados as Linha[];
			partes.push(
				l.length === 0
					? 'Ninguém com sinal de atenção nos últimos 60 dias.'
					: `Vale procurar:\n${l.map((s) => `• ${s.pessoa}: ${s.tipo}`).join('\n')}`
			);
		} else if (topico === 'financeiro') {
			const f = dados as Linha;
			partes.push(
				`Nos últimos 90 dias: arrecadado ${f.arrecadado}, despesas ${f.despesas}, saldo do período ${f.saldoDoPeriodo}. Pendente de aprovação: ${f.pendentesDeAprovacao}.`
			);
		} else if (topico === 'pessoas') {
			const f = dados as { total: number; alcance: string; porEstagio: Record<string, number> };
			partes.push(
				`${f.total} pessoa(s) em ${f.alcance}: ${Object.entries(f.porEstagio)
					.map(([k, v]) => `${v} ${k.toLowerCase()}`)
					.join(', ')}.`
			);
		}
	}
	return partes.join('\n\n') || AJUDA;
}
