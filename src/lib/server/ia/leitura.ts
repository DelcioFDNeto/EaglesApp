/**
 * Entende a pergunta sem modelo de linguagem: o assunto, o período e os filtros.
 *
 * A regra é tirar da frase o que o app reconhece, expressão por expressão. Se não sobra nenhuma
 * palavra, a pergunta é de dados e o banco responde na hora, com o número exato. Se sobra
 * (`sobra`), o app não entendeu tudo: quem responde confere se a palavra é o título de um
 * encontro ou uma função, e o que ninguém reconhece fica para a pergunta aberta.
 *
 * Puro: sem banco e sem rede. Datas no relógio de Brasília (-03:00 fixo, sem horário de verão).
 */
import { limitesDoMes, mesDe, somarMeses } from '$shared/financeiro/meses';

export const ASSUNTOS = [
	'relogio',
	'telas',
	'semana',
	'agenda',
	'escalas',
	'confirmacoes',
	'tarefas',
	'frequencia',
	'atencao',
	'financeiro',
	'pessoas',
	'aniversarios'
] as const;
export type Assunto = (typeof ASSUNTOS)[number];

/** `de` entra e `ate` não. O `rotulo` completa a frase: "na semana que vem", "no sábado, 26/12". */
export type Periodo = { de: Date; ate: Date; rotulo: string };

export type Leitura = {
	assuntos: Assunto[];
	/** Palavras de encontro com nome próprio ("pg", "culto"): filtram pelo tipo ou pelo título. */
	tipos: string[];
	/** Estágios citados ("visitante", "membro"), quando a pergunta é sobre pessoas. */
	estagios: string[];
	/** Telas citadas em "como vejo…", "onde mudo…". */
	telas: string[];
	periodo: Periodo | null;
	/** A pergunta é sobre a própria pessoa ("minhas", "estou", "eu"). */
	minhas: boolean;
	quem: boolean;
	quantos: boolean;
	/** Um encontro só: "o próximo", "quando", "que horas", "onde". */
	um: boolean;
	/** "quando", "que horas", "onde": pergunta do encontro, não de quem vai. */
	quando: boolean;
	proximo: boolean;
	ultimo: boolean;
	/** O verbo olha para trás: "quando foi o retiro?". */
	passado: boolean;
	atrasadas: boolean;
	/** "quem não respondeu". */
	semResposta: boolean;
	/** "falta alguém na escala". */
	faltaGente: boolean;
	/** "quem não vai", "quem não pode". */
	naoVai: boolean;
	/** "quem faltou", "quantas faltas": o contrário de quem veio. */
	faltas: boolean;
	/** "quem é o responsável", "quem organiza". */
	responsavel: boolean;
	/** "despesa para aprovar". */
	aprovar: boolean;
	/** Dinheiro: "saldo", "caixa"; o que entrou ou o que saiu; a contribuição mensal. */
	saldo: boolean;
	movimento: 'entrou' | 'saiu' | null;
	contribuicao: boolean;
	/** "Meu saldo", "minha contribuição": o dinheiro da pessoa, não o da equipe. */
	meuDinheiro: boolean;
	/** Do encontro da página aberta, se ele tiver as palavras da pergunta. */
	daTela: boolean;
	/** "Neste encontro", "esse PG". */
	este: boolean;
	/** Palavras que o app não reconheceu, no singular e sem acento. */
	sobra: string[];
	/** Outra leitura possível, para quando esta não tiver resposta. */
	senao: Leitura | null;
	/** `senao` só vale se esta pergunta, a de antes, teve resposta. */
	seRespondida: Leitura | null;
};

// ---------------------------------------------------------------------------
// Palavras
// ---------------------------------------------------------------------------

