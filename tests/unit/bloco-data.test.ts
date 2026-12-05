/**
 * A data em bloco do ingresso (QUA / 09 / DEZ). Calculada no fuso do aparelho,
 * como o resto das datas do app: um encontro às 23h30 não pode virar o dia
 * seguinte por conta de UTC.
 */
import { describe, expect, it } from 'vitest';
import { partesDaData } from '../../src/lib/ui/bloco-data';

const SP = 'America/Sao_Paulo';

describe('partesDaData', () => {
	it('quarta, 9 de dezembro', () => {
		expect(partesDaData('2026-12-09T22:30:00.000Z', SP)).toEqual({
			semana: 'QUA',
			dia: '09',
			mes: 'DEZ'
		});
	});

	it('23h30 ainda é dia 9 no fuso do encontro', () => {
		expect(partesDaData('2026-12-10T02:30:00.000Z', SP)).toEqual({
			semana: 'QUA',
			dia: '09',
			mes: 'DEZ'
		});
	});

	it('segunda, 1º de março', () => {
		expect(partesDaData('2027-03-01T13:00:00.000Z', SP)).toEqual({
			semana: 'SEG',
			dia: '01',
			mes: 'MAR'
		});
	});

	it('data inválida', () => {
		expect(partesDaData('não é data')).toBeNull();
	});
});
