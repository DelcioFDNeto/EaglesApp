/**
 * Referências bíblicas: acha as que um texto cita, confere se existem e monta o endereço para ler.
 *
 * O modelo indica a passagem e o app abre o texto na Bíblia (bible.com, NVI): um modelo pequeno
 * inventa versículo com facilidade, e o texto da tradução tem dono. Nada disso usa modelo nem rede.
 */

type Livro = {
	/** Código USFM, o mesmo do endereço da passagem. */
	codigo: string;
	nome: string;
	/** Versículos de cada capítulo. */
	versiculos: number[];
};

/** Código, nome, outros jeitos de escrever (sem acento) e os versículos de cada capítulo. */
const TABELA: Array<[codigo: string, nome: string, outros: string, versiculos: string]> = [
	[
		'GEN',
		'Gênesis',
		'gn|gen',
		'31 25 24 26 32 22 24 22 29 32 32 20 18 24 21 16 27 33 38 18 34 24 20 67 34 35 46 22 35 43 55 32 20 31 29 43 36 30 23 23 57 38 34 34 28 34 31 22 33 26'
	],
	[
		'EXO',
		'Êxodo',
		'ex',
		'22 25 22 31 23 30 25 32 35 29 10 51 22 31 27 36 16 27 25 26 36 31 33 18 40 37 21 43 46 38 18 35 23 35 35 38 29 31 43 38'
	],
	[
		'LEV',
		'Levítico',
		'lv',
		'17 16 17 35 19 30 38 36 24 20 47 8 59 57 33 34 16 30 37 27 24 33 44 23 55 46 34'
	],
	[
		'NUM',
		'Números',
		'nm',
		'54 34 51 49 31 27 89 26 23 36 35 16 33 45 41 50 13 32 22 29 35 41 30 25 18 65 23 31 40 16 54 42 56 29 34 13'
	],
	[
		'DEU',
		'Deuteronômio',
		'dt',
		'46 37 29 49 33 25 26 20 29 22 32 32 18 29 23 22 20 22 21 20 23 30 25 22 19 19 26 68 29 20 30 52 29 12'
	],
	['JOS', 'Josué', 'js', '18 24 17 24 15 27 26 35 27 43 23 24 33 15 63 10 18 28 51 9 45 34 16 33'],
	['JDG', 'Juízes', 'jz', '36 23 31 24 31 40 25 35 57 18 40 15 25 20 20 31 13 31 30 48 25'],
	['RUT', 'Rute', 'rt', '22 23 18 22'],
	[
		'1SA',
		'1 Samuel',
		'sm|sam',
		'28 36 21 22 12 21 17 22 27 27 15 25 23 52 35 23 58 30 24 42 15 23 29 22 44 25 12 25 11 31 13'
	],
	[
		'2SA',
		'2 Samuel',
		'sm|sam',
		'27 32 39 12 25 23 29 18 13 19 27 31 39 33 37 23 29 33 43 26 22 51 39 25'
	],
	['1KI', '1 Reis', 'rs', '53 46 28 34 18 38 51 66 28 29 43 33 34 31 34 34 24 46 21 43 29 53'],
	[
		'2KI',
		'2 Reis',
		'rs',
		'18 25 27 44 27 33 20 29 37 36 21 21 25 29 38 20 41 37 37 21 26 20 37 20 30'
	],
	[
		'1CH',
		'1 Crônicas',
		'cr',
		'54 55 24 43 26 81 40 40 44 14 47 40 14 17 29 43 27 17 19 8 30 19 32 31 31 32 34 21 30'
	],
	[
		'2CH',
		'2 Crônicas',
		'cr',
		'17 18 17 22 14 42 22 18 31 19 23 16 22 15 19 14 19 34 11 37 20 12 21 27 28 23 9 27 36 27 21 33 25 33 27 23'
	],
	['EZR', 'Esdras', 'ed', '11 70 13 24 17 22 28 36 15 44'],
	['NEH', 'Neemias', 'ne', '11 20 32 23 19 19 73 18 38 39 36 47 31'],
	['EST', 'Ester', 'et', '22 23 15 17 14 14 10 17 32 3'],
	[
		'JOB',
		'Jó',
		'',
		'22 13 26 21 27 30 21 22 35 22 20 25 28 22 35 22 16 21 29 29 34 30 17 25 6 14 23 28 25 31 40 22 33 37 16 33 24 41 30 24 34 17'
	],
	[
		'PSA',
		'Salmos',
		'sl|salmo',
		'6 12 8 8 12 10 17 9 20 18 7 8 6 7 5 11 15 50 14 9 13 31 6 10 22 12 14 9 11 12 24 11 22 22 28 12 40 22 13 17 13 11 5 26 17 11 9 14 20 23 19 9 6 7 23 13 11 11 17 12 8 12 11 10 13 20 7 35 36 5 24 20 28 23 10 12 20 72 13 19 16 8 18 12 13 17 7 18 52 17 16 15 5 23 11 13 12 9 9 5 8 28 22 35 45 48 43 13 31 7 10 10 9 8 18 19 2 29 176 7 8 9 4 8 5 6 5 6 8 8 3 18 3 3 21 26 9 8 24 13 10 7 12 15 21 10 20 14 9 6'
	],
	[
		'PRO',
		'Provérbios',
		'pv|prov|proverbio',
		'33 22 35 27 23 35 27 36 18 32 31 28 25 35 33 33 28 24 29 30 31 29 35 34 28 28 27 28 27 33 31'
	],
	['ECC', 'Eclesiastes', 'ec|ecl', '18 26 22 16 20 12 29 17 18 20 10 14'],
	[
		'SNG',
		'Cânticos',
		'ct|cantico|cantares|cantares de salomao|cantico dos canticos|canticos dos canticos',
		'17 17 11 16 16 13 13 14'
	],
	[
		'ISA',
		'Isaías',
		'is',
		'31 22 26 6 30 13 25 22 21 34 16 6 22 32 9 14 14 7 25 6 17 25 18 23 12 21 13 29 24 33 9 20 24 17 10 22 38 22 8 31 29 25 28 28 25 13 15 22 26 11 23 15 12 17 13 12 21 14 21 22 11 12 19 12 25 24'
	],
	[
		'JER',
		'Jeremias',
		'jr',
		'19 37 25 31 31 30 34 22 26 25 23 17 27 22 21 21 27 23 15 18 14 30 40 10 38 24 22 17 32 24 40 44 26 22 19 32 21 28 18 16 18 22 13 30 5 28 7 47 39 46 64 34'
	],
	['LAM', 'Lamentações', 'lm|lamentacoes de jeremias', '22 22 66 22 22'],
	[
		'EZK',
		'Ezequiel',
		'ez',
		'28 10 27 17 17 14 27 18 11 22 25 28 23 23 8 63 24 32 14 49 32 31 49 27 17 21 36 26 21 26 18 32 33 31 15 38 28 23 29 49 26 20 27 31 25 24 23 35'
	],
	['DAN', 'Daniel', 'dn', '21 49 30 37 31 28 28 27 27 21 45 13'],
	['HOS', 'Oseias', 'os', '11 23 5 19 15 11 16 14 17 15 12 14 16 9'],
	['JOL', 'Joel', 'jl', '20 32 21'],
	['AMO', 'Amós', 'am', '15 16 15 13 27 14 17 14 15'],
	['OBA', 'Obadias', 'ob', '21'],
	['JON', 'Jonas', 'jn', '17 10 10 11'],
	['MIC', 'Miqueias', 'mq', '16 13 12 13 15 16 20'],
	['NAM', 'Naum', 'na', '15 13 19'],
	['HAB', 'Habacuque', 'hc', '17 20 19'],
	['ZEP', 'Sofonias', 'sf', '18 15 20'],
	['HAG', 'Ageu', 'ag', '15 23'],
	['ZEC', 'Zacarias', 'zc', '21 13 10 14 11 15 14 23 17 12 17 14 9 21'],
	['MAL', 'Malaquias', 'ml', '14 17 18 6'],
	[
		'MAT',
		'Mateus',
		'mt',
		'25 23 17 25 48 34 29 34 38 42 30 50 58 36 39 28 27 35 30 34 46 46 39 51 46 75 66 20'
	],
	['MRK', 'Marcos', 'mc', '45 28 35 41 43 56 37 38 50 52 33 44 37 72 47 20'],
	['LUK', 'Lucas', 'lc', '80 52 38 44 39 49 50 56 62 42 54 59 35 35 32 31 37 43 48 47 38 71 56 53'],
	['JHN', 'João', 'jo', '51 25 36 54 47 71 53 59 41 42 57 50 38 31 27 33 26 40 42 31 25'],
	[
		'ACT',
		'Atos',
		'at|atos dos apostolos',
		'26 47 26 37 42 15 60 40 43 48 30 25 52 28 41 40 34 28 41 38 40 30 35 27 27 32 44 31'
	],
	['ROM', 'Romanos', 'rm|rom', '32 29 31 25 21 23 25 39 33 21 36 21 14 23 33 27'],
	['1CO', '1 Coríntios', 'co|cor', '31 16 23 21 13 20 40 13 27 33 34 31 13 40 58 24'],
	['2CO', '2 Coríntios', 'co|cor', '24 17 18 18 21 18 16 24 15 18 33 21 14'],
	['GAL', 'Gálatas', 'gl', '24 21 29 31 26 18'],
	['EPH', 'Efésios', 'ef', '23 22 21 32 33 24'],
	['PHP', 'Filipenses', 'fp|fl|fil', '30 30 21 23'],
	['COL', 'Colossenses', 'cl', '29 23 25 18'],
	['1TH', '1 Tessalonicenses', 'ts', '10 20 13 18 28'],
	['2TH', '2 Tessalonicenses', 'ts', '12 17 18'],
	['1TI', '1 Timóteo', 'tm', '20 15 16 16 25 21'],
	['2TI', '2 Timóteo', 'tm', '18 26 17 22'],
	['TIT', 'Tito', 'tt', '16 15 15'],
	['PHM', 'Filemom', 'fm|filemon', '25'],
	['HEB', 'Hebreus', 'hb', '14 18 19 16 14 20 28 13 28 39 40 29 25'],
	['JAS', 'Tiago', 'tg', '27 26 18 17 20'],
	['1PE', '1 Pedro', 'pe', '25 25 22 19 14'],
	['2PE', '2 Pedro', 'pe', '21 22 18'],
	['1JN', '1 João', 'jo', '10 29 24 21 21'],
	['2JN', '2 João', 'jo', '13'],
	['3JN', '3 João', 'jo', '15'],
	['JUD', 'Judas', 'jd', '25'],
	['REV', 'Apocalipse', 'ap', '20 29 22 11 14 17 17 13 21 11 19 18 18 20 8 21 18 24 21 15 27 21']
];

