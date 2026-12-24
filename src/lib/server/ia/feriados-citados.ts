/**
 * Os feriados como se fala deles: "Sexta-feira Santa", "dia do trabalhador", "réveillon". As datas
 * são as do calendário do app (`$shared/feriados`), mais o domingo de Páscoa.
 */
import {
	descreverFeriado,
	domingoDePascoa,
	feriadosDoAno,
	proximoFeriado,
	type Feriado
} from '$shared/feriados';

/** `texto`: o nome com o tipo, "Natal, feriado nacional". A Páscoa é domingo, e não feriado. */
export type Data = { dia: string; nome: string; texto: string; tipo?: Feriado['tipo'] };

const PASCOA = 'Páscoa';

/** Como se escreve na frase normalizada, e os nomes no calendário. O mais longo vem antes. */
const PELO_NOME: ReadonlyArray<readonly [escrita: string, nomes: readonly string[]]> = [
	['vespera d[eo] natal', ['Véspera do Natal']],
	['vespera d[eo] ano novo|reveillon|virada do ano', ['Véspera do Ano Novo']],
	['(?:dia de )?natal', ['Natal']],
	['ano novo', ['Confraternização Universal']],
	['carnaval', ['Carnaval']],
	['quarta(?: feira)? de cinzas', ['Quarta-feira de Cinzas']],
	['sexta(?: feira)? (?:santa|da paixao)|paixao de cristo', ['Paixão de Cristo']],
	['(?:domingo de )?pascoa', [PASCOA, 'Paixão de Cristo']],
	['(?:dia de )?tiradentes', ['Tiradentes']],
	['dia (?:mundial )?do trabalh(?:o|ador)', ['Dia Mundial do Trabalho']],
	['corpus christi', ['Corpus Christi']],
	['(?:dia da )?independencia', ['Independência do Brasil']],
	['(?:dia de )?nossa senhora aparecida', ['Nossa Senhora Aparecida']],
	['(?:dia de )?finados', ['Finados']],
	['proclamacao da republica', ['Proclamação da República']],
	[
		'(?:dia da )?consciencia negra|(?:dia de )?zumbi',
		['Dia Nacional de Zumbi e da Consciência Negra']
	],
	['(?:dia )?do servidor(?: publico)?', ['Dia do Servidor Público']]
];

export const NOME_DE_FERIADO = PELO_NOME.map(([escrita]) => escrita).join('|');

const datas = (ano: number): Data[] =>
	feriadosDoAno(ano).map((f) => ({
		dia: f.dia,
		nome: f.nome,
		tipo: f.tipo,
		texto: descreverFeriado(f)
	}));

/** As datas dos anos, em ordem: todas ou só as de um tipo. */
export const datasDosAnos = (de: number, ate: number, tipo?: Feriado['tipo']): Data[] =>
	Array.from({ length: Math.max(0, ate - de + 1) }, (_, i) => datas(de + i))
		.flat()
		.filter((d) => !tipo || d.tipo === tipo);

/** As de um feriado citado, naquele ano: a Páscoa traz a sexta-feira, e o Carnaval, os dois dias. */
export function datasDoNome(citado: string, ano: number): Data[] {
	const nomes = PELO_NOME.find(([escrita]) => new RegExp(`^(?:${escrita})$`).test(citado))?.[1];
	const doAno: Data[] = [{ dia: domingoDePascoa(ano), nome: PASCOA, texto: PASCOA }, ...datas(ano)];
	return (nomes ?? []).flatMap((nome) => doAno.filter((d) => d.nome === nome));
}

/**
 * A vez de um feriado citado que está mais perto: a que vem, ou a que passou. Hoje conta nos dois
 * sentidos. Vazia quando o app não tem o feriado naquele ano.
 */
export function vezDoNome(citado: string, hoje: string, passado: boolean): Data[] {
	const ano = Number(hoje.slice(0, 4));
	for (const a of passado ? [ano, ano - 1] : [ano, ano + 1]) {
		const vez = datasDoNome(citado, a);
		if (vez.some((d) => (passado ? d.dia <= hoje : d.dia >= hoje))) return vez;
	}
	return [];
}

/** O feriado nacional de que se fala sem dizer qual: o próximo, ou o último que passou. */
export function feriadoMaisPerto(hoje: string, passado: boolean): Feriado {
	const ano = Number(hoje.slice(0, 4));
	const ultimos = [...feriadosDoAno(ano - 1), ...feriadosDoAno(ano)].filter(
		(f) => f.tipo === 'nacional' && f.dia <= hoje
	);
	return passado ? ultimos.at(-1)! : proximoFeriado(hoje)!;
}
