import { describe, expect, it } from 'vitest';
import {
	diasAte,
	doDia,
	nomeCurto,
	outroMes,
	proximaFesta,
	quandoSera,
	semanasDoMes
} from '../../src/lib/aniversariantes/mes';
import {
	contagem,
	lerMes,
	parabens,
	porSubgrupo,
	primeiraVezHoje,
	tituloDaFesta
} from '../../src/lib/aniversariantes/festa';
import type { Aniversariante } from '../../src/lib/aniversariantes/tipos';
import { diaDaFesta } from '../../src/lib/shared/aniversario';

const HOJE = { ano: 2026, mes: 12, dia: 25 };

const pessoa = (nome: string, dia: number, mes = 12): Aniversariante => ({
	id: nome,
	nome,
	apelido: null,
	idade: null,
	dia,
	mes,
	fotoUrl: null,
	grupo: null,
	podeAbrirPerfil: false,
	contato: null
});

describe('o dia da festa', () => {
	it('quem nasceu em 29 de fevereiro comemora no dia 28 em ano comum', () => {
		expect(diaDaFesta(29, 2, 2026)).toBe(28);
		expect(diaDaFesta(29, 2, 2028)).toBe(29);
		expect(diaDaFesta(29, 2, 2100)).toBe(28);
		expect(diaDaFesta(28, 2, 2026)).toBe(28);
		expect(diaDaFesta(31, 1, 2026)).toBe(31);
	});
});

describe('o calendário do mês', () => {
	it('começa no domingo e fecha as semanas', () => {
		// 1º de dezembro de 2026 é uma terça.
		const semanas = semanasDoMes(2026, 12);
		expect(semanas[0]).toEqual([null, null, 1, 2, 3, 4, 5]);
		expect(semanas.at(-1)).toEqual([27, 28, 29, 30, 31, null, null]);
		expect(semanas.every((s) => s.length === 7)).toBe(true);
	});

	it('fevereiro de 28 dias que começa no domingo tem quatro semanas', () => {
		expect(semanasDoMes(2026, 2)).toHaveLength(4);
	});

	it('junta quem faz aniversário no mesmo dia, já com o dia da festa', () => {
		const lista = [pessoa('Fulano', 28, 2), pessoa('Beltrana', 29, 2), pessoa('Ciclano', 3, 2)];
		expect(doDia(lista, 2026, 28).map((a) => a.nome)).toEqual(['Fulano', 'Beltrana']);
		expect(doDia(lista, 2028, 28).map((a) => a.nome)).toEqual(['Fulano']);
	});

	it('anda de mês e vira o ano', () => {
		expect(outroMes({ ano: 2026, mes: 12 }, 1)).toEqual({ ano: 2027, mes: 1 });
		expect(outroMes({ ano: 2026, mes: 1 }, -1)).toEqual({ ano: 2025, mes: 12 });
	});
});

describe('quanto falta', () => {
	it('conta os dias, com o passado negativo', () => {
		expect(diasAte(pessoa('A', 25), 2026, HOJE)).toBe(0);
		expect(diasAte(pessoa('A', 28), 2026, HOJE)).toBe(3);
		expect(diasAte(pessoa('A', 1), 2026, HOJE)).toBe(-24);
		expect(diasAte(pessoa('A', 2, 1), 2027, HOJE)).toBe(8);
	});

	it('fala como gente', () => {
		expect([0, 1, 2, 9, -1].map(quandoSera)).toEqual([
			'hoje',
			'amanhã',
			'em 2 dias',
			'em 9 dias',
			''
		]);
	});

	it('a próxima festa junta quem faz no mesmo dia e pula hoje', () => {
		const lista = [pessoa('Hoje', 25), pessoa('B', 30), pessoa('A', 28), pessoa('C', 28)];
		expect(proximaFesta(lista, 2026, HOJE)).toEqual({ dias: 3, quem: [lista[2], lista[3]] });
		expect(proximaFesta([pessoa('Hoje', 25), pessoa('Já foi', 3)], 2026, HOJE)).toBeNull();
	});
});

