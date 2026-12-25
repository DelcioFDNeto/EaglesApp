import { describe, expect, it } from 'vitest';
import {
	juntarPeriodos,
	naOrdemDoMural,
	periodosDosMandatos,
	problemaDoPeriodo,
	textoDoPeriodo,
	type PeriodoLider,
	type Quando
} from '../../src/lib/shared/hall/lideres';

const HOJE = new Date('2026-12-25T15:00:00Z');

/** '2021' ou '2021-03' */
const quando = (texto: string): Quando => {
	const [ano, mes] = texto.split('-').map(Number);
	return { ano: ano!, mes: mes ?? null };
};
const periodo = (inicio: string, fim: string | null): PeriodoLider => ({
	inicio: quando(inicio),
	fim: fim === null ? null : quando(fim)
});

describe('o texto de um período de liderança', () => {
	it.each([
		['2019', '2021', '2019 a 2021', '2019 a 2021'],
		['2019', '2019', '2019', '2019'],
		['2019', null, '2019 a hoje', '2019 até hoje'],
		['2021-03', '2022-12', 'mar. de 2021 a dez. de 2022', 'março de 2021 a dezembro de 2022'],
		['2021-03', '2021-12', 'mar. a dez. de 2021', 'março a dezembro de 2021'],
		['2021-05', '2021-05', 'maio de 2021', 'maio de 2021'],
		['2023-01', null, 'jan. de 2023 a hoje', 'janeiro de 2023 até hoje'],
		['2019', '2021-06', '2019 a jun. de 2021', '2019 a junho de 2021'],
		// O mês de um lado só, no mesmo ano, não diz quanto durou: fica o ano.
		['2021-03', '2021', '2021', '2021'],
		// Nomeado para o próximo ciclo.
		['2027-02', null, 'a partir de fev. de 2027', 'a partir de fevereiro de 2027']
	])('%s a %s', (inicio, fim, curto, extenso) => {
		expect(textoDoPeriodo(periodo(inicio, fim), { agora: HOJE })).toBe(curto);
		expect(textoDoPeriodo(periodo(inicio, fim), { agora: HOJE, extenso: true })).toBe(extenso);
	});
});

describe('períodos que se encostam', () => {
	const juntos = (...lista: [string, string | null][]) =>
		juntarPeriodos(lista.map(([i, f]) => periodo(i, f))).map((p) =>
			textoDoPeriodo(p, { agora: HOJE })
		);

	it('viram um só, e o mais recente vem primeiro', () => {
		expect(juntos(['2021-01', '2022-12'], ['2023-01', null])).toEqual(['jan. de 2021 a hoje']);
		expect(juntos(['2015', '2017'], ['2021', '2023'])).toEqual(['2021 a 2023', '2015 a 2017']);
		// Lançado fora de ordem.
		expect(juntos(['2021', '2023'], ['2019', '2021'])).toEqual(['2019 a 2023']);
	});

	it('com um mês de intervalo não se juntam; de um mês para o outro, sim', () => {
		expect(juntos(['2020-01', '2020-06'], ['2020-08', '2020-12'])).toEqual([
			'ago. a dez. de 2020',
			'jan. a jun. de 2020'
		]);
		expect(juntos(['2020-01', '2020-06'], ['2020-07', '2020-12'])).toEqual(['jan. a dez. de 2020']);
	});

	it('o que cabe dentro de outro não muda o outro', () => {
		expect(juntos(['2018', '2024'], ['2020-03', '2021-06'])).toEqual(['2018 a 2024']);
		expect(juntos(['2018', null], ['2020', '2021'])).toEqual(['2018 a hoje']);
	});

	it('o ano à mão emenda no mandato do app, e o mês conhecido fica', () => {
		expect(juntos(['2020', '2024'], ['2025-01', null])).toEqual(['2020 a hoje']);
		expect(juntos(['2025', '2025'], ['2025-01', null])).toEqual(['jan. de 2025 a hoje']);
		expect(juntos(['2020-02', '2022'], ['2022-12', '2022-12'])).toEqual([
			'fev. de 2020 a dez. de 2022'
		]);
	});

	it('não mexe na lista recebida', () => {
		const lista = [periodo('2021', '2023'), periodo('2019', '2021')];
		juntarPeriodos(lista);
		expect(lista).toEqual([periodo('2021', '2023'), periodo('2019', '2021')]);
	});
});