export const LIVROS: readonly Livro[] = TABELA.map(([codigo, nome, , versiculos]) => ({
	codigo,
	nome,
	versiculos: versiculos.split(' ').map(Number)
}));

const semAcento = (texto: string) =>
	texto
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();

/** Cada jeito de escrever, sem o número: "joao" serve a João e a 1, 2 e 3 João. */
const POR_NOME = new Map<string, Livro[]>();
TABELA.forEach(([, nome, outros], i) => {
	const jeitos = [semAcento(nome).replace(/^\d /, ''), ...outros.split('|').filter(Boolean)];
	for (const j of jeitos) POR_NOME.set(j, [...(POR_NOME.get(j) ?? []), LIVROS[i]!]);
});

/** Também são palavra comum: em minúscula, só valem com o versículo. */
const COMUNS = new Set(
	'joao marcos lucas mateus daniel joel jonas tiago tito judas ester rute esdras neemias numeros juizes atos proverbios'.split(
		' '
	)
);
/** Também são nome de gente: "combinei com o Daniel 19:30". */
const DE_GENTE = new Set(
	'joao marcos lucas mateus daniel joel jonas tiago tito judas ester rute'.split(' ')
);
/** Abreviaturas que são palavra: "os 3", "na 2", "ap 12". */
const PALAVRAS = new Set(['os', 'na', 'ex', 'ap', 'ed', 'at', 'am', 'is']);

