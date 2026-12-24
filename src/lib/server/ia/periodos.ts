/**
 * Os dias e períodos que uma frase cita: "amanhã", "no sábado", "em janeiro", "dia 26/12". Datas no
 * relógio de Brasília (-03:00 fixo, sem horário de verão).
 */
import { limitesDoMes, mesDe, somarMeses } from '$shared/financeiro/meses';
import { NOME_DE_FERIADO, feriadoMaisPerto, vezDoNome } from './feriados-citados';
import { re, type Frase } from './frase';

/** `de` entra e `ate` não. O `rotulo` completa a frase: "na semana que vem", "no sábado, 26/12". */
export type Periodo = { de: Date; ate: Date; rotulo: string };

const DIA_MS = 86_400_000;
const FUSO_MS = 3 * 3_600_000;

/** O dia de um instante em Brasília, contado desde 1970; e a meia-noite em que ele começa. */
export const numeroDoDia = (instante: Date) => Math.floor((instante.getTime() - FUSO_MS) / DIA_MS);
export const inicioDoDia = (dia: number) => new Date(dia * DIA_MS + FUSO_MS);
/** "segunda-feira, 07 de dezembro de 2026". */
export const hojeEmBrasilia = (agora: Date): string =>
	agora.toLocaleDateString('pt-BR', {
		timeZone: 'America/Sao_Paulo',
		weekday: 'long',
		day: '2-digit',
		month: 'long',
		year: 'numeric'
	});
/** 0 é domingo (01/01/1970 foi uma quinta). */
export const diaDaSemana = (dia: number) => (((dia + 4) % 7) + 7) % 7;
const diaDe = (ano: number, mes: number, dia: number) => Date.UTC(ano, mes - 1, dia) / DIA_MS;
const partesDo = (dia: number) => {
	const d = new Date(dia * DIA_MS);
	return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
};
/** O dia em AAAA-MM-DD, e de volta. */
export const diaEmTexto = (dia: number) => new Date(dia * DIA_MS).toISOString().slice(0, 10);
export const diaDoTexto = (texto: string) => Date.parse(texto) / DIA_MS;

/** Como aparecem na frase normalizada. */
export const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
export const NOMES_DOS_DIAS = [
	'domingo',
	'segunda',
	'terça',
	'quarta',
	'quinta',
	'sexta',
	'sábado'
] as const;
const MESES =
	'janeiro fevereiro mesdemarco abril maio junho julho agosto setembro outubro novembro dezembro'.split(
		' '
	);
const NOMES_DOS_MESES =
	'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(
		' '
	);
export const NUMEROS: Readonly<Record<string, number>> = {
	um: 1,
	uma: 1,
	dois: 2,
	duas: 2,
	tres: 3,
	quatro: 4,
	cinco: 5,
	seis: 6,
	sete: 7,
	oito: 8,
	nove: 9,
	dez: 10,
	onze: 11,
	doze: 12,
	quinze: 15,
	vinte: 20,
	trinta: 30
};
const NUMERO = `\\d{1,3}|${Object.keys(NUMEROS).join('|')}`;
const lerNumero = (t: string | undefined) => (t ? (NUMEROS[t] ?? Number(t)) : null);

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const diaEMes = (dia: number) => {
	const { mes, dia: d } = partesDo(dia);
	return `${doisDigitos(d)}/${doisDigitos(mes)}`;
};

/** "na sexta, 25/12". */
function rotuloDoDia(dia: number): string {
	const semana = diaDaSemana(dia);
	const prep = semana === 0 || semana === 6 ? 'no' : 'na';
	return `${prep} ${NOMES_DOS_DIAS[semana]}, ${diaEMes(dia)}`;
}

