import {
	ATRIBUTOS,
	atributosCompletos,
	calcularEquilibrioTimes,
	calcularMediasTime,
	mediaAtributos,
	type ChaveAtributo,
	type EquilibrioDraft,
	type FocoDraft,
	type NotasAtributos,
	type TimeDraftCalculado
} from '$shared/atributos';
import { embaralhar } from '$shared/draft';

/**
 * Motor determinístico de balanceamento de Draft (sugerir → revisar → ajustar).
 *
 * Estratégia em duas fases:
 *   1. Snake draft ordenado pela nota ponderada segundo o foco escolhido
 *      (garante distribuição justa de tamanhos ±1 e boa solução inicial).
 *   2. Busca local determinística (2-opt swaps entre times) minimizando a
 *      variância entre times na média geral e em cada um dos 4 atributos
 *      individualmente, com altura média como desempate leve.
 *
 * Pessoas ainda sem nota em algum eixo entram no cálculo com peso neutro
 * (média da turma naquele eixo ou 5,0), sem gravar nota falsa no perfil.
 *
 * "Outra combinação" repete a fase 2 a partir de turmas embaralhadas, sempre com as mesmas
 * sementes: a lista de combinações é a mesma para a mesma turma.
 */

export type ParticipanteDraft = NotasAtributos & {
	personId: string;
	nome: string;
	alturaCm: number | null;
	pontosFortes: string | null;
};

export type EntradaBalanceamento = {
	participantes: ParticipanteDraft[];
	quantidadeTimes: number;
	nomesTimes?: string[];
	foco?: FocoDraft;
	/** Qual das combinações: 0 é a primeira. Depois da última, volta à primeira. */
	variacao?: number;
};

export type ResultadoBalanceamento = {
	foco: FocoDraft;
	times: TimeDraftCalculado[];
	equilibrio: EquilibrioDraft;
	/** Quantas combinações diferentes há, contando a primeira. Só vem quando se pede `variacao`. */
	combinacoes?: number;
};

const PESOS_FOCO: Record<FocoDraft, Record<ChaveAtributo, number>> = {
	equilibrado: { fisico: 1, biblico: 1, mental: 1, coordenacaoMotora: 1 },
	fisico: { fisico: 2.2, biblico: 1, mental: 1, coordenacaoMotora: 1.2 },
	biblico: { fisico: 1, biblico: 2.2, mental: 1.2, coordenacaoMotora: 1 },
	mental: { fisico: 1, biblico: 1.2, mental: 2.2, coordenacaoMotora: 1 },
	coordenacao: { fisico: 1.2, biblico: 1, mental: 1, coordenacaoMotora: 2.2 }
};

type ParticipanteInterno = ParticipanteDraft & {
	scorePonderado: number;
	alturaEfetiva: number;
	semAvaliacao: boolean;
	/** O que os times precisam ter parecido: nota ponderada, os 4 eixos e a altura em metros. */
	medidas: number[];
};

const PESO_GERAL = 3;
/** Desempate suave, para um time inteiro não ficar muito mais alto. */
const PESO_ALTURA = 0.25;

/** Trocas no máximo por busca, e quantas turmas embaralhadas dão "Outra combinação". */
const MAX_TROCAS = 150;
const EMBARALHADAS = 12;

/**
 * Busca local 2-opt: faz a melhor troca de duas pessoas até nenhuma aproximar mais os times.
 *
 * O custo é a soma das variâncias entre os times, uma por medida. Uma troca só mexe na média de
 * dois deles, então o custo novo sai da soma e da soma dos quadrados das médias, sem refazer a
 * conta da turma inteira (com 80 pessoas são mais de 2 mil trocas a olhar por passo).
 */