const NUMERO =
	'(?:(?<digito>[1-3])\\s?(?:[ªº°]|a\\b)?\\s?|(?<romano>i{1,3})\\s|' +
	'(?<ordinal>primeira|segunda|terceira)\\s(?:(?:carta|epistola)\\s)?(?:(?:aos?|a|de)\\s)?)?';
const NOME = `(?<nome>${[...POR_NOME.keys()].sort((a, b) => b.length - a.length).join('|')})(?!\\p{L})`;
const CITACAO = new RegExp(
	`(?<![\\p{L}\\d:/])${NUMERO}${NOME}\\.?,?\\s*(?:cap(?:itulo|\\.)?\\s+)?(?<cap>\\d{1,3})(?![\\d/])` +
		// ":16", ".16", ",16", "v16" ou ", versículo 16"
		'(?:(?:\\s?:\\s?|[.,](?=\\d)|,?\\s*(?:versiculos?|versos?|vv?\\.?)\\s*)(?<ini>\\d{1,3})(?![\\d/h]))?' +
		'(?:(?:\\s?[-–—]\\s?|\\s(?:a|ate)\\s)(?<fim>\\d{1,3})(?![\\d:/h]))?',
	'dgu'
);
/** "Gálatas 5:22,23" e "versículos 12 e 13". */
const SEGUINTE = /^(?:\s?,\s?|\se\s)(\d{1,3})(?![\d:/.h]|\s?\p{L})/u;
const QUANTIDADE =
	/^\s*(?:vez(?:es)?|anos?|dias?|mes(?:es)?|semanas?|horas?|minutos?|pessoas?|reais|por|%|[ªº°])/;