const intervalo = (de: number, ate: number, rotulo: string): Periodo => ({
	de: inicioDoDia(de),
	ate: inicioDoDia(ate),
	rotulo
});
const umDia = (dia: number, rotulo = rotuloDoDia(dia)) => intervalo(dia, dia + 1, rotulo);
function umMes(mes: string, rotulo: string): Periodo {
	const { inicio, fim } = limitesDoMes(mes);
	return { de: inicio, ate: fim, rotulo };
}

export type Quando = { hoje: number; agora: Date; passado: boolean };
type RegraDePeriodo = {
	expressao: RegExp;
	ler: (m: RegExpMatchArray, q: Quando) => Periodo | null;
};

const segundaDaSemana = (hoje: number) => hoje - ((diaDaSemana(hoje) + 6) % 7);

function umAno(ano: number, rotulo: string): Periodo {
	return intervalo(diaDe(ano, 1, 1), diaDe(ano + 1, 1, 1), rotulo);
}

/** Dia e mês sem ano: o próximo que vem, ou o último que passou. */
function dataSemAno(dia: number, mes: number, ano: number | null, q: Quando): Periodo | null {
	const valida = (a: number) => {
		const n = diaDe(a, mes, dia);
		const p = partesDo(n);
		return p.mes === mes && p.dia === dia ? n : null;
	};
	if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
	const esteAno = partesDo(q.hoje).ano;
	const candidatos =
		ano !== null ? [ano] : q.passado ? [esteAno, esteAno - 1] : [esteAno, esteAno + 1];
	for (const a of candidatos) {
		const n = valida(a);
		if (n !== null && (ano !== null || (q.passado ? n <= q.hoje : n >= q.hoje))) return umDia(n);
	}
	return null;
}

/** "dia 5": neste mês ou no mais perto que tem esse dia, no sentido da pergunta. */
function diaDoMes(dia: number, q: Quando): Periodo | null {
	if (dia < 1 || dia > 31) return null;
	const passo = q.passado ? -1 : 1;
	let mes = mesDe(q.agora);
	for (let i = 0; i < 4; i++, mes = somarMeses(mes, passo)) {
		const [ano, m] = [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))];
		const n = diaDe(ano, m, dia);
		if (partesDo(n).mes === m && (q.passado ? n <= q.hoje : n >= q.hoje)) return umDia(n);
	}
	return null;
}

function mesPeloNome(nome: string, ano: number | null, q: Quando): Periodo {
	const i = MESES.indexOf(nome);
	const atual = mesDe(q.agora);
	const anoAtual = Number(atual.slice(0, 4));
	const deste = `${anoAtual}-${doisDigitos(i + 1)}`;
	const a =
		ano ??
		(q.passado
			? deste > atual
				? anoAtual - 1
				: anoAtual
			: deste < atual
				? anoAtual + 1
				: anoAtual);
	const rotulo = `em ${NOMES_DOS_MESES[i]}${ano !== null ? ` de ${ano}` : ''}`;
	return umMes(`${a}-${doisDigitos(i + 1)}`, rotulo);
}

function somarMesesAoDia(dia: number, n: number): number {
	const p = partesDo(dia);
	return diaDe(p.ano, p.mes + n, p.dia);
}

const NOME_DE_MES = MESES.join('|');
/** "Este", "nesse", "desta". */
export const ESTE = '(?:n?est[ea]|n?ess[ea]|dest[ea]|dess[ea])';
const ESTE_DIA = `(?:${ESTE} )?dia`;
/** "No feriado", "neste Carnaval": dizem quando. "O feriado" e "PG do feriado", não. */
const diz = (oQue: string) =>
	re(`(?:(?<= (?:n[oa]|pr[oa]|(?:para|pra|ate) [oa]) )|${ESTE} )(?:${oQue})`);

const NO_FERIADO = diz('(?:proximo |ultimo )?feriad(?:o|ao)');
export const NO_FERIADO_CITADO = diz(NOME_DE_FERIADO);
const vezCitada = (citado: string, q: Quando) =>
	vezDoNome(citado.replace(new RegExp(`^${ESTE} `), ''), diaEmTexto(q.hoje), q.passado);

