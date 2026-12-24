/**
 * Feriados nacionais e pontos facultativos. As listas de 2025 e 2026 são as das portarias do
 * Ministério da Gestão, com as mudanças feitas durante o ano (fontes no desenho de 24/12/2026).
 */
import { describe, expect, it } from 'vitest';
import {
	descreverFeriado,
	domingoDePascoa,
	feriadosDoAno,
	feriadosDoDia,
	proximoFeriado
} from '../../src/lib/shared/feriados';

const linhas = (ano: number) => feriadosDoAno(ano).map((f) => `${f.dia} ${descreverFeriado(f)}`);

describe('Páscoa', () => {
	it.each([
		[2000, '2000-04-23'],
		[2008, '2008-03-23'],
		[2011, '2011-04-24'],
		[2019, '2019-04-21'],
		[2024, '2024-03-31'],
		[2025, '2025-04-20'],
		[2026, '2026-04-05'],
		[2027, '2027-03-28'],
		[2028, '2028-04-16'],
		[2038, '2038-04-25']
	])('de %i', (ano, dia) => {
		expect(domingoDePascoa(ano)).toBe(dia);
	});
});

describe('feriados do ano', () => {
	it('2026 é a lista da portaria, com o Dia do Servidor em 30 de outubro', () => {
		expect(linhas(2026)).toEqual([
			'2026-01-01 Confraternização Universal, feriado nacional',
			'2026-02-16 Carnaval, ponto facultativo',
			'2026-02-17 Carnaval, ponto facultativo',
			'2026-02-18 Quarta-feira de Cinzas, ponto facultativo até as 14h',
			'2026-04-03 Paixão de Cristo, feriado nacional',
			'2026-04-20 Ponto facultativo',
			'2026-04-21 Tiradentes, feriado nacional',
			'2026-05-01 Dia Mundial do Trabalho, feriado nacional',
			'2026-06-04 Corpus Christi, ponto facultativo',
			'2026-06-05 Ponto facultativo',
			'2026-09-07 Independência do Brasil, feriado nacional',
			'2026-10-12 Nossa Senhora Aparecida, feriado nacional',
			'2026-10-30 Dia do Servidor Público, ponto facultativo',
			'2026-11-02 Finados, feriado nacional',
			'2026-11-15 Proclamação da República, feriado nacional',
			'2026-11-20 Dia Nacional de Zumbi e da Consciência Negra, feriado nacional',
			'2026-12-24 Véspera do Natal, ponto facultativo a partir das 13h',
			'2026-12-25 Natal, feriado nacional',
			'2026-12-31 Véspera do Ano Novo, ponto facultativo a partir das 13h'
		]);
	});

	it('2025 é a lista da portaria, com o que mudou durante o ano', () => {
		expect(linhas(2025).filter((l) => !l.endsWith('feriado nacional'))).toEqual([
			'2025-03-03 Carnaval, ponto facultativo',
			'2025-03-04 Carnaval, ponto facultativo',
			'2025-03-05 Quarta-feira de Cinzas, ponto facultativo até as 14h',
			'2025-05-02 Ponto facultativo',
			'2025-06-19 Corpus Christi, ponto facultativo',
			'2025-06-20 Ponto facultativo',
			'2025-10-27 Dia do Servidor Público, ponto facultativo',
			'2025-12-24 Véspera do Natal, ponto facultativo a partir das 13h',
			'2025-12-31 Véspera do Ano Novo, ponto facultativo a partir das 13h'
		]);
		expect(feriadosDoDia('2025-04-18')).toMatchObject([
			{ nome: 'Paixão de Cristo', tipo: 'nacional' }
		]);
	});

	it('sem a portaria do ano, os pontos facultativos são previstos, e os feriados não', () => {
		for (const ano of [2027, 2040]) {
			const lista = feriadosDoAno(ano);
			expect(lista.filter((f) => f.tipo === 'nacional').some((f) => f.previsto)).toBe(false);
			expect(lista.filter((f) => f.tipo === 'facultativo').every((f) => f.previsto)).toBe(true);
		}
		expect(linhas(2027).filter((l) => l.includes('previsto'))).toEqual([
			'2027-02-08 Carnaval, ponto facultativo previsto',
			'2027-02-09 Carnaval, ponto facultativo previsto',
			'2027-02-10 Quarta-feira de Cinzas, ponto facultativo previsto até as 14h',
			'2027-05-27 Corpus Christi, ponto facultativo previsto',
			'2027-10-28 Dia do Servidor Público, ponto facultativo previsto',
			'2027-12-24 Véspera do Natal, ponto facultativo previsto a partir das 13h',
			'2027-12-31 Véspera do Ano Novo, ponto facultativo previsto a partir das 13h'
		]);
	});

	it('antes de 2025, só os feriados nacionais, com a Consciência Negra desde 2024', () => {
		expect(feriadosDoAno(2024).every((f) => f.tipo === 'nacional')).toBe(true);
		expect(feriadosDoAno(2024)).toHaveLength(10);
		expect(feriadosDoAno(2023)).toHaveLength(9);
		expect(feriadosDoDia('2024-11-20')).toHaveLength(1);
		expect(feriadosDoDia('2023-11-20')).toHaveLength(0);
	});

	it('a lista de hoje vale desde a Lei 10.607, de 19/12/2002', () => {
		expect(feriadosDoAno(2003)).toHaveLength(9);
		expect(feriadosDoAno(2002)).toEqual([]);
		expect(feriadosDoAno(Number.NaN)).toEqual([]);
	});

	it('sai em ordem, sem pular quando dois caem no mesmo dia', () => {
		for (let ano = 2003; ano <= 2100; ano++) {
			const dias = feriadosDoAno(ano).map((f) => f.dia);
			expect(dias).toEqual([...dias].sort());
			expect(dias.every((d) => d.startsWith(`${ano}-`))).toBe(true);
		}
		// Em 2079 a Sexta-feira da Paixão cai em 21 de abril.
		expect(feriadosDoDia('2079-04-21').map((f) => f.nome)).toEqual([
			'Paixão de Cristo',
			'Tiradentes'
		]);
	});
});

describe('próximo feriado', () => {
	it.each([
		['o próprio dia conta', '2026-12-25', '2026-12-25'],
		['ponto facultativo não é feriado', '2026-12-24', '2026-12-25'],
		['passa para o ano seguinte', '2026-12-26', '2027-01-01']
	])('%s', (_caso, de, dia) => {
		expect(proximoFeriado(de)?.dia).toBe(dia);
	});
});
