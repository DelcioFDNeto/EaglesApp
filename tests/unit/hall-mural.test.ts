import { describe, expect, it } from 'vitest';
import {
	cronologia,
	emEras,
	primeiroAno,
	resumoDoMural,
	trechosNaRegua
} from '../../src/lib/hall/lideres/eras';
import {
	entradaDe,
	lerPeriodos,
	linhaVazia,
	paraLinhas
} from '../../src/lib/hall/lideres/formulario';
import type { PeriodoLider } from '../../src/lib/shared/hall/lideres';
import type { LiderApi } from '../../src/lib/shared/hall/tipos';

const HOJE = new Date('2026-12-25T15:00:00Z');

const anos = (inicio: number, fim: number | null): PeriodoLider => ({
	inicio: { ano: inicio, mes: null },
	fim: fim === null ? null : { ano: fim, mes: null }
});
const lider = (nome: string, ...periodos: PeriodoLider[]): LiderApi => ({
	chave: nome,
	nome,
	fotoUrl: null,
	frase: null,
	legado: null,
	periodos,
	edicao: null
});

const ANA = lider('Ana', anos(2023, null));
const BIA = lider('Bia', anos(2025, null), anos(2010, 2012));
const CAIO = lider('Caio', anos(2019, 2021));
const DORA = lider('Dora', anos(2019, 2021));
const EVA = lider('Eva', anos(2016, 2021));
const MURAL = [ANA, BIA, CAIO, DORA, EVA];

describe('as eras do mural', () => {
	it('quem liderou no mesmo período fica junto; quem lidera hoje não entra', () => {
		expect(emEras(MURAL).map((e) => [e.texto, ...e.lideres.map((l) => l.nome)])).toEqual([
			['2019 a 2021', 'Caio', 'Dora'],
			['2016 a 2021', 'Eva']
		]);
	});

	it('percorrer a história vai do começo até hoje', () => {
		expect(cronologia(MURAL).map((l) => l.nome)).toEqual(['Eva', 'Dora', 'Caio', 'Ana', 'Bia']);
	});

	it('o resumo diz quantos são e desde quando', () => {
		expect(resumoDoMural(MURAL)).toBe('5 líderes desde 2010');
		expect(resumoDoMural([ANA])).toBe('1 líder desde 2023');
	});
});

describe('a régua dos anos', () => {
	// De janeiro de 2016 a dezembro de 2026 são 132 meses.
	const trechos = (...periodos: PeriodoLider[]) =>
		trechosNaRegua(periodos, 2016, HOJE).map((t) => [
			Math.round(t.inicio * 132),
			Math.round(t.largura * 132)
		]);

	it('começa no primeiro ano de liderança do mural', () => {
		expect(primeiroAno(MURAL)).toBe(2010);
	});

	it('cada período ocupa o seu pedaço, e quem lidera hoje vai até o fim', () => {
		expect(trechos(anos(2016, 2017), { inicio: { ano: 2026, mes: 7 }, fim: null })).toEqual([
			[0, 24],
			[126, 6]
		]);
	});

	it('quem ainda vai começar aparece no fim, com um mês', () => {
		expect(trechos({ inicio: { ano: 2027, mes: 2 }, fim: null })).toEqual([[131, 1]]);
	});

	it('uma história que começa este ano não divide por zero', () => {
		const janeiro = new Date('2026-01-15T15:00:00Z');
		expect(trechosNaRegua([anos(2026, null)], 2026, janeiro)).toEqual([{ inicio: 0, largura: 1 }]);
	});
});

describe('os períodos no formulário', () => {
	const linha = (inicioMes: string, inicioAno: string, fimMes: string, fimAno: string) => ({
		...linhaVazia(),
		inicioMes,
		inicioAno,
		fimMes,
		fimAno
	});

	it('vai e volta sem mudar', () => {
		const periodos: PeriodoLider[] = [
			anos(2015, 2017),
			{ inicio: { ano: 2018, mes: 3 }, fim: { ano: 2019, mes: 12 } }
		];
		expect(lerPeriodos(paraLinhas(periodos), HOJE)).toEqual({ ok: true, periodos });
	});

	it('linha em branco não conta', () => {
		expect(lerPeriodos([linhaVazia(), linha('', '2015', '', '2017')], HOJE)).toEqual({
			ok: true,
			periodos: [anos(2015, 2017)]
		});
	});

	it('diz o que falta ou está errado, e em qual linha', () => {
		const erro = (l: ReturnType<typeof linha>) => {
			const lido = lerPeriodos([linha('', '2010', '', '2011'), l], HOJE);
			expect(lido).toMatchObject({ ok: false, linha: 1 });
			return lido.ok ? '' : lido.erro;
		};
		expect(erro(linha('3', '', '', '2017'))).toBe('Falta o ano em que começou.');
		expect(erro(linha('', '2015', '', ''))).toBe('Falta o ano em que terminou.');
		expect(erro(linha('', '20', '', '2017'))).toBe('O começo tem um ano inválido.');
		expect(erro(linha('', '2017', '', '2015'))).toBe('O fim vem antes do começo.');
		expect(erro(linha('', '2017', '', '2027'))).toBe('O fim não pode ser no futuro.');
	});
});

describe('o que vai para a API', () => {
	const edicao = {
		id: 'r1',
		pessoaId: 'p1',
		fotoId: 'f1',
		temMandato: true,
		periodos: [anos(2010, 2012)]
	};
	const retrato: LiderApi = {
		...lider('Bia', anos(2025, null), anos(2010, 2012)),
		frase: 'Uma frase.',
		legado: 'Uma história.',
		edicao
	};

	it('esconder manda o resto como está, e só os períodos lançados à mão', () => {
		expect(entradaDe(retrato, { oculto: true })).toEqual({
			pessoaId: 'p1',
			nome: null,
			fotoId: 'f1',
			frase: 'Uma frase.',
			legado: 'Uma história.',
			oculto: true,
			periodos: [anos(2010, 2012)]
		});
	});

	it('de quem não tem cadastro vai o nome', () => {
		const semCadastro = { ...retrato, edicao: { ...edicao, pessoaId: null } };
		expect(entradaDe(semCadastro)).toMatchObject({ pessoaId: null, nome: 'Bia', oculto: false });
	});
});
