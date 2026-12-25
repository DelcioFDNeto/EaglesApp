/**
 * Regras do Hall dos Líderes que valem igual no servidor e na tela: o período de liderança, o
 * texto dele, os que se encostam e a ordem do mural (HL-02 a HL-05 e HL-10).
 */

import { mesDe } from '../financeiro/meses';
import { ANO_MINIMO } from './regras';

export const LIMITE_PERIODOS = 6;
export const LIMITE_NOME_LIDER = 60;
export const LIMITE_FRASE = 160;
export const LIMITE_LEGADO = 800;

/** `mes` de 1 a 12; `null` quando só se sabe o ano. */
export type Quando = { ano: number; mes: number | null };
/** `fim` nulo: lidera hoje. */
export type PeriodoLider = { inicio: Quando; fim: Quando | null };

const MESES = [
	'janeiro',
	'fevereiro',
	'março',
	'abril',
	'maio',
	'junho',
	'julho',
	'agosto',
	'setembro',
	'outubro',
	'novembro',
	'dezembro'
];

/** Os meses para um campo de escolha: `[1, 'janeiro']`… */
export const OPCOES_DE_MES: readonly [mes: number, nome: string][] = MESES.map((nome, i) => [
	i + 1,
	nome
]);

/** O primeiro mês possível, contado desde o ano zero. Sem o mês, é janeiro. */
export const maisCedo = (q: Quando) => q.ano * 12 + (q.mes ?? 1);
/** O último mês possível. Sem o mês, é dezembro; quem lidera hoje ainda não tem fim. */
export const maisTarde = (q: Quando | null) => (q ? q.ano * 12 + (q.mes ?? 12) : Infinity);

export const mesDeAgora = (agora: Date) => {
	const [ano, mes] = mesDe(agora).split('-').map(Number) as [number, number];
	return { ano, mes };
};

// --- Texto -------------------------------------------------------------------

const nomeDoMes = (mes: number, extenso: boolean) => {
	const nome = MESES[mes - 1]!;
	// "maio" já é curto, e "mai." não diz mais.
	return extenso || nome.length <= 4 ? nome : `${nome.slice(0, 3)}.`;
};

/** "jan. de 2023 a hoje", "2019 a 2021", "mar. a dez. de 2021", "2019". */
export function textoDoPeriodo(
	{ inicio, fim }: PeriodoLider,
	{ agora = new Date(), extenso = false }: { agora?: Date; extenso?: boolean } = {}
): string {
	const escrever = (q: Quando) =>
		q.mes === null ? `${q.ano}` : `${nomeDoMes(q.mes, extenso)} de ${q.ano}`;

	if (!fim) {
		if (maisCedo(inicio) > maisCedo(mesDeAgora(agora))) return `a partir de ${escrever(inicio)}`;
		return `${escrever(inicio)} ${extenso ? 'até' : 'a'} hoje`;
	}
	if (inicio.ano === fim.ano) {
		if (inicio.mes === null || fim.mes === null) return `${inicio.ano}`;
		if (inicio.mes === fim.mes) return escrever(inicio);
		return `${nomeDoMes(inicio.mes, extenso)} a ${escrever(fim)}`;
	}
	return `${escrever(inicio)} a ${escrever(fim)}`;
}

// --- Juntar e ordenar --------------------------------------------------------

/** Junta os períodos que se encostam ou se cruzam. O mais recente vem primeiro. */
export function juntarPeriodos(periodos: readonly PeriodoLider[]): PeriodoLider[] {
	// No empate, o que tem o mês vem antes: ele diz mais.
	const emOrdem = [...periodos].sort(
		(a, b) =>
			maisCedo(a.inicio) - maisCedo(b.inicio) ||
			Number(a.inicio.mes === null) - Number(b.inicio.mes === null)
	);
	const juntos: PeriodoLider[] = [];
	for (const p of emOrdem) {
		const anterior = juntos.at(-1);
		if (!anterior || maisCedo(p.inicio) > maisTarde(anterior.fim) + 1) {
			juntos.push({ ...p });
			continue;
		}
		const [este, aquele] = [maisTarde(p.fim), maisTarde(anterior.fim)];
		if (este > aquele || (este === aquele && anterior.fim?.mes === null)) anterior.fim = p.fim;
	}
	return juntos.reverse();
}

