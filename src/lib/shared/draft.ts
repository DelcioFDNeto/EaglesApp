/**
 * Regras do Draft que a tela e os testes compartilham: naipes, tamanho dos times, ajuste na mão,
 * rodadas da revelação, convite e o elenco. Sem banco e sem navegador.
 */

import {
	ATRIBUTOS,
	arredondar1,
	atributosCompletos,
	calcularMediasTime,
	mediaAtributos,
	type AtributosPessoa,
	type ChaveAtributo,
	type NotasAtributos,
	type TimeDraftCalculado
} from './atributos';

// --- Naipes ------------------------------------------------------------------------------------

/** No que a pessoa é boa. Coringa é quem é parelho nos quatro. */
export type Naipe = ChaveAtributo | 'coringa';

export const NAIPES: Record<Naipe, { rotulo: string; sigla: string; explica: string }> = {
	fisico: { rotulo: 'Físico', sigla: 'FIS', explica: 'Força, velocidade e fôlego.' },
	biblico: { rotulo: 'Bíblico', sigla: 'BIB', explica: 'Bíblia na ponta da língua.' },
	mental: { rotulo: 'Mental', sigla: 'MEN', explica: 'Estratégia, foco e raciocínio rápido.' },
	coordenacaoMotora: {
		rotulo: 'Coordenação',
		sigla: 'MOT',
		explica: 'Agilidade, precisão e equilíbrio.'
	},
	coringa: {
		rotulo: 'Coringa',
		// Por extenso: "COR" se lê como a palavra "cor".
		sigla: 'Coringa',
		explica: 'Parelho nos quatro: joga em qualquer prova.'
	}
};

export const ORDEM_DOS_NAIPES: Naipe[] = [...ATRIBUTOS.map((a) => a.chave), 'coringa'];

/** Diferença, em pontos, até a qual os quatro eixos contam como parelhos. */
const FOLGA_DO_CORINGA = 1;

/** O eixo mais forte. Empate no alto dá mais de um; sem as quatro notas, nenhum. */
export function naipesDe(notas: NotasAtributos): Naipe[] {
	if (!atributosCompletos(notas)) return [];
	const valores = ATRIBUTOS.map((a) => notas[a.chave]!);
	const maior = Math.max(...valores);
	if (maior - Math.min(...valores) <= FOLGA_DO_CORINGA) return ['coringa'];
	return ATRIBUTOS.filter((a) => notas[a.chave] === maior).map((a) => a.chave);
}

// --- Dividir a turma ---------------------------------------------------------------------------

export const MIN_TIMES = 2;
export const MAX_TIMES = 8;
/** Quanta gente a montagem automática aceita de uma vez. */
export const MAX_PESSOAS = 80;

/** Um bom tamanho de time para gincana: é daqui que sai o número de times já preenchido. */
const PESSOAS_POR_TIME = 6;

export function timesSugeridos(pessoas: number): number {
	return Math.min(MAX_TIMES, Math.max(MIN_TIMES, Math.round(pessoas / PESSOAS_POR_TIME)));
}

/** Um nome para cada time possível, para quem quiser trocar "Time 1" por algo da equipe. */
export const NOMES_DAS_TRIBOS = [
	'Judá',
	'Levi',
	'Benjamim',
	'Efraim',
	'Naftali',
	'Gade',
	'Aser',
	'Zebulom'
];

/** "3 times de 6 e 1 de 5", ou quanta gente falta. */
export function descreverDivisao(pessoas: number, times: number): string {
	const faltam = times - pessoas;
	if (faltam > 0) {
		return `${faltam === 1 ? 'Falta 1 pessoa' : `Faltam ${faltam} pessoas`} para ${times} times`;
	}
	const base = Math.floor(pessoas / times);
	const maiores = pessoas % times;
	if (maiores === 0) return `${times} times de ${base}`;
	return `${maiores} ${maiores === 1 ? 'time' : 'times'} de ${base + 1} e ${times - maiores} de ${base}`;
}

// --- Ajustar na mão ----------------------------------------------------------------------------

type Membro = TimeDraftCalculado['membros'][number];

function comMembros(time: TimeDraftCalculado, membros: Membro[]): TimeDraftCalculado {
	const ordenados = [...membros].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
	return {
		...time,
		membros: ordenados,
		totalMembros: ordenados.length,
		medias: calcularMediasTime(ordenados)
	};
}

type Mesa = { nome: string; membros: Array<{ personId: string }> };

/** Em que time a pessoa está, ou -1. */
export function timeDaPessoa(times: Mesa[], personId: string | null): number {
	if (!personId) return -1;
	return times.findIndex((t) => t.membros.some((m) => m.personId === personId));
}

