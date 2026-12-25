/**
 * O que as respostas diretas dividem: o pedido, a forma da resposta e o jeito de escrever datas,
 * listas e nomes. O mesmo texto serve à pessoa e, com códigos no lugar dos nomes, à IA.
 */
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '$server/db';
import { person, personProfile } from '$server/db/schema';
import { naoEhMaster } from '$server/lideranca/regras';
import { nascimentoQueVale } from '$server/pessoas/nascimento';
import type { Actor } from '$server/policy/policy';
import type { Atalho } from '$shared/conversa-ia';
import { diaDoEncontro, horaDoEncontro } from '$shared/convite';
import { MAIORIDADE, idadeEm } from '$shared/idade';
import { palavrasDosNomes } from '../grafia';
import type { Leitura } from '../leitura';
import { numeroDoDia } from '../periodos';
import type { PessoaConhecida, Pseudonimos } from '../pseudonimos';
import type { Encontro } from './encontros';

/** `completo`: o rótulo quando há outro botão com o mesmo nome ("Abrir PG da Semana"). */
type AtalhoDaParte = Atalho & { completo?: string };

export type Parte = {
	texto: string;
	atalhos?: AtalhoDaParte[];
	/** Faltou permissão para o que foi perguntado. */
	semPermissao?: true;
	/** Palavras da pergunta que a resposta levou em conta. Se sobrar alguma, ela não serve. */
	usou?: readonly string[];
};

/** O encontro da página aberta, e quantas das últimas mensagens da pessoa foram feitas nela. */
export type Pagina = { encontro: Encontro; perguntas: number };

export type Opcoes = {
	agora: Date;
	p: Pseudonimos;
	equipe: readonly PessoaConhecida[];
	pagina?: Pagina | null;
};

/** `null`: esta parte do app não entendeu a pergunta, e ela fica para a conversa. */
export type Resposta = (pedido: Pedido) => Promise<Parte | null>;

export class Pedido {
	/** Tipos de encontro citados e o que o leitor não reconheceu: cada resposta diz o que usou. */
	readonly palavras: readonly string[];
	readonly agora: Date;
	/** O encontro da página aberta, se houver uma. */
	readonly aberto: Encontro | null;
	/** O texto vai à IA: nome e contato viram código, e o endereço fica de fora (ADR 0003). */
	readonly paraIa: boolean;
	/** Como a pessoa escreveu, para achar nome com outra grafia. */
	readonly textos: readonly string[];
	private readonly p: Pseudonimos;
	private readonly nascimentos: ReadonlyMap<string, string | null>;

	constructor(
		readonly banco: Database,
		readonly actor: Actor,
		readonly l: Leitura,
		{ agora, p, equipe, pagina, paraIa = false }: Opcoes & { paraIa?: boolean },
		textos: readonly string[]
	) {
		this.agora = agora;
		this.p = p;
		this.aberto = pagina?.encontro ?? null;
		this.paraIa = paraIa;
		this.textos = textos;
		this.palavras = [...l.tipos, ...l.sobra];
		this.nascimentos = new Map(equipe.map((x) => [x.id, x.nascimento]));
	}

	com(mudancas: Partial<Leitura>): Pedido {
		const novo = Object.create(Pedido.prototype) as Pedido;
		const l = { ...this.l, ...mudancas };
		return Object.assign(novo, this, { l, palavras: [...l.tipos, ...l.sobra] });
	}

	ehMenor(id: string): boolean {
		const nascimento = this.nascimentos.get(id) ?? null;
		return nascimento !== null && idadeEm(nascimento, this.agora) < MAIORIDADE;
	}

	/** "você", o nome, ou "participante P3" quando é de menor; para a IA, só o código. */
	nomeDe(id: string, nome: string): string {
		if (id === this.actor.personId) return 'você';
		const nascimento = this.nascimentos.get(id) ?? null;
		return this.paraIa
			? this.p.codigoDe(id, nome, nascimento)
			: this.p.nomeVisivel(id, nome, nascimento);
	}