const ORDEM: Record<string, string> = { primeira: '1', segunda: '2', terceira: '3' };

export type Passagem = { nome: string; url: string };
type Citada = { livro: Livro; cap: number; ini: number | null; fim: number | null };

const deCapitulos = (n: number) => `${n} ${n === 1 ? 'capítulo' : 'capítulos'}`;
const deVersiculos = (n: number) => `${n} ${n === 1 ? 'versículo' : 'versículos'}`;

/** "Salmo 23", "João 3:16", "Mateus 5-7". */
function nomeDe({ livro, cap, ini, fim }: Citada): string {
	const nome = livro.codigo === 'PSA' ? 'Salmo' : livro.nome;
	return `${nome} ${cap}${ini ? `:${ini}` : ''}${fim ? `-${fim}` : ''}`;
}

function passagem(c: Citada): Passagem {
	const versiculos = c.ini ? `.${c.ini}${c.fim ? `-${c.fim}` : ''}` : '';
	return {
		nome: nomeDe(c),
		url: `https://www.bible.com/pt/bible/129/${c.livro.codigo}.${c.cap}${versiculos}.NVI`
	};
}

const oCapitulo = (livro: Livro, cap: number): Citada => ({ livro, cap, ini: null, fim: null });

/** Por que a passagem não existe; `null` quando existe. */
function erroEm(c: Citada): string | null {
	const { livro, cap, ini } = c;
	const versiculos = livro.versiculos[cap - 1];
	if (versiculos === undefined) {
		return `${nomeDe(c)} não existe: ${livro.nome} tem ${deCapitulos(livro.versiculos.length)}.`;
	}
	if (ini === null || ini <= versiculos) return null;
	const artigo = livro.codigo === 'PSA' ? 'o ' : '';
	return `${nomeDe(c)} não existe: ${artigo}${nomeDe(oCapitulo(livro, cap))} tem ${deVersiculos(versiculos)}.`;
}

type Partes = Record<string, string | undefined>;