/** Leva a pessoa para outro time. Devolve a mesma lista quando não há o que mudar. */
export function moverPessoa(
	times: TimeDraftCalculado[],
	personId: string,
	destino: number
): TimeDraftCalculado[] {
	const origem = timeDaPessoa(times, personId);
	if (origem === -1 || origem === destino || !times[destino]) return times;
	const pessoa = times[origem]!.membros.find((m) => m.personId === personId)!;
	return times.map((time, i) => {
		if (i === origem) {
			return comMembros(
				time,
				time.membros.filter((m) => m.personId !== personId)
			);
		}
		return i === destino ? comMembros(time, [...time.membros, pessoa]) : time;
	});
}

/** Troca duas pessoas de lugar, sem mudar o tamanho dos times. */
export function trocarPessoas(
	times: TimeDraftCalculado[],
	umId: string,
	outroId: string
): TimeDraftCalculado[] {
	const a = timeDaPessoa(times, umId);
	const b = timeDaPessoa(times, outroId);
	if (a === -1 || b === -1 || a === b) return times;
	return moverPessoa(moverPessoa(times, umId, b), outroId, a);
}

export type Desnivel = { eixo: ChaveAtributo; diferenca: number; maior: string; menor: string };

/** O atributo em que os times mais se afastam, e quais são os dois. */
export function maiorDesnivel(
	times: Array<Pick<TimeDraftCalculado, 'nome' | 'medias'>>
): Desnivel | null {
	let pior: Desnivel | null = null;
	for (const { chave } of ATRIBUTOS) {
		const comNota = times.filter((t) => t.medias[chave] !== null);
		if (comNota.length < 2) continue;
		const porNota = [...comNota].sort((x, y) => y.medias[chave]! - x.medias[chave]!);
		const maior = porNota[0]!;
		const menor = porNota.at(-1)!;
		const diferenca = arredondar1(maior.medias[chave]! - menor.medias[chave]!);
		if (diferenca > (pior?.diferenca ?? 0)) {
			pior = { eixo: chave, diferenca, maior: maior.nome, menor: menor.nome };
		}
	}
	return pior;
}

// --- A revelação -------------------------------------------------------------------------------

/** Mais que isso vira espera: os times grandes juntam cartas por rodada. */
export const MAX_RODADAS = 8;

