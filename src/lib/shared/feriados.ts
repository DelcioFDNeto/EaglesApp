/**
 * Feriados nacionais e pontos facultativos do governo federal, de qualquer ano. Puro: o mesmo
 * cálculo serve ao calendário, aos formulários e ao servidor, e funciona sem internet.
 *
 * Os feriados são os das Leis 662/1949 (na redação da 10.607/2002), 6.802/1980 e 14.759/2023. Os
 * pontos facultativos saem todo ano numa portaria do Ministério da Gestão: os que se repetem são
 * calculados, e o que muda de um ano para o outro fica em `PORTARIAS`. As fontes estão em
 * docs/superpowers/specs/2026-12-24-feriados-e-acompanhamento-design.md.
 */

export type Feriado = {
	/** AAAA-MM-DD. */
	dia: string;
	nome: string;
	tipo: 'nacional' | 'facultativo';
	/** Quando vale só parte do dia: "até as 14h". */
	horario?: string;
	/** Ponto facultativo de um ano cuja portaria ainda não está em `PORTARIAS`. */
	previsto?: true;
};

/**
 * O que cada portaria tem de próprio: o dia em que ficou o Dia do Servidor Público e os dias que
 * ela acrescentou. Saiu a portaria do ano, é uma linha a mais aqui.
 */
const PORTARIAS: Record<number, { servidor: string; aMais: string[] }> = {
	2025: { servidor: '10-27', aMais: ['05-02', '06-20'] },
	2026: { servidor: '10-30', aMais: ['04-20', '06-05'] }
};
const ANOS_COM_PORTARIA = Object.keys(PORTARIAS).map(Number);

/** A Lei 10.607, de 19/12/2002, deu à lista a forma de hoje. */
export const PRIMEIRO_ANO = 2003;

/** O primeiro ano com pontos facultativos conferidos; antes dele, só aparecem os feriados. */
export const PRIMEIRO_ANO_COM_FACULTATIVOS = Math.min(...ANOS_COM_PORTARIA);

const SEM_NOME = 'Ponto facultativo';

/** O domingo de Páscoa pelo cálculo de Meeus, Jones e Butcher para o calendário gregoriano. */
export function domingoDePascoa(ano: number): string {
	const a = ano % 19;
	const b = Math.floor(ano / 100);
	const c = ano % 100;
	const f = Math.floor((b + 8) / 25);
	const g = Math.floor((b - f + 1) / 3);
	const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const n = h + l - 7 * m + 114;
	return emTexto(Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1));
}

const emTexto = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Todos os do ano, em ordem de data. */
export function feriadosDoAno(ano: number): Feriado[] {
	if (!(ano >= PRIMEIRO_ANO && ano <= 9999)) return [];
	const pascoa = Date.parse(domingoDePascoa(ano));
	const daPascoa = (dias: number) => emTexto(pascoa + dias * 86_400_000).slice(5);
	const lista: Feriado[] = [];
	const nacional = (dia: string, nome: string) =>
		lista.push({ dia: `${ano}-${dia}`, nome, tipo: 'nacional' });

	nacional('01-01', 'Confraternização Universal');
	nacional(daPascoa(-2), 'Paixão de Cristo');
	nacional('04-21', 'Tiradentes');
	nacional('05-01', 'Dia Mundial do Trabalho');
	nacional('09-07', 'Independência do Brasil');
	nacional('10-12', 'Nossa Senhora Aparecida');
	nacional('11-02', 'Finados');
	nacional('11-15', 'Proclamação da República');
	if (ano >= 2024) nacional('11-20', 'Dia Nacional de Zumbi e da Consciência Negra');
	nacional('12-25', 'Natal');

	if (ano >= PRIMEIRO_ANO_COM_FACULTATIVOS) {
		const portaria = PORTARIAS[ano];
		const facultativo = (dia: string, nome: string, horario?: string) =>
			lista.push({
				dia: `${ano}-${dia}`,
				nome,
				tipo: 'facultativo',
				...(horario && { horario }),
				...(!portaria && { previsto: true as const })
			});

		facultativo(daPascoa(-48), 'Carnaval');
		facultativo(daPascoa(-47), 'Carnaval');
		facultativo(daPascoa(-46), 'Quarta-feira de Cinzas', 'até as 14h');
		facultativo(daPascoa(60), 'Corpus Christi');
		facultativo(portaria?.servidor ?? '10-28', 'Dia do Servidor Público');
		facultativo('12-24', 'Véspera do Natal', 'a partir das 13h');
		facultativo('12-31', 'Véspera do Ano Novo', 'a partir das 13h');
		for (const dia of portaria?.aMais ?? []) facultativo(dia, SEM_NOME);
	}

	return lista.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
}

/** Os de um dia (AAAA-MM-DD). Quase sempre um ou nenhum; em 2079, a Paixão cai em Tiradentes. */
export function feriadosDoDia(dia: string): Feriado[] {
	return feriadosDoAno(Number(dia.slice(0, 4))).filter((f) => f.dia === dia);
}

/** O primeiro feriado nacional a partir do dia, com ele incluído. */
export function proximoFeriado(dia: string): Feriado | undefined {
	const ano = Number(dia.slice(0, 4));
	return [...feriadosDoAno(ano), ...feriadosDoAno(ano + 1)].find(
		(f) => f.tipo === 'nacional' && f.dia >= dia
	);
}

/** "feriado nacional", "ponto facultativo até as 14h", "ponto facultativo previsto". */
export function tipoDoFeriado(f: Feriado): string {
	if (f.tipo === 'nacional') return 'feriado nacional';
	return ['ponto facultativo', f.previsto && 'previsto', f.horario].filter(Boolean).join(' ');
}

/** "Natal, feriado nacional". O dia que a portaria deixou sem nome é só "Ponto facultativo". */
export function descreverFeriado(f: Feriado): string {
	return f.nome === SEM_NOME ? SEM_NOME : `${f.nome}, ${tipoDoFeriado(f)}`;
}