/** "No Natal", para marcar nele. O Carnaval são vários dias, e não diz qual. */
export function lerNoFeriado(frase: Frase, q: Quando): Periodo | null {
	const [citado] = frase.tirar(NO_FERIADO_CITADO) ?? [];
	const [primeiro, ...outros] = citado ? vezCitada(citado, q) : [];
	if (!primeiro || outros.some((d) => d.nome === primeiro.nome)) return null;
	const dia = diaDoTexto(primeiro.dia);
	return umDia(dia, `${rotuloDoDia(dia)} (${primeiro.nome})`);
}

/** O período de um feriado citado; `null` quando o app não tem a data dele. */
export function periodoDoFeriado(citado: string, q: Quando): Periodo | null {
	const vez = vezCitada(citado, q);
	if (vez.length === 0) return null;
	const dias = vez.map((d) => diaDoTexto(d.dia));
	// O Carnaval começa no sábado, antes dos dois dias da portaria.
	const de = Math.min(...dias) - (vez[0]!.nome === 'Carnaval' ? 2 : 0);
	const ate = Math.max(...dias) + 1;
	const quando = ate - de === 1 ? rotuloDoDia(de) : `de ${diaEMes(de)} a ${diaEMes(ate - 1)}`;
	return intervalo(de, ate, `${quando} (${vez[0]!.nome})`);
}