function aproximar(grupos: ParticipanteInterno[][], pesos: number[]): number {
	const k = grupos.length;
	let melhorCusto = Infinity;

	for (let passo = 0; ; passo++) {
		const medias = grupos.map((g) =>
			pesos.map((_, j) => g.reduce((soma, p) => soma + p.medidas[j]!, 0) / Math.max(g.length, 1))
		);
		const somas = pesos.map((_, j) => medias.reduce((s, m) => s + m[j]!, 0));
		const quadrados = pesos.map((_, j) => medias.reduce((s, m) => s + m[j]! ** 2, 0));
		melhorCusto = pesos.reduce(
			(custo, peso, j) => custo + peso * (quadrados[j]! / k - (somas[j]! / k) ** 2),
			0
		);
		if (passo === MAX_TROCAS) return melhorCusto;

		let troca: { t1: number; i1: number; t2: number; i2: number } | null = null;
		let menor = melhorCusto;
		for (let t1 = 0; t1 < k; t1++) {
			for (let t2 = t1 + 1; t2 < k; t2++) {
				const g1 = grupos[t1]!;
				const g2 = grupos[t2]!;
				const m1 = medias[t1]!;
				const m2 = medias[t2]!;
				for (let i1 = 0; i1 < g1.length; i1++) {
					const a = g1[i1]!.medidas;
					for (let i2 = 0; i2 < g2.length; i2++) {
						const b = g2[i2]!.medidas;
						let custo = 0;
						for (let j = 0; j < pesos.length; j++) {
							const dif = b[j]! - a[j]!;
							const n1 = m1[j]! + dif / g1.length;
							const n2 = m2[j]! - dif / g2.length;
							const soma = somas[j]! - m1[j]! - m2[j]! + n1 + n2;
							const quadrado =
								quadrados[j]! - m1[j]! * m1[j]! - m2[j]! * m2[j]! + n1 * n1 + n2 * n2;
							custo += pesos[j]! * (quadrado / k - (soma / k) * (soma / k));
						}
						if (custo + 1e-9 < menor) {
							menor = custo;
							troca = { t1, i1, t2, i2 };
						}
					}
				}
			}
		}
		if (!troca) return melhorCusto;
		const { t1, i1, t2, i2 } = troca;
		const pessoa = grupos[t1]![i1]!;
		grupos[t1]![i1] = grupos[t2]![i2]!;
		grupos[t2]![i2] = pessoa;
	}
}

/** Distribui em zigue-zague (1, 2, 3, 3, 2, 1…): os tamanhos diferem em no máximo uma pessoa. */
function emZigueZague(pessoas: ParticipanteInterno[], k: number): ParticipanteInterno[][] {
	const grupos: ParticipanteInterno[][] = Array.from({ length: k }, () => []);
	pessoas.forEach((pessoa, i) => {
		const pos = i % k;
		grupos[Math.floor(i / k) % 2 === 0 ? pos : k - 1 - pos]!.push(pessoa);
	});
	return grupos;
}

/** Quem ficou com quem, sem ligar para o número do time. */
function chaveDaDivisao(grupos: ParticipanteInterno[][]): string {
	return grupos
		.map((g) =>
			g
				.map((p) => p.personId)
				.sort()
				.join()
		)
		.sort()
		.join('|');
}

function montarTimes(grupos: ParticipanteInterno[][], nomes?: string[]) {
	const times: TimeDraftCalculado[] = grupos.map((membros, idx) => {
		const ordenados = [...membros].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
		return {
			nome: nomes?.[idx]?.trim() || `Time ${idx + 1}`,
			membros: ordenados.map((m) => ({
				personId: m.personId,
				nome: m.nome,
				fisico: m.fisico,
				biblico: m.biblico,
				mental: m.mental,
				coordenacaoMotora: m.coordenacaoMotora,
				media: mediaAtributos(m),
				alturaCm: m.alturaCm,
				pontosFortes: m.pontosFortes,
				semAvaliacao: m.semAvaliacao
			})),
			totalMembros: ordenados.length,
			medias: calcularMediasTime(ordenados)
		};
	});
	return { times, equilibrio: calcularEquilibrioTimes(times) };
}

const NIVEIS: EquilibrioDraft['nivel'][] = ['excelente', 'bom', 'atencao'];

