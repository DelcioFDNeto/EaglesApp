import { describe, expect, it } from 'vitest';
import {
	diaDe,
	ehMes,
	limitesDoMes,
	mesDe,
	mesesDoAno,
	mesesEntre,
	rotuloMes,
	rotuloMesCurto,
	somarMeses
} from '../../src/lib/shared/financeiro/meses';

describe('meses no fuso de Brasília', () => {
	it('22h de 31 de dezembro em Brasília ainda é dezembro', () => {
		expect(mesDe(new Date('2027-01-01T01:00:00Z'))).toBe('2026-12');
	});
	it('meia-noite de 1º de dezembro em Brasília já é dezembro', () => {
		expect(mesDe(new Date('2026-12-01T03:00:00Z'))).toBe('2026-12');
	});
	it('soma e subtrai meses atravessando o ano', () => {
		expect(somarMeses('2026-11', 2)).toBe('2027-01');
		expect(somarMeses('2026-01', -1)).toBe('2025-12');
	});
	it('lista os meses de um intervalo, inclusive', () => {
		expect(mesesEntre('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
		expect(mesesEntre('2026-12', '2026-11')).toEqual([]);
		expect(mesesDoAno(2027)).toHaveLength(12);
		expect(mesesDoAno(2027)[0]).toBe('2027-01');
	});
	it('escreve o mês por extenso e curto', () => {
		expect(rotuloMes('2026-12')).toBe('dezembro/2026');
		expect(rotuloMesCurto('2026-03')).toBe('mar/26');
	});
	it('limites do mês começam à meia-noite de Brasília', () => {
		const { inicio, fim } = limitesDoMes('2026-12');
		expect(inicio.toISOString()).toBe('2026-12-01T03:00:00.000Z');
		expect(fim.toISOString()).toBe('2027-01-01T03:00:00.000Z');
	});
	it('reconhece só AAAA-MM válido', () => {
		expect(ehMes('2026-01')).toBe(true);
		expect(ehMes('2026-13')).toBe(false);
		expect(ehMes('2026-1')).toBe(false);
		expect(ehMes(202601)).toBe(false);
	});
});

describe('dia no fuso de Brasília', () => {
	it('22h de 4 de dezembro em Brasília ainda é dia 4', () => {
		expect(diaDe(new Date('2026-12-05T01:00:00.000Z'))).toBe('2026-12-04');
	});
	it('meia-noite em Brasília já é o dia seguinte', () => {
		expect(diaDe(new Date('2026-12-05T03:00:00.000Z'))).toBe('2026-12-05');
	});
});