describe('como chamar', () => {
	it('pelo apelido ou pelo primeiro nome', () => {
		expect(nomeCurto(pessoa('Fulano de Tal', 1))).toBe('Fulano');
		expect(nomeCurto({ ...pessoa('Fulano de Tal', 1), apelido: 'Fula' })).toBe('Fula');
	});
});

describe('o que a tela diz', () => {
	const fulano = pessoa('Fulano de Tal', 25);
	const beltrana = { ...pessoa('Beltrana Prado', 25), apelido: 'Bel' };
	const ciclano = pessoa('Ciclano Souza', 25);

	it('de quem é o dia, e quando é o de quem está olhando', () => {
		expect(tituloDaFesta([fulano], null)).toBe('Hoje é o dia de Fulano');
		expect(tituloDaFesta([fulano, beltrana, ciclano], 'outra')).toBe(
			'Hoje é o dia de Fulano, Bel e Ciclano'
		);
		expect(tituloDaFesta([fulano], fulano.id)).toBe('Hoje é o seu dia, Fulano!');
		expect(tituloDaFesta([fulano, beltrana], fulano.id)).toBe('Hoje é o seu dia e o de Bel');
	});

	it('os parabéns prontos para o WhatsApp', () => {
		expect(parabens([beltrana])).toBe('Feliz aniversário, Bel! Muitas felicidades neste novo ano.');
		expect(parabens([fulano, beltrana])).toMatch(/^Feliz aniversário, Fulano e Bel!/);
	});

	it('quanto falta para o próximo', () => {
		expect(contagem({ dias: 1, quem: [fulano] })).toBe('Amanhã é o aniversário de Fulano');
		expect(contagem({ dias: 3, quem: [fulano, beltrana] })).toBe(
			'Faltam 3 dias para o aniversário de Fulano e Bel'
		);
	});

	it('os subgrupos na ordem do mês, com quem não tem subgrupo no fim', () => {
		const lista = [
			pessoa('A', 1),
			{ ...pessoa('B', 2), grupo: 'Água' },
			{ ...pessoa('C', 3), grupo: 'Fogo' },
			{ ...pessoa('D', 4), grupo: 'Água' }
		];
		expect(porSubgrupo(lista).map((g) => [g.nome, g.pessoas.map((a) => a.nome)])).toEqual([
			['Água', ['B', 'D']],
			['Fogo', ['C']],
			['Sem subgrupo', ['A']]
		]);
	});
});

describe('o mês do endereço', () => {
	const ler = (busca: string) => lerMes(new URLSearchParams(busca), HOJE);

	it('vale o do endereço; o que não existe volta para hoje', () => {
		expect(ler('mes=2&ano=2027')).toEqual({ ano: 2027, mes: 2 });
		expect(ler('mes=3')).toEqual({ ano: 2026, mes: 3 });
		for (const busca of ['', 'mes=13', 'mes=0&ano=2027', 'mes=abril', 'mes=2.5']) {
			expect(ler(busca), busca).toEqual({ ano: 2026, mes: 12 });
		}
		expect(ler('mes=2&ano=99')).toEqual({ ano: 2026, mes: 2 });
	});
});

describe('a abertura da festa', () => {
	it('roda uma vez por dia em cada aparelho', () => {
		const dados = new Map<string, string>();
		const guarda = {
			getItem: (c: string) => dados.get(c) ?? null,
			setItem: (c: string, v: string) => void dados.set(c, v)
		};
		expect(primeiraVezHoje(guarda, HOJE)).toBe(true);
		expect(primeiraVezHoje(guarda, HOJE)).toBe(false);
		expect(primeiraVezHoje(guarda, { ...HOJE, dia: 26 })).toBe(true);
	});

	it('com a memória do aparelho bloqueada, roda sempre e não quebra', () => {
		const bloqueada = {
			getItem: () => {
				throw new Error('bloqueada');
			},
			setItem: () => {}
		};
		expect(primeiraVezHoje(bloqueada, HOJE)).toBe(true);
	});
});