/** Sorteio que dá sempre a mesma sequência para a mesma semente. */
function sorteio(semente: string): () => number {
	let h = 2166136261;
	for (const letra of semente) h = Math.imul(h ^ letra.codePointAt(0)!, 16777619);
	return () => {
		h = (h + 0x6d2b79f5) | 0;
		let t = Math.imul(h ^ (h >>> 15), 1 | h);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A mesma ordem embaralhada toda vez que a semente é a mesma. */
export function embaralhar<T>(lista: T[], semente: string): T[] {
	const proximo = sorteio(semente);
	const copia = [...lista];
	for (let i = copia.length - 1; i > 0; i--) {
		const j = Math.floor(proximo() * (i + 1));
		[copia[i], copia[j]] = [copia[j]!, copia[i]!];
	}
	return copia;
}

/** Quantas cartas o time vira em cada rodada: a última é sempre uma só. */
function cartasPorRodada(pessoas: number, rodadas: number): number[] {
	if (pessoas <= rodadas) {
		return Array.from({ length: rodadas }, (_, r) => (r >= rodadas - pessoas ? 1 : 0));
	}
	const antes = rodadas - 1;
	const base = Math.floor((pessoas - 1) / antes);
	const sobra = (pessoas - 1) % antes;
	return [...Array.from({ length: antes }, (_, r) => base + (r < sobra ? 1 : 0)), 1];
}

/**
 * `rodadas[r][t]` são as cartas que o time `t` vira na rodada `r`. Todos terminam juntos, com uma
 * carta em cada mesa, e a de quem assiste (`meuId`) é a última do time dela. A ordem sai do Draft
 * salvo (`semente`): é a mesma em todo aparelho.
 */
export function rodadasDaRevelacao<M extends { personId: string }>(
	times: M[][],
	semente: string,
	meuId: string | null = null
): M[][][] {
	const maior = Math.max(0, ...times.map((t) => t.length));
	const total = Math.min(MAX_RODADAS, maior);
	const filas = times.map((membros, t) => {
		const fila = embaralhar(membros, `${semente}:${t}`);
		const eu = fila.findIndex((m) => m.personId === meuId);
		if (eu !== -1) fila.push(...fila.splice(eu, 1));
		return fila;
	});
	const quantas = filas.map((fila) => cartasPorRodada(fila.length, total));
	return Array.from({ length: total }, (_, r) =>
		filas.map((fila, t) => {
			const ja = quantas[t]!.slice(0, r).reduce((soma, n) => soma + n, 0);
			return fila.slice(ja, ja + quantas[t]![r]!);
		})
	);
}

// --- Convidar ----------------------------------------------------------------------------------

/** O endereço que abre um Draft salvo, já na revelação. */
export function linkDoDraft(origem: string, id: string): string {
	return `${origem}/draft?draft=${id}`;
}

/** O recado do WhatsApp que chama para a revelação. Não diz quem caiu em que time. */
export function convitePara(titulo: string, link: string): string {
	return [
		`*${titulo.trim()}*`,
		'Os times saíram. Abra o app para descobrir em qual você caiu:',
		link
	].join('\n\n');
}

// --- Elenco ------------------------------------------------------------------------------------

export type PerfilDoElenco = {
	id: string;
	nome: string;
	apelido?: string | null;
	ehMembro: boolean;
	grupo: { id: string; nome: string } | null;
	atributos: AtributosPessoa;
};

export type FiltroDoElenco = {
	busca: string;
	/** `todos`, `sem` (sem subgrupo) ou o id do subgrupo. */
	grupo: string;
	soMembros: boolean;
	/** `sem` é quem ainda não tem as quatro notas. */
	naipe: Naipe | 'todos' | 'sem';
};

const semAcento = (texto: string): string =>
	texto
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLocaleLowerCase('pt-BR')
		.trim();

export function filtrarElenco<P extends PerfilDoElenco>(perfis: P[], filtro: FiltroDoElenco): P[] {
	const busca = semAcento(filtro.busca);
	return perfis.filter((p) => {
		if (filtro.soMembros && !p.ehMembro) return false;
		if (filtro.grupo === 'sem' && p.grupo) return false;
		if (!['todos', 'sem'].includes(filtro.grupo) && p.grupo?.id !== filtro.grupo) return false;
		if (filtro.naipe !== 'todos') {
			const naipes = naipesDe(p.atributos);
			if (filtro.naipe === 'sem' ? naipes.length > 0 : !naipes.includes(filtro.naipe)) return false;
		}
		if (!busca) return true;
		return [p.nome, p.apelido, p.atributos.pontosFortes].some(
			(texto) => texto && semAcento(texto).includes(busca)
		);
	});
}

export type OrdemDoElenco = 'nome' | 'media' | ChaveAtributo;

/** Pelo nome, ou da nota maior para a menor, com quem não tem nota no fim. */
export function ordenarElenco<P extends PerfilDoElenco>(perfis: P[], ordem: OrdemDoElenco): P[] {
	return [...perfis].sort((a, b) => {
		if (ordem !== 'nome') {
			const diferenca = (b.atributos[ordem] ?? -1) - (a.atributos[ordem] ?? -1);
			if (diferenca !== 0) return diferenca;
		}
		return a.nome.localeCompare(b.nome, 'pt-BR');
	});
}

// --- Draft salvo -------------------------------------------------------------------------------

/**
 * Os times de um Draft salvo, com as notas de hoje: ele guarda só quem ficou onde. Quem já saiu da
 * equipe continua na lista, com o nome da época e sem nota.
 */
export function timesDaSessao(
	times: Array<{ nome: string; membros: Array<{ personId: string; nome: string }> }>,
	perfis: Map<string, Pick<PerfilDoElenco, 'nome' | 'atributos'>>
): TimeDraftCalculado[] {
	return times.map((time) => {
		const membros = time.membros.map((m): Membro => {
			const perfil = perfis.get(m.personId);
			const notas: NotasAtributos = {
				fisico: perfil?.atributos.fisico ?? null,
				biblico: perfil?.atributos.biblico ?? null,
				mental: perfil?.atributos.mental ?? null,
				coordenacaoMotora: perfil?.atributos.coordenacaoMotora ?? null
			};
			return {
				personId: m.personId,
				nome: perfil?.nome ?? m.nome,
				...notas,
				media: mediaAtributos(notas),
				alturaCm: perfil?.atributos.alturaCm ?? null,
				pontosFortes: perfil?.atributos.pontosFortes ?? null,
				semAvaliacao: !atributosCompletos(notas)
			};
		});
		return comMembros(
			{ nome: time.nome, membros, totalMembros: 0, medias: calcularMediasTime([]) },
			membros
		);
	});
}