/** Da expressão mais longa para a mais curta: "depois de amanhã" antes de "amanhã". */
const REGRAS_DE_PERIODO: RegraDePeriodo[] = [
	{
		expressao: NO_FERIADO,
		ler: (m, q) => {
			const f = feriadoMaisPerto(diaEmTexto(q.hoje), q.passado || m[0].includes('ultimo'));
			const dia = diaDoTexto(f.dia);
			return umDia(dia, `${rotuloDoDia(dia)} (${f.nome})`);
		}
	},
	{
		expressao: re('depois de amanha'),
		ler: (_, q) => umDia(q.hoje + 2, 'depois de amanhã')
	},
	{ expressao: re('amanha'), ler: (_, q) => umDia(q.hoje + 1, 'amanhã') },
	{ expressao: re('hoje|hj'), ler: (_, q) => umDia(q.hoje, 'hoje') },
	{ expressao: re('anteontem'), ler: (_, q) => umDia(q.hoje - 2, 'anteontem') },
	{ expressao: re('ontem'), ler: (_, q) => umDia(q.hoje - 1, 'ontem') },
	{
		expressao: re(
			`(?:proximo |ultimo |${ESTE} )?(?:(?:fim|final) de semana|fds)(?: que vem| passado)?`
		),
		ler: (m, q) => {
			const semana = diaDaSemana(q.hoje);
			const comecou = semana === 0 || semana === 6;
			const sabado = q.hoje + (semana === 0 ? -1 : 6 - semana);
			const adiante = /proximo|que vem/.test(m[0]);
			if (/ultimo|passado/.test(m[0]) || (q.passado && !adiante && !comecou)) {
				return intervalo(sabado - 7, sabado - 5, 'no fim de semana passado');
			}
			// No sábado e no domingo, o "próximo" é o outro.
			return adiante && comecou
				? intervalo(sabado + 7, sabado + 9, 'no fim de semana que vem')
				: intervalo(sabado, sabado + 2, 'no fim de semana');
		}
	},
	{
		expressao: re('(?:proxima|outra) semana|semana (?:que vem|seguinte)'),
		ler: (_, q) => {
			const s = segundaDaSemana(q.hoje);
			return intervalo(s + 7, s + 14, 'na semana que vem');
		}
	},
	{
		expressao: re('ultima semana|semana passada'),
		ler: (_, q) => {
			const s = segundaDaSemana(q.hoje);
			return intervalo(s - 7, s, 'na semana passada');
		}
	},
	{
		expressao: re(`(?:${ESTE}|da|na) semana`),
		ler: (_, q) => {
			const s = segundaDaSemana(q.hoje);
			// No domingo, quem pergunta por "esta semana" quer saber dos próximos dias.
			const ate = diaDaSemana(q.hoje) === 0 ? q.hoje + 7 : s + 7;
			return intervalo(s, ate, 'esta semana');
		}
	},
	{
		expressao: re('(?:proximo|outro) mes|mes (?:que vem|seguinte)'),
		ler: (_, q) => umMes(somarMeses(mesDe(q.agora), 1), 'no mês que vem')
	},
	{
		expressao: re('ultimo mes|mes passado'),
		ler: (_, q) => umMes(somarMeses(mesDe(q.agora), -1), 'no mês passado')
	},
	{
		expressao: re('ano passado|ultimo ano'),
		ler: (_, q) => umAno(partesDo(q.hoje).ano - 1, 'no ano passado')
	},
	{
		expressao: re('ano que vem|proximo ano'),
		ler: (_, q) => umAno(partesDo(q.hoje).ano + 1, 'no ano que vem')
	},
	{
		expressao: re(`(?:${ESTE}|do|no) ano(?! novo)`),
		ler: (_, q) => umAno(partesDo(q.hoje).ano, 'neste ano')
	},
	{
		expressao: re(`(proxim|ultim)[oa]s(?: (${NUMERO}))? (dias|semanas|meses)`),
		ler: (m, q) => {
			const n = lerNumero(m[2]) ?? (m[3] === 'dias' ? 7 : 2);
			if (n < 1 || n > 366) return null;
			const frente = m[1] === 'proxim';
			const genero = m[3] === 'semanas' ? 'as' : 'os';
			const quantos = m[2] ? ` ${n}` : '';
			const unidade = m[3] === 'meses' ? 'meses' : m[3]!;
			const rotulo = `n${genero} ${frente ? 'próxim' : 'últim'}${genero}${quantos} ${unidade}`;
			const passo = (sinal: 1 | -1) =>
				m[3] === 'meses'
					? somarMesesAoDia(q.hoje, sinal * n)
					: q.hoje + sinal * n * (m[3] === 'semanas' ? 7 : 1);
			return frente
				? intervalo(q.hoje, passo(1), rotulo)
				: intervalo(passo(-1) + 1, q.hoje + 1, rotulo);
		}
	},
	{
		expressao: re(`(?:${ESTE_DIA} )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`),
		ler: (m, q) => {
			const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null;
			return dataSemAno(Number(m[1]), Number(m[2]), ano, q);
		}
	},
	{
		expressao: re(`(?:${ESTE_DIA} )?(\\d{1,2})(?: de)? (${NOME_DE_MES})(?: de (20\\d\\d))?`),
		ler: (m, q) => dataSemAno(Number(m[1]), MESES.indexOf(m[2]!) + 1, m[3] ? Number(m[3]) : null, q)
	},
	{ expressao: re(`${ESTE_DIA} (\\d{1,2})`), ler: (m, q) => diaDoMes(Number(m[1]), q) },
	{
		expressao: re(`(?:mes de )?(${NOME_DE_MES})(?: de (20\\d\\d))?`),
		ler: (m, q) => mesPeloNome(m[1]!, m[2] ? Number(m[2]) : null, q)
	},
	{
		// Sem o cedilha, só quando a frase deixa claro que é o mês.
		expressao: re('(?:em|mes de) (marco)(?: de (20\\d\\d))?'),
		ler: (m, q) => mesPeloNome('mesdemarco', m[2] ? Number(m[2]) : null, q)
	},
	{
		expressao: re(`(?:${ESTE}|do|no) mes`),
		ler: (_, q) => umMes(mesDe(q.agora), 'neste mês')
	},
	{
		expressao: re(
			// "Sexta-feira Santa" é um dia do ano, e não a próxima sexta.
			`(?:(proxim|ultim)[oa] |${ESTE} )?(${DIAS.join('|')})(?!(?: feira)? (?:santa|da paixao|de cinzas|de pascoa) )(?: feira)?(?: (que vem|passad[oa]))?`
		),
		ler: (m, q) => {
			const alvo = DIAS.indexOf(m[2]!);
			const atras = m[1] === 'ultim' || m[3]?.startsWith('passad');
			const adiante = m[1] === 'proxim' || m[3] === 'que vem';
			const depois = (((alvo - diaDaSemana(q.hoje)) % 7) + 7) % 7;
			const antes = (7 - depois) % 7;
			if (atras || (q.passado && !adiante)) return umDia(q.hoje - (atras && !antes ? 7 : antes));
			return umDia(q.hoje + (adiante && !depois ? 7 : depois));
		}
	}
];

