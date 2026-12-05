import { somarMeses } from './meses';
import type { Mes, ResumoContribuinte } from './tipos';

export type RegraMinimo = {
	roleKey: string | null;
	minAmountCents: number;
	/** Primeiro mês em que vale; vazio nas regras de antes do histórico (valem sempre). */
	deMes?: Mes | null;
	/** Último mês em que vale; vazio enquanto não foi trocada. */
	ateMes?: Mes | null;
};

/**
 * As regras que valiam no mês: um mínimo novo vale do mês em que foi definido em diante,
 * e o de antes continua valendo nos meses dele (mudar o mínimo não reescreve o passado).
 */
export function regrasDoMes<R extends RegraMinimo>(regras: readonly R[], mes: Mes): R[] {
	return regras.filter((r) => (!r.deMes || r.deMes <= mes) && (!r.ateMes || mes <= r.ateMes));
}

/**
 * O mínimo mensal de uma pessoa: entre as regras dos papéis dela, vale a maior; sem
 * regra de papel, vale a regra "para todos"; sem nenhuma, não há mínimo (spec, seção 9).
 */
export function minimoDaPessoa(
	regras: readonly RegraMinimo[],
	papeis: readonly string[]
): number | null {
	const maior = (lista: readonly RegraMinimo[]) =>
		lista.length > 0 ? Math.max(...lista.map((r) => r.minAmountCents)) : null;
	return (
		maior(regras.filter((r) => r.roleKey !== null && papeis.includes(r.roleKey))) ??
		maior(regras.filter((r) => r.roleKey === null))
	);
}

/** Está em dia quem deu pelo menos o mínimo no mês; sem mínimo, qualquer valor paga. */
export function situacaoNoMes(
	pagoCents: number,
	minimoCents: number | null
): 'pago' | 'parcial' | 'falta' {
	if (pagoCents <= 0) return 'falta';
	if (minimoCents === null || pagoCents >= minimoCents) return 'pago';
	return 'parcial';
}

/**
 * A situação de quem contribui no mês pedido e quantos meses ficaram para trás.
 * Um mês só vira atraso quando acaba: o mês atual é "falta", nunca "atrasado".
 * Cada mês é medido pelo mínimo que valia nele.
 */
export function resumoContribuinte(a: {
	inicio: Mes;
	fim: Mes | null;
	minimoNoMes: (mes: Mes) => number | null;
	pagoPorMes: Readonly<Record<Mes, number>>;
	mes: Mes;
	mesAtual: Mes;
}): ResumoContribuinte {
	const pago = (m: Mes) => a.pagoPorMes[m] ?? 0;

	const ultimoAcabado = somarMeses(a.mesAtual, -1);
	const ateOnde = a.fim !== null && a.fim < ultimoAcabado ? a.fim : ultimoAcabado;
	let mesesAtrasados = 0;
	for (let m = a.inicio; m <= ateOnde; m = somarMeses(m, 1)) {
		if (situacaoNoMes(pago(m), a.minimoNoMes(m)) !== 'pago') mesesAtrasados++;
	}

	const pagoCents = pago(a.mes);
	if (a.mes < a.inicio || (a.fim !== null && a.mes > a.fim)) {
		return { situacao: 'fora', pagoCents, faltaCents: 0, mesesAtrasados };
	}
	const minimoCents = a.minimoNoMes(a.mes);
	const situacao = situacaoNoMes(pagoCents, minimoCents);
	const faltaCents =
		situacao === 'pago' || minimoCents === null ? 0 : Math.max(0, minimoCents - pagoCents);
	return { situacao, pagoCents, faltaCents, mesesAtrasados };
}