/** `escrito` é o nome como veio: "Jó" é o livro; "Jo", a abreviatura de João. */
function livroDe({ digito, romano, ordinal, nome }: Partes, escrito: string): Livro | undefined {
	const numero = digito ?? (romano ? String(romano.length) : ordinal && ORDEM[ordinal]);
	return POR_NOME.get(nome!)!.find((l) =>
		numero
			? l.nome.startsWith(`${numero} `)
			: !/^\d/.test(l.nome) &&
				(nome !== 'jo' || (escrito.toLowerCase() === 'jó') === (l.codigo === 'JOB'))
	);
}

/**
 * `resposta`: o texto do modelo. `mensagem`: o da pessoa, em que "com Daniel 19:30" é hora marcada.
 * `solta`: a mensagem é só a referência, então "jo 3" e "daniel 2" também valem.
 */
type Onde = 'resposta' | 'mensagem' | 'solta';
type Achada = { citada: Citada; trecho: [inicio: number, fim: number]; erro: string | null };

function achar(texto: string, onde: Onde): Achada[] {
	const escrito = texto.normalize('NFC');
	const simples = semAcento(escrito);
	const achadas: Achada[] = [];
	for (const m of simples.matchAll(CITACAO)) {
		const partes = m.groups as Partes;
		const { nome, ini: versiculo } = partes;
		const trecho: Achada['trecho'] = [m.index, m.index + m[0].length];
		const doNome = escrito.slice(...m.indices!.groups!.nome!);
		const livro = livroDe(partes, doNome);
		if (!livro) continue;

		const numerado = /^\d/.test(livro.nome);
		const depois = simples.slice(trecho[1]);
		if (!versiculo && !numerado) {
			const abreviado = nome!.length <= 3 && livro.codigo !== 'JOB' && nome !== 'sl';
			if (PALAVRAS.has(nome!) || QUANTIDADE.test(depois)) continue;
			if (onde !== 'solta' && (abreviado || (COMUNS.has(nome!) && !/^\p{Lu}/u.test(doNome))))
				continue;
		}
		if (onde !== 'solta' && !numerado) {
			// "os 10:30" e "is 3:1" em minúscula são outra coisa.
			if (PALAVRAS.has(nome!) && !/^\p{Lu}/u.test(doNome)) continue;
			const deAlguem =
				onde === 'mensagem' ? /\b(?:o|ao|pro|pelo|com)\s$/ : /\b(?:o|ao|pro|pelo)\s$/;
			if (DE_GENTE.has(nome!) && deAlguem.test(simples.slice(0, trecho[0]))) continue;
		}

		let cap = Number(partes.cap);
		let ini = versiculo ? Number(versiculo) : null;
		let fim = partes.fim ? Number(partes.fim) : null;
		// Livro de um capítulo só: "Judas 24" é o versículo.
		if (livro.versiculos.length === 1 && ini === null && cap > 1) [cap, ini] = [1, cap];
		if (cap === 0 || ini === 0) continue;
		const seguinte = ini && !fim ? SEGUINTE.exec(depois) : null;
		if (seguinte && Number(seguinte[1]) === ini! + 1) fim = ini! + 1;

		const ultimo = ini ? livro.versiculos[cap - 1] : livro.versiculos.length;
		if (fim !== null && ultimo !== undefined) {
			fim = Math.min(fim, ultimo);
			if (fim <= (ini ?? cap)) fim = null;
		}
		const citada = { livro, cap, ini, fim };
		const erro = erroEm(citada);
		// "Lucas 30" sem versículo pode ser outra coisa.
		if (erro && !ini && COMUNS.has(nome!)) continue;
		achadas.push({ citada, trecho, erro });
	}
	return achadas;
}

/** Onde o texto da pessoa cita a Bíblia: "Mateus 22:37" não é hora. */
export const trechosCitados = (texto: string) => achar(texto, 'mensagem').map((a) => a.trecho);

/** As passagens que o texto cita, na ordem e sem repetir, e a explicação das que não existem. */
export function passagensCitadas(texto: string): {
	achadas: Passagem[];
	inexistentes: string[];
} {
	const todas = achar(texto, 'resposta');
	const porNome = new Map(
		todas.filter((a) => !a.erro).map(({ citada }) => [nomeDe(citada), passagem(citada)])
	);
	return {
		achadas: [...porNome.values()],
		inexistentes: [...new Set(todas.flatMap((a) => a.erro ?? []))]
	};
}