describe('do mandato ao período', () => {
	const doMural = (...lista: Parameters<typeof periodosDosMandatos>[0]) =>
		juntarPeriodos(periodosDosMandatos(lista)).map((p) => textoDoPeriodo(p, { agora: HOJE }));

	it('mandato aberto vai até hoje, mesmo vencido', () => {
		expect(doMural({ inicio: '2023-01-10', encerradoEm: null, renovado: false })).toEqual([
			'jan. de 2023 a hoje'
		]);
	});

	it('mandato encerrado vai até o dia em que terminou de fato', () => {
		expect(doMural({ inicio: '2021-03-01', encerradoEm: '2022-08-15', renovado: false })).toEqual([
			'mar. de 2021 a ago. de 2022'
		]);
	});

	it('renovação emenda, mesmo feita meses antes do fim', () => {
		expect(
			doMural(
				{ inicio: '2025-01-10', encerradoEm: null, renovado: false },
				{ inicio: '2023-01-10', encerradoEm: '2024-10-20', renovado: true }
			)
		).toEqual(['jan. de 2023 a hoje']);
	});

	it('quem saiu e voltou tem dois períodos', () => {
		expect(
			doMural(
				{ inicio: '2019-01-10', encerradoEm: '2020-12-01', renovado: false },
				{ inicio: '2025-02-01', encerradoEm: null, renovado: false }
			)
		).toEqual(['fev. de 2025 a hoje', 'jan. de 2019 a dez. de 2020']);
	});

	it('encerrado antes de o ciclo começar conta o mês em que terminou', () => {
		expect(doMural({ inicio: '2027-02-01', encerradoEm: '2026-12-20', renovado: false })).toEqual([
			'dez. de 2026'
		]);
	});
});

describe('o que impede guardar um período', () => {
	const problema = (inicio: string, fim: string) =>
		problemaDoPeriodo({ inicio: quando(inicio), fim: quando(fim) }, HOJE);

	it('aceita anos, meses e o ano de hoje', () => {
		expect(problema('2015', '2017')).toBeNull();
		expect(problema('2015-03', '2015-03')).toBeNull();
		expect(problema('2026-01', '2026-12')).toBeNull();
		expect(problema('2026-05', '2026')).toBeNull();
	});

	it('recusa o que não faz sentido, e diz o quê', () => {
		expect(problema('1989', '1995')).toBe('O começo tem um ano inválido.');
		expect(problema('2010', '2027')).toBe('O fim não pode ser no futuro.');
		expect(problema('2027', '2027')).toBe('O começo não pode ser no futuro.');
		expect(problema('2021', '2019')).toBe('O fim vem antes do começo.');
		expect(problema('2021-05', '2021-03')).toBe('O fim vem antes do começo.');
		expect(problema('2021-13', '2022')).toBe('O começo tem um mês inválido.');
	});
});

describe('a ordem do mural', () => {
	it('quem lidera hoje vem antes, do mais antigo no cargo; depois, do mais recente ao mais antigo', () => {
		const lider = (nome: string, ...periodos: [string, string | null][]) => ({
			nome,
			periodos: juntarPeriodos(periodos.map(([i, f]) => periodo(i, f)))
		});
		const ordem = naOrdemDoMural([
			lider('Antiga', ['2010', '2012']),
			lider('Nova', ['2026-02', null]),
			lider('Bia', ['2019', '2021']),
			lider('Zeca', ['2022', '2024']),
			lider('Veterana', ['2012', '2014'], ['2024-05', null]),
			lider('Ana', ['2019', '2021']),
			lider('Entrou depois', ['2020', '2021'])
		]);
		expect(ordem.map((l) => l.nome)).toEqual([
			'Veterana',
			'Nova',
			'Zeca',
			'Entrou depois',
			'Ana',
			'Bia',
			'Antiga'
		]);
	});
});