/** Minúsculas, sem acento nem pontuação. "Março" vira `mesdemarco`: "Marco" é nome de gente. */
export function normalizar(texto: string): string {
	return texto
		.normalize('NFC')
		.replace(/março/gi, ' mesdemarco ')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9/]+/g, ' ')
		.replace(/(?<!\d)\/|\/(?!\d)/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Singular aproximado, igual dos dois lados da comparação ("comidas" e "comida"). */
export function raiz(palavra: string): string {
	if (palavra === 'pgs') return 'pg';
	if (palavra.length <= 3) return palavra;
	return palavra.replace(/oes$/, 'ao').replace(/(?<=[aeiou])s$/, '');
}

/** As palavras de um título ou nome, para comparar com o que sobrou da pergunta. */
export function palavrasDe(texto: string): string[] {
	return normalizar(texto).split(' ').filter(Boolean).map(raiz);
}

/** Palavras que só ligam a frase ou pedem a resposta: não mudam o que foi perguntado. */
const LIGACAO = new Set(
	(
		'a as o os um uma uns umas de da do das dos dai em na no nas nos num numa para pra pro pras pros ' +
		'por pelo pela pelos pelas com e ou que q qual quais se ate ao aos ' +
		'sao era ser sera serao esta estao estamos ta tao fica ficam ficou ' +
		'tem temos teve tivemos tera teremos ha havera haver houve ter vai vao vamos vou foi foram ' +
		'ja ainda agora ai la aqui so tambem mais mesmo entao pf pfv favor gentileza ' +
		'voce vc me nos gente nosso nossa nossos nossas ' +
		'pode poderia consegue saber ver mostrar mostra mostre dizer diz diga ' +
		'fala fale falar lista liste listar informar informa informe cade ' +
		'oi ola opa bom boa bem tudo dia dias manha tarde noite obrigado obrigada valeu ' +
		'algum alguma alguns algumas alguem ninguem nada algo coisa coisas todo toda todos todas cada ' +
		'marcado marcada marcados marcadas agendado agendada previsto prevista programado programada ' +
		'acontece acontecem acontecer acontecendo rola rolar rolando ' +
		'comeca comecar inicia termina terminar acaba acabar ' +
		'hora horas horario horarios data datas local lugar endereco ' +
		'equipe time eagles igreja aberto aberta abertos abertas atual atuais total totais numero quantidade valor ' +
		'vez vezes nome nomes'
	).split(' ')
);

const AGRADECE = /^(?:obrigad[oa]|brigad[oa]|obg|valeu|vlw)$/;
const CUMPRIMENTA = /^(?:oi+e*|ola|opa|ei|hey|alo|salve|fala|paz)$/;
const HORA_DE_CUMPRIMENTAR =
	/\bbom dia\b|\bboa (?:tarde|noite)\b|\be ai\b|^tudo (?:bem|bom|certo|joia)$/;
/** O que acompanha um cumprimento ou um agradecimento sem perguntar nada. */
const CORTESIA = new Set(
	(
		'bom boa dia tarde noite e ai a do senhor graca tudo bem certo joia beleza blz como vai voce vc ' +
		'esta ta com muito mesmo demais por pela pelo ajuda gente pessoal'
	).split(' ')
);

/** "Oi, tudo bem?" e "Muito obrigado pela ajuda!"; `null` se a mensagem diz mais alguma coisa. */
export function gentileza(texto: string): 'cumprimento' | 'agradecimento' | null {
	const t = normalizar(texto);
	const palavras = t.split(' ');
	const agradece = palavras.some((p) => AGRADECE.test(p));
	if (!agradece && !HORA_DE_CUMPRIMENTAR.test(t) && !palavras.some((p) => CUMPRIMENTA.test(p))) {
		return null;
	}
	const soIsso = palavras.every((p) => CORTESIA.has(p) || AGRADECE.test(p) || CUMPRIMENTA.test(p));
	return soIsso ? (agradece ? 'agradecimento' : 'cumprimento') : null;
}

/** Uma expressão de palavras inteiras, para tirar da frase. */
const re = (fonte: string) => new RegExp(`(?<= )(?:${fonte})(?= )`);

class Frase {
	private t: string;
	constructor(texto: string) {
		this.t = ` ${normalizar(texto)} `;
	}
	/** Tira a primeira ocorrência e devolve o que casou. */
	tirar(expressao: RegExp): RegExpMatchArray | null {
		const m = this.t.match(expressao);
		if (!m) return null;
		this.t = this.t.slice(0, m.index!) + this.t.slice(m.index! + m[0].length + 1);
		return m;
	}
	/** Tira todas as ocorrências; diz se havia alguma. */
	tirarTodas(expressao: RegExp): string[] {
		const achadas: string[] = [];
		for (let m = this.tirar(expressao); m; m = this.tirar(expressao)) achadas.push(m[0]);
		return achadas;
	}
	tem(expressao: RegExp): boolean {
		return expressao.test(this.t);
	}
	resto(): string[] {
		return this.t.split(' ').filter((p) => p && !LIGACAO.has(p));
	}
	/** Não sobrou nada, ou só a preposição: "no", "em". */
	acabou(): boolean {
		return /^ (?:(?:n[oa]s?|em|d[eoa]) )?$/.test(this.t);
	}
}

// ---------------------------------------------------------------------------
// Períodos
// ---------------------------------------------------------------------------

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

const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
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
const NUMEROS: Record<string, number> = {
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
	quinze: 15,
	vinte: 20,
	trinta: 30
};
const NUMERO = `\\d{1,3}|${Object.keys(NUMEROS).join('|')}`;
const lerNumero = (t: string | undefined) => (t ? (NUMEROS[t] ?? Number(t)) : null);

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** "na sexta, 25/12". */
function rotuloDoDia(dia: number): string {
	const semana = diaDaSemana(dia);
	const { mes, dia: d } = partesDo(dia);
	const prep = semana === 0 || semana === 6 ? 'no' : 'na';
	return `${prep} ${NOMES_DOS_DIAS[semana]}, ${doisDigitos(d)}/${doisDigitos(mes)}`;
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

type Quando = { hoje: number; agora: Date; passado: boolean };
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
const ESTE = '(?:n?est[ea]|n?ess[ea]|dest[ea]|dess[ea])';
const ESTE_DIA = `(?:${ESTE} )?dia`;

/** Da expressão mais longa para a mais curta: "depois de amanhã" antes de "amanhã". */
const REGRAS_DE_PERIODO: RegraDePeriodo[] = [
	{
		expressao: re('depois de amanha'),
		ler: (_, q) => umDia(q.hoje + 2, 'depois de amanhã')
	},
	{ expressao: re('amanha'), ler: (_, q) => umDia(q.hoje + 1, 'amanhã') },
	{ expressao: re('hoje'), ler: (_, q) => umDia(q.hoje, 'hoje') },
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
		expressao: re(`(?:${ESTE}|do|no) ano`),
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
			`(?:(proxim|ultim)[oa] |${ESTE} )?(${DIAS.join('|')})(?: feira)?(?: (que vem|passad[oa]))?`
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

const mesmoPeriodo = (a: Periodo, b: Periodo) => +a.de === +b.de && +a.ate === +b.ate;

/** `null`: sem período. `'conflito'`: dois períodos diferentes na mesma pergunta. */
function lerPeriodo(frase: Frase, q: Quando): Periodo | null | 'conflito' {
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

// ---------------------------------------------------------------------------
// Assuntos
// ---------------------------------------------------------------------------

const VERBO_DE_TELA =
	'vejo|encontro|acho|abro|acesso|consulto|confiro|mudo|troco|altero|edito|atualizo';
const INFINITIVO_DE_TELA =
	'ver|encontrar|achar|abrir|acessar|consultar|conferir|mudar|trocar|alterar|editar|atualizar';

const COMO_VEJO = re(
	`(?:onde|como)(?: e)?(?: que)?(?: eu| a gente)? (?:${VERBO_DE_TELA})|` +
		`(?:onde|como)(?: e que)?(?: eu| a gente)? (?:faco|faz|posso|consigo|da)(?: para| pra)?(?: eu)? (?:${INFINITIVO_DE_TELA})`
);
const ONDE_FICA = re('(?:em que |qual )(?:tela|lugar do app)(?: fica| ficam| vejo)?|onde ficam?');

/** Palavras que só valem quando a pergunta é "como vejo…", "onde mudo…". */
const TELAS: Array<[RegExp, string]> = [
	[re('senhas?'), '/conta/senha'],
	[re('aparelhos?|sessoes|dispositivos?'), '/conta/sessoes'],
	[
		re('fotos?(?: de perfil)?|perfil|telefone|celular|cadastro|(?:meus )?dados|email|e mail'),
		'/perfil'
	],
	[re('avisos?|comunicados?|mensagens'), '/comunicacao'],
	[re('subgrupos?|grupos?'), '/grupos'],
	[re('hall da fama|hall|trofeus?|premios?|premiacao|awards'), '/hall-da-fama'],
	[re('draft|times'), '/draft']
];

type Regra = { assunto: Assunto; expressao: RegExp };

/** Dizem o assunto sozinhas. A ordem importa: a expressão longa vem antes da palavra solta. */
const FORTES: Regra[] = [
	{
		assunto: 'tarefas',
		expressao: re(
			'(?:o que )?(?:eu )?(?:tenho|tem|temos|preciso|precisamos|falta)(?: que| de| pra| para)? fazer|a fazer|tarefas?|pendencias?|prazos?|combinados?|vencem?|vencendo'
		)
	},
	{
		assunto: 'semana',
		expressao: re(
			'(?:como (?:esta|ta|vai|fica) )?(?:a )?minha (?:semana|agenda)|meus compromissos|(?:o )?que (?:e que )?(?:eu )?tenho'
		)
	},
	{
		assunto: 'aniversarios',
		expressao: re('(?:faz|fazem) (?:anos|aniversario)|aniversariantes?|aniversarios?|niver')
	},
	{
		assunto: 'escalas',
		expressao: re(
			'escalas?|escalad[oa]s?|servir|sirvo|serve|servem|servindo|servi|serviu|serviram|servimos|funcao|funcoes|responsabilidades?'
		)
	},
	{
		assunto: 'financeiro',
		expressao: re(
			'saldos?|caixa|dinheiro|gastos?|gastamos|gastou|gastaram|despesas?|arrecad[a-z]+|financeiro|financas|receitas?|' +
				'em conta|contribuicao|contribuicoes|contribui|contribuiu|contribuiram|contribuimos|(?:ja )?entrou|(?:ja )?saiu|entradas?|saidas?|' +
				'recebemos|receberam|pagamos|paguei|pagou|pagaram|quanto (?:que )?(?:deu|rendeu)|rendeu|lucro|lucramos|prejuizo'
		)
	},
	{
		assunto: 'agenda',
		expressao: re(
			'agenda|calendario|programacao|compromissos?|atividades?|e (?:os |meus )?(?:proximos )?(?:encontros|eventos)'
		)
	}
];

/**
 * Quem precisa de cuidado, sempre perguntado sobre os outros. "Estou afastado" e "preciso de
 * atenção" são desabafo de quem escreve: ficam para a conversa, nunca viram lista de gente.
 */
const QUEM_ACOMPANHAR = re(
	'quem (?:e que )?(?:eu |a gente |nos )?(?:precisa|precisam|preciso|precisamos|esta precisando|devo|devia|deveria|deve|posso|vale(?: a pena)?)' +
		'(?: de| da)? (?:atencao|acompanhamento|cuidado|visita|acompanhar|procurar|visitar|cuidar)'
);
const SUMIDOS = re('sumid[oa]s?|sumiu|sumiram|afastad[oa]s?|afastou|afastaram');

/** "Que horas é o PG?" é do encontro; só a frase que acaba aí pergunta a hora de agora. */
const RELOGIO = re(
	'(?:que|qual) (?:dia|data) (?:e|eh) hoje|hoje e que dia|que horas (?:sao|e) agora|que horas sao(?= $)'
);
/** Falando de um encontro, é a hora dele. */
const QUE_HORAS_E = re('que horas e(?= $)');
/** "O que é o PG?" pede explicação. "O que é que tem hoje?", não. */
const DEFINICAO = re(
	'o que (?:(?:e|sao)(?! que)|significam?|quer dizer)|(?:para|pra) que (?:serve|servem)'
);
/** "Me escala no louvor" pede para o app fazer, e ele só responde. */
const PEDE_ACAO = re('me (?:escala|escale|coloca|coloque|poe|bota|tira|tire|inscreve|inscreva)');
const CONTAGEM = re(
	'(?:quant[oa]s? (?:dias |semanas |tempo )?)?faltam?(?: muito| quantos? (?:dias|semanas)| quanto)? (?:para|pra|pro|ate)(?! fazer| responder| confirmar)'
);
/** Sem dizer para o quê: só vale quando se fala de um encontro. */
const QUANTO_FALTA = re(
	'(?:quanto(?: tempo)?|quantos dias|quantas semanas) faltam?(?= $)|faltam? (?:quantos dias|quantas semanas|quanto(?: tempo)?|muito)(?= $)'
);
const RESPONSAVEL = re(
	'responsavel|responsaveis|organiza|organizam|organizando|organizador|coordena|coordenando'
);
const APROVAR = re('aprovar|aprovacao|aprovacoes|aprovad[oa]s?');

/** Quem respondeu, quem falta: só são o assunto quando nada mais é ("não respondeu a escala"). */
const A_PRESENCA = '(?: (?:a |minha )?presencas?)?';
const NAO_RESPONDEU = re(
	`(?:(?:ainda )?nao (?:respondeu|responderam|confirmou|confirmaram)|faltam? (?:responder|confirmar)|sem (?:responder|confirmar|resposta))${A_PRESENCA}`
);
const FALTA_GENTE = re('falta(?:m|ndo)? (?:alguem|gente|pessoas?)');
const NAO_VAI = re('nao (?:vai|vao|pode|podem|poderao|podera|vem|vira|virao)(?: ir| vir)?');
const CONFIRMACOES = re(
	`(?:confirmou|confirmaram|confirmei|confirmad[oa]s?|confirmacao|confirmacoes|respondeu|responderam|respondi)${A_PRESENCA}|rsvp`
);
const FREQUENCIA = re(
	'listas? de presencas?|frequencias?|presencas?|faltas?|faltei|faltou|faltaram|vim|veio|vieram|compareceu|compareceram|presentes?|chamadas?|participei|participou|participaram|assiduidade'
);
const QUEM_VAI = re(
	'quem (?:e que )?(?:ja )?(?:vai|vao|vem)|quant[oa]s?(?: pessoas)? (?:vai|vao|vem|irao)'
);
const ALGUEM_VAI = re('(?:vai|vao|vem)(?= $)');
const QUANTOS_SOMOS = re('quant[oa]s (?:nos )?somos');
const ATRASADAS = re('atrasad[oa]s?|vencid[oa]s?|(?:em )?atraso');
const DEVENDO = re('devendo');
const PENDENTES = re('pendentes?');
const ESTAGIOS = re('membros?|visitantes?|recorrentes?|integrantes?|conselheiros?|lideres');
const PESSOAS = re('pessoas?|gente|participantes?');

/** Encontros com nome próprio filtram pelo tipo ou pelo título; os genéricos, não. */
const COM_NOME =
	'pgs?|cultos?|retiros?|reuniao|reunioes|ensaios?|acampamentos?|vigilias?|confraternizac[a-z]+|outsides?|conferencias?|congressos?';
const SEM_NOME = 'encontros?|eventos?';
const TIPOS_DE_ENCONTRO = re(COM_NOME);
const ENCONTRO = re(SEM_NOME);
const ESTE_ENCONTRO = re(`${ESTE}(?= (?:${COM_NOME}|${SEM_NOME}) )`);
/** "O PG", "no encontro": um só, e quem pergunta sabe qual é. */
const O_ENCONTRO = re(`(?:[oa]|[nd][oa]|ao|pel[oa]|pr[oa]) (?:${COM_NOME}|${SEM_NOME})`);

const PRIMEIRA_PESSOA = re('minhas?|meus?|eu|estou|to|tenho|mim');
const MEU_DINHEIRO =
	/\b(?:meus?|minhas?) (?:saldos?|caixa|dinheiro|financeiro|despesas?|gastos?|entradas?|saidas?)\b/;
const DE_ENCONTRO: ReadonlySet<Assunto> = new Set(['agenda', 'escalas', 'confirmacoes']);
/** Quem veio ou faltou num encontro, e não a frequência da equipe ou a da própria pessoa. */
const deChamada = (l: Leitura) => (l.quem || l.quantos) && !l.minhas;
/** Só faz sentido sobre um encontro: "quem vai?", "quem veio?", "que horas?". */
const pedeUmEncontro = (l: Leitura) =>
	l.assuntos.length > 0 &&
	l.assuntos.every(
		(a) =>
			a === 'confirmacoes' ||
			(a === 'agenda' && (l.um || l.responsavel)) ||
			(a === 'escalas' && !l.minhas) ||
			(a === 'frequencia' && deChamada(l))
	);
/** A pergunta, se ela fala de encontro: "e quem vai?" continua no mesmo. */
const deEncontro = (l: Leitura | null): Leitura | null =>
	l !== null &&
	l.assuntos.length > 0 &&
	l.assuntos.every((a) => DE_ENCONTRO.has(a) || (a === 'frequencia' && deChamada(l)))
		? l
		: null;
const NA_PRIMEIRA_PESSOA =
	/\b(?:sirvo|servi|vim|faltei|participei|confirmei|respondi|paguei|(?:tenho|preciso)(?: que| de| pra| para)? fazer)\b/;
/** "Eu quero saber…" fala de quem pergunta, não do que é perguntado. */
const PEDIDO = re(
	'(?:eu )?(?:quero|queria|gostaria|preciso)(?: de)? (?:saber|ver)|(?:eu )?(?:quero|queria)(?= (?:a|as|o|os|minhas?|meus?) )|(?:me )?(?:mostra|mostre|diz|diga|fala|fale|lista|liste)(?: pra mim)?'
);

/** Perguntas que olham para trás: "em janeiro" é o que já passou. */
const OLHAM_PARA_TRAS: ReadonlySet<Assunto> = new Set(['frequencia', 'financeiro']);
const VERBO_NO_PASSADO = re(
	'foi|foram|teve|tivemos|aconteceu|aconteceram|rolou|houve|fizemos|servi|serviu|serviram|servimos'
);

function lerDinheiro(citado: string): Pick<Leitura, 'saldo' | 'movimento' | 'contribuicao'> {
	const entrou = /arrecad|receita|entr|receb/.test(citado);
	const saiu = /gast|despesa|sai|\bpag/.test(citado);
	const contribuicao = /contribui/.test(citado);
	return {
		saldo: /saldo|caixa|dinheiro|em conta/.test(citado),
		movimento: entrou === saiu || contribuicao ? null : entrou ? 'entrou' : 'saiu',
		contribuicao
	};
}

/** Não é palavra de título nenhum: a pergunta fica para a conversa. */
const SEM_RESPOSTA_PRONTA = '?';

/** Listas novas a cada pergunta: compartilhadas, uma pergunta deixaria rastro na outra. */
const vazia = (): Leitura => ({
	assuntos: [],
	tipos: [],
	estagios: [],
	telas: [],
	periodo: null,
	minhas: false,
	quem: false,
	quantos: false,
	um: false,
	quando: false,
	proximo: false,
	ultimo: false,
	passado: false,
	atrasadas: false,
	semResposta: false,
	faltaGente: false,
	naoVai: false,
	faltas: false,
	responsavel: false,
	aprovar: false,
	saldo: false,
	movimento: null,
	contribuicao: false,
	meuDinheiro: false,
	daTela: false,
	este: false,
	sobra: [],
	senao: null,
	seRespondida: null
});

export type Contexto = {
	/** A leitura da mensagem de antes, para "e na semana que vem?". */
	anterior?: Leitura | null;
	/** O encontro de que se fala: o da pergunta de antes ou o da página aberta. */
	foco?: Leitura | null;
	/** Continuação da mesma mensagem: "… e quem vai?". */
	naMesmaFrase?: boolean;
	/** Feita com a página de um encontro aberta: sem dizer qual, a pergunta é do foco. */
	naPagina?: boolean;
};

/** O foco de quem está na página de um encontro e ainda não falou de outro. */
export const naPaginaDoEncontro = (): Contexto => ({
	foco: { ...vazia(), assuntos: ['agenda'], um: true, daTela: true },
	naPagina: true
});

/** Lê uma pergunta. */
export function ler(texto: string, agora: Date, contexto: Contexto = {}): Leitura {
	const { anterior = null, naMesmaFrase = false, naPagina = false } = contexto;
	const foco = contexto.foco === undefined ? deEncontro(anterior) : contexto.foco;
	const frase = new Frase(texto);
	const continua = naMesmaFrase || frase.tem(/^ e /);
	const assuntos = new Set<Assunto>();
	const l = vazia();
	const sobra: string[] = [];

	// "Por que" e "o que é" pedem explicação, não dado.
	if (frase.tirarTodas(re('por ?que|porque')).length > 0) sobra.push('porque');
	if (frase.tirar(RELOGIO) || (!foco && frase.tirar(QUE_HORAS_E)))
		return { ...l, assuntos: ['relogio'], sobra: frase.resto().map(raiz) };
	if (frase.tirar(DEFINICAO)) sobra.push('definicao');
	if (frase.tirar(PEDE_ACAO)) sobra.push('acao');
	l.passado = frase.tem(VERBO_NO_PASSADO);
	frase.tirarTodas(PEDIDO);
	const contagem =
		frase.tirar(CONTAGEM) !== null || (foco !== null && frase.tirar(QUANTO_FALTA) !== null);

	const comoVejo = frase.tirar(COMO_VEJO) !== null;
	const ondeFica = frase.tirar(ONDE_FICA) !== null;
	if (comoVejo || ondeFica) {
		for (const [expressao, tela] of TELAS) if (frase.tirar(expressao)) l.telas.push(tela);
	}

	// O assunto primeiro: ele diz se "em janeiro" é o que passou ou o que vem.
	const fortes = new Set<Assunto>();
	for (const { assunto, expressao } of FORTES) {
		const achadas = frase.tirarTodas(expressao);
		if (achadas.length > 0) fortes.add(assunto);
		if (assunto === 'financeiro') Object.assign(l, lerDinheiro(achadas.join(' ')));
	}
	for (const a of fortes) assuntos.add(a);

	l.quem = frase.tirar(QUEM_ACOMPANHAR) !== null;
	if (l.quem) assuntos.add('atencao');
	for (const palavra of frase.tirarTodas(SUMIDOS)) {
		// No singular e sem "quem" nem "alguém", fala de uma pessoa só: é conversa.
		const deOutros = l.quem || frase.tem(re('quem|alguem')) || /[oa]s$|am$/.test(palavra);
		if (deOutros) assuntos.add('atencao');
		else sobra.push(raiz(palavra));
	}

	l.semResposta = frase.tirarTodas(NAO_RESPONDEU).length > 0;
	l.faltaGente = frase.tirarTodas(FALTA_GENTE).length > 0;
	l.naoVai = frase.tirarTodas(NAO_VAI).length > 0;
	const confirmacoes = frase.tirarTodas(CONFIRMACOES).length > 0;
	const quemVai = frase.tirar(QUEM_VAI)?.[0] ?? null;
	const daFrequencia = frase.tirarTodas(FREQUENCIA);
	if (daFrequencia.length > 0 && !confirmacoes) assuntos.add('frequencia');
	l.faltas = daFrequencia.some((p) => p.startsWith('falt'));

	const sentido = [...assuntos, ...(assuntos.size === 0 ? (anterior?.assuntos ?? []) : [])];
	const periodo = lerPeriodo(frase, {
		hoje: numeroDoDia(agora),
		agora,
		passado: l.passado || sentido.some((a) => OLHAM_PARA_TRAS.has(a))
	});
	if (periodo === 'conflito') sobra.push('periodo');
	else l.periodo = periodo;

	l.este = frase.tirarTodas(ESTE_ENCONTRO).length > 0;
	const citaUm = l.este || frase.tem(O_ENCONTRO);
	l.tipos = frase.tirarTodas(TIPOS_DE_ENCONTRO).map(raiz);
	const temEncontro = frase.tirarTodas(ENCONTRO).length > 0 || l.tipos.length > 0;
	// "Os encontros da igreja" são os da equipe; o endereço e os membros da igreja, não.
	const daIgreja = !temEncontro && !fortes.has('agenda') && frase.tem(re('igreja'));
	if (daIgreja) sobra.push('igreja');
	const devendo = frase.tirarTodas(DEVENDO).length > 0;
	l.atrasadas = frase.tirarTodas(ATRASADAS).length > 0 || devendo;
	const pendentes = frase.tirarTodas(PENDENTES).length > 0;
	const estagios = frase.tirarTodas(ESTAGIOS).map(raiz);
	const somos = frase.tirar(QUANTOS_SOMOS) !== null;
	const pessoas = frase.tirarTodas(PESSOAS).length > 0;
	const responsavel = frase.tirarTodas(RESPONSAVEL);
	l.aprovar = frase.tirarTodas(APROVAR).length > 0;

	l.quem = frase.tirarTodas(re('quem')).length > 0 || l.quem || !!quemVai?.startsWith('quem');
	l.quantos =
		frase.tirarTodas(re('quant[oa]s?')).length > 0 || somos || !!quemVai?.startsWith('quant');
	const plural = frase.tirarTodas(re('proxim[oa]s')).length > 0;
	l.proximo = frase.tirarTodas(re('proxim[oa]')).length > 0;
	l.ultimo = frase.tirarTodas(re('ultim[oa]s?|anterior(?:es)?|passad[oa]')).length > 0;
	l.quando =
		frase.tirarTodas(
			re(
				'quando|(?:a )?que horas|que dia|qual (?:e )?(?:o )?dia|horario|endereco|local|lugar|data|onde'
			)
		).length > 0;
	l.um = !plural && (l.proximo || l.quando || contagem || (ondeFica && temEncontro));
	frase.tirarTodas(re('como (?:esta|estao|estamos|ta|foi|foram|anda|vai|ficou)'));
	l.minhas =
		frase.tirarTodas(PRIMEIRA_PESSOA).length > 0 ||
		NA_PRIMEIRA_PESSOA.test(normalizar(texto)) ||
		(!l.quem && /\bcontribui\b/.test(normalizar(texto)));

	/** "Onde?" e "quem vai?" sozinhos falam do encontro em foco. */
	let incompleta = false;
	// O que só é o assunto quando nada mais é.
	if (assuntos.size === 0) {
		const temQual = temEncontro || l.periodo !== null;
		const daEscala = continua && foco?.assuntos.includes('escalas');
		const jaFoi = l.passado || l.ultimo || (l.periodo !== null && l.periodo.ate <= agora);
		if (daEscala && !temEncontro && (l.semResposta || l.naoVai)) assuntos.add('escalas');
		else if (
			confirmacoes ||
			l.semResposta ||
			l.naoVai ||
			(quemVai && (temQual || (foco && !foco.assuntos.includes('frequencia'))))
		) {
			assuntos.add('confirmacoes');
			incompleta = quemVai !== null;
		} else if (l.faltaGente) assuntos.add('escalas');
		else if (l.aprovar) assuntos.add('financeiro');
		else if (devendo) {
			assuntos.add('financeiro');
			l.contribuicao = true;
		} else if (l.atrasadas || pendentes) assuntos.add('tarefas');
		else if (temEncontro && pessoas && l.quantos) {
			assuntos.add(jaFoi ? 'frequencia' : 'confirmacoes');
		} else if (temEncontro || contagem) assuntos.add('agenda');
		else if (somos || estagios.length > 0 || (pessoas && l.quantos)) assuntos.add('pessoas');
	}
	l.meuDinheiro = (l.contribuicao && l.minhas) || MEU_DINHEIRO.test(normalizar(texto));

	// O app só sabe quem é o responsável por encontro, tarefa e função da escala.
	l.responsavel = responsavel.length > 0;
	if (assuntos.size === 0 && l.responsavel && foco) {
		assuntos.add('agenda');
		incompleta = true;
	}
	if (assuntos.size > 0 && !assuntos.has('agenda') && !assuntos.has('tarefas')) {
		sobra.push(...responsavel.map(raiz));
	}
	if (assuntos.has('pessoas')) l.estagios = estagios;
	else sobra.push(...estagios);
	// "Quantos visitantes no encontro?" e "quanto gastamos com eventos?" não têm número pronto.
	const semQual = temEncontro && l.tipos.length === 0 && !(citaUm && foco);
	if (
		semQual &&
		(assuntos.has('pessoas') || assuntos.has('aniversarios') || fortes.has('financeiro'))
	) {
		sobra.push(SEM_RESPOSTA_PRONTA);
	}

	const telas = comoVejo || (ondeFica && (l.telas.length > 0 || fortes.size > 0));
	if (telas) assuntos.add('telas');

	l.sobra = [...sobra, ...frase.resto().map(raiz)];
	// "Quando é a noite de jogos?": o que sobrou pode ser o título de um encontro.
	if (assuntos.size === 0 && l.quando && !daIgreja && (l.sobra.length > 0 || foco)) {
		assuntos.add('agenda');
		incompleta = l.sobra.length === 0;
	}
	// "O Fulano vai?", ao encontro de que se fala.
	if (assuntos.size === 0 && foco && l.sobra.length > 0 && frase.tem(ALGUEM_VAI)) {
		assuntos.add('confirmacoes');
		incompleta = true;
	}
	l.assuntos = ASSUNTOS.filter((a) => assuntos.has(a));

	// Continuação: sem assunto próprio, ou só com o encontro trocado ("e no culto?").
	const soEncontro = l.assuntos.length === 1 && l.assuntos[0] === 'agenda' && fortes.size === 0;
	// "E quando foi o último?" é do mesmo tipo; "e quando é o culto?" já diz tudo.
	const doMesmo = continua && soEncontro && !(l.quando && temEncontro);
	const semOutro = !l.periodo && !l.proximo && !l.ultimo && !plural;
	const semFiltro = semOutro && !temEncontro;
	if (foco && semOutro) {
		const olhavaParaTras =
			foco.passado ||
			foco.ultimo ||
			foco.assuntos.includes('frequencia') ||
			(foco.periodo !== null && foco.periodo.de <= agora);
		const retoma =
			continua || incompleta || naPagina || (assuntos.has('frequencia') && olhavaParaTras);
		// "Quem prega?": só o banco sabe se é uma função da escala.
		const pedeFuncao = l.assuntos.length === 0 && l.quem && l.sobra.length > 0;
		const dele = temEncontro
			? citaUm &&
				!doMesmo &&
				(l.este || foco.daTela) &&
				(foco.tipos.length === 0 || l.tipos.every((t) => foco.tipos.includes(t)))
			: (retoma && (pedeUmEncontro(l) || pedeFuncao)) ||
				(continua && !foco.daTela && l.assuntos.length > 0 && deEncontro(l) !== null);
		if (dele) {
			return {
				...l,
				tipos: l.tipos.length > 0 ? l.tipos : foco.tipos,
				periodo: foco.periodo,
				um: l.um || foco.um,
				proximo: foco.proximo,
				ultimo: foco.ultimo,
				passado: foco.passado || (foco.daTela && l.passado),
				daTela: foco.daTela,
				este: l.este || foco.este,
				sobra: [...l.sobra, ...foco.sobra]
			};
		}
	}

	const antesEntendida =
		anterior !== null && anterior.sobra.length === 0 && anterior.assuntos.length > 0;
	// "E do Ciclano?", "e a noite de jogos?": a mesma pergunta, com outro nome.
	if (antesEntendida && continua && semFiltro && l.assuntos.length === 0 && l.sobra.length > 0) {
		const comOutroNome: Leitura = { ...anterior, minhas: false, sobra: l.sobra };
		if (anterior.tipos.length === 0) return comOutroNome;
		// O nome pode ser de alguém naquele encontro ou de outro encontro.
		return { ...comOutroNome, senao: { ...comOutroNome, tipos: [] } };
	}

	const algo = l.periodo !== null || temEncontro || l.minhas || l.proximo || l.ultimo;
	if (l.sobra.length === 0 && (l.assuntos.length === 0 || doMesmo)) {
		if (l.periodo) l.assuntos = ['agenda'];
		if (anterior && algo && (anterior.assuntos.length > 0 || continua)) {
			// "E neste encontro?": a mesma pergunta, sobre o da página.
			const aqui = naPagina && l.este;
			const mesmo = !aqui && l.periodo === null && !l.proximo && !l.ultimo;
			return {
				...anterior,
				periodo: l.periodo ?? (mesmo ? anterior.periodo : null),
				tipos: l.tipos.length > 0 || aqui ? l.tipos : anterior.tipos,
				minhas: l.minhas || anterior.minhas,
				um: l.um || aqui || (mesmo && anterior.um),
				daTela: aqui || (mesmo && anterior.daTela),
				este: l.este || (mesmo && anterior.este),
				quando: l.quando || anterior.quando,
				proximo: l.proximo || (mesmo && anterior.proximo),
				ultimo: l.ultimo || (mesmo && anterior.ultimo),
				passado: l.passado || (anterior.passado && !l.proximo),
				// Continuar uma pergunta aberta ("ideias para o culto", "e para o PG?") não é consulta.
				...(antesEntendida ? {} : { senao: l, seRespondida: anterior })
			};
		}
	}
	return l;
}

const FRASES = /[?!;\n]+|\.(?=\s|$)/;
/** Onde uma frase começa outra pergunta: "…, quem vai", "… e qual o saldo", "… e no culto". */
const PARTES =
	/(?:,\s*(?:e\s+)?|\s+e\s+)(?=(?:quem|qual|quais|quant[oa]s?|quando|onde|como|que|d?[oa]s?|n[oa]s?|em|minhas?|meus?)\s)/i;

/** "No sábado, quem prega?": a primeira parte só diz quando. */
function soDizQuando(parte: string, agora: Date): boolean {
	const frase = new Frase(parte);
	const periodo = lerPeriodo(frase, { hoje: numeroDoDia(agora), agora, passado: false });
	return periodo !== null && frase.acabou();
}

const todosDiferentes = (itens: readonly string[]) =>
	itens.every(Boolean) && new Set(itens).size === itens.length;

/**
 * Uma mensagem com mais de uma pergunta vira uma leitura para cada: assuntos diferentes, ou o
 * mesmo com dois encontros, dois períodos ou o próximo e o último. Se alguma parte não for
 * entendida, vale a inteira.
 */
function lerMensagem(texto: string, agora: Date, contexto: Contexto): Leitura[] {
	const inteira = [ler(texto, agora, contexto)];
	const { foco, naPagina } = contexto;
	const lidas: Leitura[] = [];
	for (const frase of texto.split(FRASES)) {
		let antes: Leitura | null = null;
		const partes = frase.split(PARTES).filter((t) => normalizar(t));
		if (partes.length > 1 && soDizQuando(partes[0]!, agora)) return inteira;
		for (const parte of partes) {
			const l = ler(parte, agora, {
				anterior: antes,
				foco: deEncontro(antes) ?? (naPagina ? foco : null),
				naMesmaFrase: antes !== null,
				naPagina
			});
			// "Oi" e "tudo bem" não perguntam nada.
			if (l.assuntos.length === 0 && l.sobra.length === 0) continue;
			if (l.assuntos.length === 0) return inteira;
			lidas.push(l);
			antes = l;
		}
	}
	if (lidas.length < 2) return inteira;
	const separadas =
		new Set(lidas.map((l) => l.assuntos.join())).size > 1 ||
		todosDiferentes(lidas.map((l) => l.tipos.join())) ||
		todosDiferentes(lidas.map((l) => l.periodo?.rotulo ?? '')) ||
		todosDiferentes(lidas.map((l) => (l.ultimo ? 'último' : l.proximo ? 'próximo' : '')));
	return separadas ? lidas : inteira;
}

/**
 * Lê a conversa (as mensagens da pessoa em ordem) e devolve o que a última pergunta. `naPagina`:
 * quantas delas, das últimas, foram feitas com a página do mesmo encontro aberta.
 */
export function lerConversa(textos: readonly string[], agora: Date, naPagina = 0): Leitura[] {
	let lidas: Leitura[] = [];
	let perguntouNela = false;
	textos.forEach((texto, i) => {
		// "Obrigado!" no meio não muda de que se falava.
		if (i < textos.length - 1 && gentileza(texto)) return;
		const anterior = lidas.at(-1) ?? null;
		const nela = i >= textos.length - naPagina;
		// Quem abriu o encontro depois da última pergunta fala dele, e não do que perguntou antes.
		const foco = nela && !perguntouNela ? null : deEncontro(anterior);
		const pagina = nela ? naPaginaDoEncontro() : {};
		lidas = lerMensagem(texto, agora, { ...pagina, anterior, foco: foco ?? pagina.foco ?? null });
		perguntouNela ||= nela;
	});
	return lidas;
}
