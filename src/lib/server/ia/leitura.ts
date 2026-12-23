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
	/** Palavras que o app não reconheceu, no singular e sem acento. */
	sobra: string[];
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
}

// ---------------------------------------------------------------------------
// Períodos
// ---------------------------------------------------------------------------

const DIA_MS = 86_400_000;
const FUSO_MS = 3 * 3_600_000;

/** O dia de um instante em Brasília, contado desde 1970; e a meia-noite em que ele começa. */
export const numeroDoDia = (instante: Date) => Math.floor((instante.getTime() - FUSO_MS) / DIA_MS);
export const inicioDoDia = (dia: number) => new Date(dia * DIA_MS + FUSO_MS);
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
		expressao: re('(?:proximo |ultimo )?(?:fim|final) de semana(?: que vem| passado)?|fds'),
		ler: (m, q) => {
			const semana = diaDaSemana(q.hoje);
			const sabado = q.hoje + (semana === 0 ? -1 : 6 - semana);
			const passado = /ultimo|passado/.test(m[0]);
			return passado
				? intervalo(sabado - 7, sabado - 5, 'no fim de semana passado')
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
		expressao: re(`(?:dia )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?`),
		ler: (m, q) => {
			const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null;
			return dataSemAno(Number(m[1]), Number(m[2]), ano, q);
		}
	},
	{
		expressao: re(`(?:dia )?(\\d{1,2})(?: de)? (${NOME_DE_MES})(?: de (20\\d\\d))?`),
		ler: (m, q) => dataSemAno(Number(m[1]), MESES.indexOf(m[2]!) + 1, m[3] ? Number(m[3]) : null, q)
	},
	{ expressao: re('dia (\\d{1,2})'), ler: (m, q) => diaDoMes(Number(m[1]), q) },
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
			`(?:(proxim|ultim)[oa] )?(${DIAS.join('|')})(?: feira)?(?: (que vem|passad[oa]))?`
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
			'escalas?|escalad[oa]s?|servir|sirvo|serve|servem|servindo|funcao|funcoes|responsabilidades?'
		)
	},
	{
		assunto: 'financeiro',
		expressao: re(
			'saldos?|caixa|dinheiro|gastos?|gastamos|gastou|gastaram|despesas?|arrecad[a-z]+|financeiro|financas|receitas?|' +
				'em conta|contribuicao|contribuicoes|contribui|contribuiu|contribuiram|contribuimos|(?:ja )?entrou|(?:ja )?saiu|entradas?|saidas?'
		)
	},
	{ assunto: 'agenda', expressao: re('agenda|calendario|programacao|compromissos?|atividades?') }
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

const RELOGIO = re(
	'(?:que|qual) (?:dia|data) (?:e|eh) hoje|hoje e que dia|que horas (?:sao|e)(?: agora)?'
);
/** "O que é o PG?" pede explicação. "O que é que tem hoje?", não. */
const DEFINICAO = re('o que (?:(?:e|sao)(?! que)|significam?|quer dizer)');
const CONTAGEM = re(
	'(?:quant[oa]s? (?:dias |semanas |tempo )?)?faltam?(?: muito| quanto)? (?:para|pra|pro|ate)(?! fazer| responder| confirmar)'
);
const RESPONSAVEL = re(
	'responsavel|responsaveis|organiza|organizam|organizando|organizador|coordena|coordenando'
);
const APROVAR = re('aprovar|aprovacao|aprovacoes|aprovad[oa]s?');

