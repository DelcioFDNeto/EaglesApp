/** O formulário do retrato: o que a pessoa digita e o que a API recebe. */
import type { LiderEntrada } from '$shared/hall/esquemas';
import { problemaDoPeriodo, type PeriodoLider, type Quando } from '$shared/hall/lideres';
import type { LiderApi } from '$shared/hall/tipos';

/** Um período como está nos campos. O mês vazio é "só sei o ano". */
export type LinhaDePeriodo = {
	id: number;
	inicioMes: string;
	inicioAno: string;
	fimMes: string;
	fimAno: string;
};

let ultimo = 0;
export const linhaVazia = (): LinhaDePeriodo => ({
	id: ++ultimo,
	inicioMes: '',
	inicioAno: '',
	fimMes: '',
	fimAno: ''
});

export const paraLinhas = (periodos: readonly PeriodoLider[]): LinhaDePeriodo[] =>
	periodos.map(({ inicio, fim }) => ({
		...linhaVazia(),
		inicioMes: `${inicio.mes ?? ''}`,
		inicioAno: `${inicio.ano}`,
		fimMes: `${fim?.mes ?? ''}`,
		fimAno: `${fim?.ano ?? ''}`
	}));

type Lidos =
	| { ok: true; periodos: { inicio: Quando; fim: Quando }[] }
	| { ok: false; linha: number; erro: string };

/** Lê as linhas preenchidas, ou diz o que falta e em qual delas (a partir do zero). */
export function lerPeriodos(linhas: readonly LinhaDePeriodo[], agora: Date = new Date()): Lidos {
	const periodos: { inicio: Quando; fim: Quando }[] = [];
	for (const [linha, l] of linhas.entries()) {
		const [inicioAno, fimAno] = [l.inicioAno.trim(), l.fimAno.trim()];
		if (!inicioAno && !fimAno && !l.inicioMes && !l.fimMes) continue;
		if (!inicioAno) return { ok: false, linha, erro: 'Falta o ano em que começou.' };
		if (!fimAno) return { ok: false, linha, erro: 'Falta o ano em que terminou.' };
		const periodo = {
			inicio: { ano: Number(inicioAno), mes: l.inicioMes ? Number(l.inicioMes) : null },
			fim: { ano: Number(fimAno), mes: l.fimMes ? Number(l.fimMes) : null }
		};
		const erro = problemaDoPeriodo(periodo, agora);
		if (erro) return { ok: false, linha, erro };
		periodos.push(periodo);
	}
	return { ok: true, periodos };
}

/** O retrato como está, para mudar uma coisa só (`mudanca`). Só com o que a edição traz. */
export function entradaDe(lider: LiderApi, mudanca: Partial<LiderEntrada> = {}): LiderEntrada {
	const { pessoaId, fotoId, periodos } = lider.edicao!;
	return {
		pessoaId,
		nome: pessoaId ? null : lider.nome,
		fotoId,
		frase: lider.frase,
		legado: lider.legado,
		oculto: false,
		periodos: periodos.map(({ inicio, fim }) => ({ inicio, fim: fim! })),
		...mudanca
	};
}
