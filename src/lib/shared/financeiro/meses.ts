import type { Mes } from './tipos';

/**
 * Meses no fuso de Brasília. Sem horário de verão desde 2019: -03:00 fixo, como em
 * `src/lib/server/eventos/recorrencia.ts`. Um pagamento às 22h de 31 de janeiro conta
 * em janeiro, não em fevereiro.
 */
const FUSO_MS = -3 * 60 * 60_000;

const NOMES = [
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
const CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function ehMes(v: unknown): v is Mes {
	return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

function partes(mes: Mes): [ano: number, mes: number] {
	return [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))];
}

function montar(ano: number, mes: number): Mes {
	return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}`;
}

/** O mês de um instante, no relógio de Brasília. */
export function mesDe(instante: Date): Mes {
	const local = new Date(instante.getTime() + FUSO_MS);
	return montar(local.getUTCFullYear(), local.getUTCMonth() + 1);
}

/** O dia (`AAAA-MM-DD`) de um instante, no relógio de Brasília. */
export function diaDe(instante: Date): string {
	return new Date(instante.getTime() + FUSO_MS).toISOString().slice(0, 10);
}

export function somarMeses(mes: Mes, n: number): Mes {
	const [ano, m] = partes(mes);
	const total = ano * 12 + (m - 1) + n;
	return montar(Math.floor(total / 12), (((total % 12) + 12) % 12) + 1);
}

/** Os meses de `inicio` a `fim`, inclusive; vazio se `fim` vier antes. */
export function mesesEntre(inicio: Mes, fim: Mes): Mes[] {
	const lista: Mes[] = [];
	for (let m = inicio; m <= fim; m = somarMeses(m, 1)) lista.push(m);
	return lista;
}

export function mesesDoAno(ano: number): Mes[] {
	return Array.from({ length: 12 }, (_, i) => montar(ano, i + 1));
}

/** `dezembro/2026` */
export function rotuloMes(mes: Mes): string {
	const [ano, m] = partes(mes);
	return `${NOMES[m - 1]}/${ano}`;
}

/** `dez/26` */
export function rotuloMesCurto(mes: Mes): string {
	const [ano, m] = partes(mes);
	return `${CURTOS[m - 1]}/${String(ano % 100).padStart(2, '0')}`;
}

/** O intervalo `[inicio, fim)` do mês, de meia-noite a meia-noite em Brasília. */
export function limitesDoMes(mes: Mes): { inicio: Date; fim: Date } {
	const [ano, m] = partes(mes);
	return {
		inicio: new Date(Date.UTC(ano, m - 1, 1) - FUSO_MS),
		fim: new Date(Date.UTC(ano, m, 1) - FUSO_MS)
	};
}