/** Quem respondeu, quem falta: só são o assunto quando nada mais é ("não respondeu a escala"). */
const NAO_RESPONDEU = re(
	'(?:ainda )?nao (?:respondeu|responderam|confirmou|confirmaram)|faltam? (?:responder|confirmar)|sem (?:responder|confirmar|resposta)'
);
const FALTA_GENTE = re('falta(?:m|ndo)? (?:alguem|gente|pessoas?)');
const NAO_VAI = re('nao (?:vai|vao|pode|podem|poderao|podera|vem|vira|virao)(?: ir| vir)?');
const CONFIRMACOES = re(
	'(?:confirmou|confirmaram|confirmei|confirmad[oa]s?|confirmacao|confirmacoes|respondeu|responderam|respondi)(?: (?:a |minha )?presencas?)?|rsvp'
);
const FREQUENCIA = re(
	'listas? de presencas?|frequencias?|presencas?|faltas?|faltei|faltou|faltaram|vim|veio|vieram|compareceu|compareceram|presentes?|chamadas?|participei|participou|participaram|assiduidade'
);
const QUEM_VAI = re(
	'quem (?:e que )?(?:ja )?(?:vai|vao|vem)|quant[oa]s?(?: pessoas)? (?:vai|vao|vem|irao)'
);
const QUANTOS_SOMOS = re('quant[oa]s (?:nos )?somos');
const ATRASADAS = re('atrasad[oa]s?|vencid[oa]s?|(?:em )?atraso|devendo');
const PENDENTES = re('pendentes?');
const ESTAGIOS = re('membros?|visitantes?|recorrentes?|integrantes?|conselheiros?|lideres');
const PESSOAS = re('pessoas?|gente|participantes?');

/** Encontros com nome próprio filtram pelo tipo ou pelo título; os genéricos, não. */
const TIPOS_DE_ENCONTRO = re(
	'pgs?|cultos?|retiros?|reuniao|reunioes|ensaios?|acampamentos?|vigilias?|confraternizac[a-z]+|outsides?|conferencias?|congressos?'
);
const ENCONTRO = re('encontros?|eventos?');

const PRIMEIRA_PESSOA = re('minhas?|meus?|eu|estou|to|tenho|mim');
const NA_PRIMEIRA_PESSOA = /\b(sirvo|vim|faltei|participei|confirmei|respondi)\b/;
/** "Eu quero saber…" fala de quem pergunta, não do que é perguntado. */
const PEDIDO = re(
	'(?:eu )?(?:quero|queria|gostaria|preciso)(?: de)? (?:saber|ver)|(?:eu )?(?:quero|queria)(?= (?:a|as|o|os|minhas?|meus?) )|(?:me )?(?:mostra|mostre|diz|diga|fala|fale|lista|liste)(?: pra mim)?'
);

/** Perguntas que olham para trás: "em janeiro" é o que já passou. */
const OLHAM_PARA_TRAS: ReadonlySet<Assunto> = new Set(['frequencia', 'financeiro']);
const VERBO_NO_PASSADO = re('foi|foram|teve|tivemos|aconteceu|aconteceram|rolou|houve|fizemos');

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
	sobra: []
});