// ---------------------------------------------------------------------------
// O que nem precisa de modelo
// ---------------------------------------------------------------------------

const PEDE_PARA_LER =
	/\b(?:o que (?:diz|esta escrito)|por favor|a|as|o|os|e|em|no|na|de|do|da|me|mim|eu|pra|para|quero|queria|vamos|pode|ler|leia|le|abrir|abre|abra|mandar|manda|mande|mostrar|mostra|mostre|ver|livro|texto|passagem|passagens|versiculos?|capitulos?|biblia|pf|pfv)\b/g;

const QUANTOS = new RegExp(
	'^\\s*quantos (?<oque>capitulos|versiculos) (?:tem|ha|existem|possui)(?: (?:o|a|em|no|na|livro|carta|evangelho|de|do|da|aos?))*' +
		`(?: capitulo (?<antes>\\d{1,3}) (?:de|do|da|em))? ${NUMERO}${NOME}(?: (?:capitulo )?(?<cap>\\d{1,3}))?\\s*\\??\\s*$`,
	'du'
);

type SobreBiblia = { texto: string; passagens: Passagem[] };

/**
 * "João 3:16", "quantos capítulos tem Romanos?" e a passagem que não existe: o app responde na hora.
 * `null` quando a mensagem pede mais do que isso.
 */
export function responderSobreBiblia(mensagem: string): SobreBiblia | null {
	const escrita = mensagem.normalize('NFC');
	const contagem = contar(escrita);
	if (contagem) return contagem;

	const comErro = achar(escrita, 'mensagem').find((a) => a.erro);
	if (comErro) return naoExiste(comErro);

	// "João 3 16": no celular, o espaço faz as vezes dos dois-pontos.
	const solta = escrita.replace(/(\d{1,3}) (\d{1,3})(?!\d)(?=\s*(?:$|[-–\d?.!]))/, '$1:$2');
	const achadas = achar(solta, 'solta');
	if (achadas.length === 0) return null;
	let resto = semAcento(solta);
	for (const { trecho } of [...achadas].reverse()) {
		resto = `${resto.slice(0, trecho[0])} ${resto.slice(trecho[1])}`;
	}
	if (resto.replace(PEDE_PARA_LER, '').replace(/[^\p{L}\d]+/gu, '')) return null;
	const errada = achadas.find((a) => a.erro);
	if (errada) return naoExiste(errada);
	const passagens = achadas.map((a) => passagem(a.citada));
	const qual = passagens.length === 1 ? passagens[0]!.nome : 'cada passagem';
	return { texto: `Toque para ler ${qual}. Se quiser uma explicação, é só pedir.`, passagens };
}

/** O capítulo, quando ele existe, é o mais perto do que a pessoa procura. */
function naoExiste({ citada: { livro, cap }, erro }: Achada): SobreBiblia {
	const existe = livro.versiculos[cap - 1] !== undefined;
	return { texto: erro!, passagens: existe ? [passagem(oCapitulo(livro, cap))] : [] };
}

function contar(escrita: string): SobreBiblia | null {
	const m = QUANTOS.exec(semAcento(escrita));
	if (!m) return null;
	const partes = m.groups as Partes;
	const livro = livroDe(partes, escrita.slice(...m.indices!.groups!.nome!));
	if (!livro) return null;
	if (partes.oque === 'capitulos') {
		return { texto: `${livro.nome} tem ${deCapitulos(livro.versiculos.length)}.`, passagens: [] };
	}
	const cap = partes.antes ?? partes.cap;
	if (!cap) return null;
	const capitulo = oCapitulo(livro, Number(cap));
	const erro = erroEm(capitulo);
	if (erro) return { texto: erro, passagens: [] };
	const artigo = livro.codigo === 'PSA' ? 'O ' : '';
	return {
		texto: `${artigo}${nomeDe(capitulo)} tem ${deVersiculos(livro.versiculos[Number(cap) - 1]!)}.`,
		passagens: [passagem(capitulo)]
	};
}