	/**
	 * Texto que alguém escreveu no sistema: título, lugar, função, tarefa, conta, estágio. Sai sem
	 * nome de menor; para a IA, sem nome nenhum. Todo texto vindo do banco passa por aqui.
	 */
	escrito(texto: string): string {
		return this.paraIa ? this.p.limparTexto(texto, { semExcecao: true }) : this.p.semMenores(texto);
	}
}

// ---------------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------------

const anoDe = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).getUTCFullYear();

/** "sexta-feira, 25/12", com o ano quando não é este. */
export function dia(d: Date, agora: Date): string {
	const ano = anoDe(d);
	return `${diaDoEncontro(d)}${ano === anoDe(agora) ? '' : `/${ano}`}`;
}

/** "hoje, às 19h", "amanhã, quinta-feira, 24/12, às 19h" ou "sábado, 26/12, às 19h30". */
export function quando(d: Date, agora: Date): string {
	const hora = `às ${horaDoEncontro(d)}`;
	const dias = diasAte(d, agora);
	if (dias === 0) return `hoje, ${hora}`;
	return `${dias === 1 ? 'amanhã, ' : ''}${dia(d, agora)}, ${hora}`;
}

export const diasAte = (d: Date, agora: Date) => numeroDoDia(d) - numeroDoDia(agora);

export const dentro = (d: Date, periodo: { de: Date; ate: Date }) =>
	d >= periodo.de && d < periodo.ate;

// ---------------------------------------------------------------------------
// Listas
// ---------------------------------------------------------------------------

/** "Fulano", "Fulano e Beltrana", "Fulano, Beltrana e Ciclano". */
export function enumerar(itens: readonly string[], max = 40): string {
	const mostrados = itens.slice(0, max);
	const resto = itens.length - mostrados.length;
	if (resto > 0) return `${mostrados.join(', ')} e mais ${resto}`;
	if (mostrados.length < 2) return mostrados.join('');
	return `${mostrados.slice(0, -1).join(', ')} e ${mostrados.at(-1)}`;
}

/** Uma linha por item, com o que ficou de fora dito no fim. */
export function lista(titulo: string, itens: readonly string[], max = 12): string {
	const resto = itens.length - max;
	return [
		titulo,
		...itens.slice(0, max).map((i) => `• ${i}`),
		...(resto > 0 ? [`E mais ${resto}.`] : [])
	].join('\n');
}

export const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// ---------------------------------------------------------------------------
// Pessoas citadas
// ---------------------------------------------------------------------------

export type Citada = { id: string; nome: string };

/**
 * Quem a pergunta cita pelo nome, só entre adultos: nome de menor não é reconhecido aqui. Todas as
 * palavras têm de estar no mesmo nome; mais de uma pessoa pode servir.
 */
export async function pessoasCitadas(
	{ banco, actor, agora, textos }: Pedido,
	palavras: readonly string[]
): Promise<Citada[]> {
	if (palavras.length === 0) return [];
	const equipe = await banco
		.select({ id: person.id, nome: person.fullName, nascimento: nascimentoQueVale })
		.from(person)
		.leftJoin(personProfile, eq(personProfile.personId, person.id))
		.where(and(eq(person.teamId, actor.teamId), isNull(person.deletedAt), naoEhMaster(person.id)));
	const adultos = equipe.filter(
		(x) => x.nascimento === null || idadeEm(x.nascimento, agora) >= MAIORIDADE
	);
	const nomes = palavrasDosNomes(
		adultos.map((x) => x.nome),
		textos
	);
	return adultos.filter((_, i) => palavras.every((w) => w.length > 2 && nomes[i]!.has(w)));
}

/** O nome de cada pessoa pelo id. */
export async function nomesPorId(
	banco: Database,
	ids: readonly string[]
): Promise<Map<string, string>> {
	if (ids.length === 0) return new Map();
	const linhas = await banco
		.select({ id: person.id, nome: person.fullName })
		.from(person)
		.where(inArray(person.id, [...new Set(ids)]));
	return new Map(linhas.map((x) => [x.id, x.nome]));
}