/** Lê uma pergunta. `anterior` é a leitura da mensagem de antes, para "e na semana que vem?". */
export function ler(texto: string, agora: Date, anterior: Leitura | null = null): Leitura {
	const frase = new Frase(texto);
	const continua = frase.tem(/^ e /);
	const assuntos = new Set<Assunto>();
	const l = vazia();
	const sobra: string[] = [];

	// "Por que" e "o que é" pedem explicação, não dado.
	if (frase.tirarTodas(re('por ?que|porque')).length > 0) sobra.push('porque');
	if (frase.tirar(RELOGIO)) return { ...l, assuntos: ['relogio'], sobra: frase.resto().map(raiz) };
	if (frase.tirar(DEFINICAO)) sobra.push('definicao');
	l.passado = frase.tem(VERBO_NO_PASSADO);
	frase.tirarTodas(PEDIDO);
	const contagem = frase.tirar(CONTAGEM) !== null;

	const comoVejo = frase.tirar(COMO_VEJO) !== null;
	const ondeFica = frase.tirar(ONDE_FICA) !== null;
	if (comoVejo || ondeFica) {
		for (const [expressao, tela] of TELAS) if (frase.tirar(expressao)) l.telas.push(tela);
	}

	// O assunto primeiro: ele diz se "em janeiro" é o que passou ou o que vem.
	const fortes = new Set<Assunto>();
	for (const { assunto, expressao } of FORTES) {
		if (frase.tirarTodas(expressao).length > 0) fortes.add(assunto);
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

	l.tipos = frase.tirarTodas(TIPOS_DE_ENCONTRO).map(raiz);
	const temEncontro = frase.tirarTodas(ENCONTRO).length > 0 || l.tipos.length > 0;
	l.atrasadas = frase.tirarTodas(ATRASADAS).length > 0;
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
	const quando =
		frase.tirarTodas(
			re(
				'quando|(?:a )?que horas|que dia|qual (?:e )?(?:o )?(?:dia|horario|local|lugar|endereco)|onde'
			)
		).length > 0;
	l.um = !plural && (l.proximo || quando || contagem || (ondeFica && temEncontro));
	frase.tirarTodas(re('como (?:esta|estao|estamos|ta|foi|foram|anda|vai|ficou)'));
	l.minhas =
		frase.tirarTodas(PRIMEIRA_PESSOA).length > 0 ||
		NA_PRIMEIRA_PESSOA.test(normalizar(texto)) ||
		(!l.quem && /\bcontribui\b/.test(normalizar(texto)));

	// O que só é o assunto quando nada mais é.
	if (assuntos.size === 0) {
		if (confirmacoes || l.semResposta || l.naoVai || (quemVai && (temEncontro || l.periodo))) {
			assuntos.add('confirmacoes');
		} else if (l.faltaGente) assuntos.add('escalas');
		else if (l.aprovar) assuntos.add('financeiro');
		else if (l.atrasadas || pendentes) assuntos.add('tarefas');
		else if (temEncontro || contagem) assuntos.add('agenda');
		else if (somos || estagios.length > 0 || (pessoas && l.quantos)) assuntos.add('pessoas');
	}
	// "Quem é o responsável" só o app sabe de encontro e de tarefa.
	l.responsavel = responsavel.length > 0;
	if (l.responsavel && !assuntos.has('agenda') && !assuntos.has('tarefas')) {
		sobra.push(...responsavel.map(raiz));
	}
	if (assuntos.has('pessoas')) l.estagios = estagios;
	else sobra.push(...estagios);

	const telas = comoVejo || (ondeFica && (l.telas.length > 0 || fortes.size > 0));
	if (telas) assuntos.add('telas');

	l.sobra = [...sobra, ...frase.resto().map(raiz)];
	l.assuntos = ASSUNTOS.filter((a) => assuntos.has(a));

	// Continuação: sem assunto próprio, ou só com o encontro trocado ("e no culto?").
	const soEncontro = l.assuntos.length === 1 && l.assuntos[0] === 'agenda' && fortes.size === 0;
	const algo = l.periodo !== null || temEncontro || l.minhas || l.proximo || l.ultimo;
	if (l.sobra.length === 0 && (l.assuntos.length === 0 || (continua && soEncontro && !quando))) {
		if (anterior && anterior.sobra.length === 0 && anterior.assuntos.length > 0 && algo) {
			const mesmo = l.periodo === null && !l.proximo && !l.ultimo;
			return {
				...anterior,
				periodo: l.periodo ?? (mesmo ? anterior.periodo : null),
				tipos: l.tipos.length > 0 ? l.tipos : anterior.tipos,
				minhas: l.minhas || anterior.minhas,
				um: l.proximo || (mesmo && anterior.um),
				proximo: l.proximo || (mesmo && anterior.proximo),
				ultimo: l.ultimo || (mesmo && anterior.ultimo)
			};
		}
		if (l.periodo) l.assuntos = ['agenda'];
	}
	return l;
}

/** Lê a conversa: as mensagens da pessoa em ordem, a nova por último. */
export function continuar(textos: readonly string[], agora: Date): Leitura {
	let atual: Leitura | null = null;
	for (const t of textos) atual = ler(t, agora, atual);
	return atual ?? ler('', agora);
}