export function balancearDraft(entrada: EntradaBalanceamento): ResultadoBalanceamento {
	const foco: FocoDraft = entrada.foco ?? 'equilibrado';
	const pesos = PESOS_FOCO[foco];
	const k = Math.max(2, Math.min(8, Math.floor(entrada.quantidadeTimes)));

	if (entrada.participantes.length < k) {
		throw new Error(`Selecione pelo menos ${k} participantes para montar ${k} times.`);
	}

	// Calcula médias neutras da turma por eixo (fallback 5,0 se ninguém avaliado).
	const mediaTurma = (chave: ChaveAtributo) => {
		const vals = entrada.participantes
			.map((p) => p[chave])
			.filter((v): v is number => v !== null && Number.isFinite(v));
		if (vals.length === 0) return 5;
		return vals.reduce((a, b) => a + b, 0) / vals.length;
	};
	const neutro: Record<ChaveAtributo, number> = {
		fisico: mediaTurma('fisico'),
		biblico: mediaTurma('biblico'),
		mental: mediaTurma('mental'),
		coordenacaoMotora: mediaTurma('coordenacaoMotora')
	};
	const alturasValidas = entrada.participantes
		.map((p) => p.alturaCm)
		.filter((v): v is number => v !== null && Number.isFinite(v));
	const alturaNeutra =
		alturasValidas.length > 0
			? alturasValidas.reduce((a, b) => a + b, 0) / alturasValidas.length
			: 170;

	const somaPesos = pesos.fisico + pesos.biblico + pesos.mental + pesos.coordenacaoMotora;

	const internos: ParticipanteInterno[] = entrada.participantes.map((p) => {
		const efetivo: Record<ChaveAtributo, number> = {
			fisico: p.fisico ?? neutro.fisico,
			biblico: p.biblico ?? neutro.biblico,
			mental: p.mental ?? neutro.mental,
			coordenacaoMotora: p.coordenacaoMotora ?? neutro.coordenacaoMotora
		};
		const scorePonderado =
			(efetivo.fisico * pesos.fisico +
				efetivo.biblico * pesos.biblico +
				efetivo.mental * pesos.mental +
				efetivo.coordenacaoMotora * pesos.coordenacaoMotora) /
			somaPesos;
		const alturaEfetiva = p.alturaCm ?? alturaNeutra;
		return {
			...p,
			scorePonderado,
			alturaEfetiva,
			semAvaliacao: !atributosCompletos(p),
			medidas: [scorePonderado, ...ATRIBUTOS.map((a) => efetivo[a.chave]), alturaEfetiva / 100]
		};
	});

	// Ordenação determinística: maior score ponderado, depois altura, depois nome.
	internos.sort((a, b) => {
		if (Math.abs(b.scorePonderado - a.scorePonderado) > 1e-9) {
			return b.scorePonderado - a.scorePonderado;
		}
		if (b.alturaEfetiva !== a.alturaEfetiva) return b.alturaEfetiva - a.alturaEfetiva;
		return a.nome.localeCompare(b.nome, 'pt-BR');
	});

	const pesosDasMedidas = [PESO_GERAL, ...ATRIBUTOS.map((a) => pesos[a.chave]), PESO_ALTURA];

	const grupos = emZigueZague(internos, k);
	aproximar(grupos, pesosDasMedidas);
	const primeira = montarTimes(grupos, entrada.nomesTimes);
	if (entrada.variacao === undefined) return { foco, ...primeira };

	// As outras: da mais equilibrada para a menos, sem repetir e sem piorar o nível da primeira.
	const vistas = new Set([chaveDaDivisao(grupos)]);
	const outras: Array<ReturnType<typeof montarTimes> & { custo: number }> = [];
	for (let i = 0; i < EMBARALHADAS; i++) {
		const candidata = emZigueZague(embaralhar(internos, `combinacao-${i}`), k);
		const custo = aproximar(candidata, pesosDasMedidas);
		const chave = chaveDaDivisao(candidata);
		if (vistas.has(chave)) continue;
		vistas.add(chave);
		const montada = montarTimes(candidata, entrada.nomesTimes);
		if (NIVEIS.indexOf(montada.equilibrio.nivel) > NIVEIS.indexOf(primeira.equilibrio.nivel)) {
			continue;
		}
		outras.push({ ...montada, custo });
	}
	outras.sort((a, b) => a.custo - b.custo);

	const combinacoes = [primeira, ...outras];
	const { times, equilibrio } = combinacoes[entrada.variacao % combinacoes.length]!;
	return { foco, times, equilibrio, combinacoes: combinacoes.length };
}