/** "Feriados de 2027", "em 2027": o ano sozinho. O de "abril de 2027" é do mês. */
const ANO_SOZINHO = re(
	`(?<! (?:${NOME_DE_MES}|marco) (?:de )?)(?:(?:n|d)o ano (?:de )?|(?:em|de) )?(20\\d\\d)`
);
export function lerAno(frase: Frase): Periodo | null {
	const ano = Number(frase.tirar(ANO_SOZINHO)?.[1]);
	return ano ? umAno(ano, `em ${ano}`) : null;
}

const mesmoPeriodo = (a: Periodo, b: Periodo) => +a.de === +b.de && +a.ate === +b.ate;

/** `null`: sem período. `'conflito'`: dois períodos diferentes na mesma pergunta. */
export function lerPeriodo(frase: Frase, q: Quando): Periodo | null | 'conflito' {
	let achado: Periodo | null = null;
	for (const regra of REGRAS_DE_PERIODO) {
		for (;;) {
			const m = frase.tirar(regra.expressao);
			if (!m) break;
			const lido = regra.ler(m, q);
			if (!lido || (achado && !mesmoPeriodo(achado, lido))) return 'conflito';
			achado ??= lido;
		}
	}
	return achado;
}

/** "Até", "para o", "com prazo para": ligam o dia ao que se pede. */
const ANTES_DO_DIA =
	'(?:(?:com )?(?:prazo|vencimento|entrega) )?(?:(?:ate|para|pra|em|n[oa]|pr[oa]|d[eo](?= dia ))(?: [oa])? )?';
const NAS_PONTAS = REGRAS_DE_PERIODO.map(({ expressao, ler }) => ({
	comeco: new RegExp(`(?<=^ )${ANTES_DO_DIA}${expressao.source}`),
	fim: new RegExp(`(?<= )${ANTES_DO_DIA}${expressao.source}(?= $)`),
	ler
}));

/**
 * Tira o dia que a frase diz no começo ou no fim: "comprar pão até sexta". No meio, ou ligado a uma
 * palavra ("o café de domingo"), ele faz parte do que foi escrito e fica.
 */
export function lerDiaNaPonta(frase: Frase, q: Quando, ponta: 'comeco' | 'fim'): Periodo | null {
	for (const regra of NAS_PONTAS) {
		const lido = frase.tirarSe(regra[ponta], (m) => {
			if (/ d[eoa]s? $/.test(m.input!.slice(0, m.index))) return null;
			const p = regra.ler(m, q);
			return p && ehUmDia(p) ? p : null;
		});
		if (lido) return lido;
	}
	return null;
}

/** O que falta de um período que já começou: "quais ainda tem este ano?". */
export function deHojeEmDiante(p: Periodo, agora: Date): Periodo {
	const [hoje, fim] = [numeroDoDia(agora), numeroDoDia(p.ate)];
	const comecou = numeroDoDia(p.de) < hoje && hoje < fim;
	return comecou ? intervalo(hoje, fim, `de hoje até ${diaEMes(fim - 1)}`) : p;
}

export const ehUmDia = (p: Periodo) => +p.ate - +p.de === DIA_MS;