export const lideraHoje = (periodos: readonly PeriodoLider[]) =>
	periodos.some((p) => p.fim === null);

/**
 * Quem lidera hoje primeiro, do mais antigo no cargo ao mais novo; depois, do mais recente ao
 * mais antigo. Espera os períodos já juntos.
 */
export function naOrdemDoMural<T extends { nome: string; periodos: readonly PeriodoLider[] }>(
	lideres: readonly T[]
): T[] {
	const [comecou, terminou] = [
		(l: T) => maisCedo(l.periodos[0]!.inicio),
		(l: T) => maisTarde(l.periodos[0]!.fim)
	];
	const porNome = (a: T, b: T) => a.nome.localeCompare(b.nome, 'pt-BR');
	return [
		...lideres
			.filter((l) => lideraHoje(l.periodos))
			.sort((a, b) => comecou(a) - comecou(b) || porNome(a, b)),
		...lideres
			.filter((l) => !lideraHoje(l.periodos))
			.sort((a, b) => terminou(b) - terminou(a) || comecou(b) - comecou(a) || porNome(a, b))
	];
}

// --- Mandatos do app ---------------------------------------------------------

/** Um mandato da tela Liderança. As datas são dias (`AAAA-MM-DD`). */
export type MandatoDoMural = { inicio: string; encerradoEm: string | null; renovado: boolean };

const doDia = (dia: string): Quando => ({
	ano: Number(dia.slice(0, 4)),
	mes: Number(dia.slice(5, 7))
});

/**
 * Os mandatos de uma pessoa como períodos. O aberto vai até hoje, mesmo vencido (quem está com o
 * mandato vencido continua líder). O renovado vai até o começo do seguinte, porque a renovação
 * pode ser feita meses antes do fim.
 */
export function periodosDosMandatos(mandatos: readonly MandatoDoMural[]): PeriodoLider[] {
	const emOrdem = [...mandatos].sort((a, b) => a.inicio.localeCompare(b.inicio));
	return emOrdem.map(({ inicio, encerradoEm, renovado }, i) => {
		if (encerradoEm === null) return { inicio: doDia(inicio), fim: null };
		const seguinte = emOrdem[i + 1]?.inicio;
		const fim = renovado && seguinte && seguinte > encerradoEm ? seguinte : encerradoEm;
		// Encerrado antes de o ciclo começar: vale o mês em que terminou.
		return { inicio: doDia(inicio < fim ? inicio : fim), fim: doDia(fim) };
	});
}

// --- Período lançado à mão ---------------------------------------------------

/** O que impede guardar o período, ou `null`. */
export function problemaDoPeriodo(
	{ inicio, fim }: { inicio: Quando; fim: Quando },
	agora: Date = new Date()
): string | null {
	const hoje = mesDeAgora(agora);
	for (const [nome, q] of [
		['começo', inicio],
		['fim', fim]
	] as const) {
		if (!Number.isInteger(q.ano) || q.ano < ANO_MINIMO) return `O ${nome} tem um ano inválido.`;
		if (q.mes !== null && !(Number.isInteger(q.mes) && q.mes >= 1 && q.mes <= 12)) {
			return `O ${nome} tem um mês inválido.`;
		}
		if (maisCedo(q) > maisCedo(hoje)) return `O ${nome} não pode ser no futuro.`;
	}
	if (maisCedo(inicio) > maisTarde(fim)) return 'O fim vem antes do começo.';
	return null;
}
