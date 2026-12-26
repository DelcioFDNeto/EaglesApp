import { describe, expect, it } from 'vitest';
import { contagemDoEncontro, emAndamento, jaTerminou } from '../../src/lib/inicio/contagem';

const PG = '2026-12-24T19:30:00.000Z';
const FIM = '2026-12-24T22:30:00.000Z';
const as = (hora: string, dia = '2026-12-24') => new Date(`${dia}T${hora}:00.000Z`);

describe('o encontro que está acontecendo', () => {
	it('começou e ainda não terminou', () => {
		expect(emAndamento(PG, FIM, as('19:29'))).toBe(false);
		expect(emAndamento(PG, FIM, as('19:30'))).toBe(true);
		expect(emAndamento(PG, FIM, as('22:30'))).toBe(true);
		expect(emAndamento(PG, FIM, as('22:31'))).toBe(false);
	});

	it('com a API antiga, que não diz quando termina, valem as duas primeiras horas', () => {
		expect(emAndamento(PG, undefined, as('21:30'))).toBe(true);
		expect(emAndamento(PG, undefined, as('21:31'))).toBe(false);
	});

	it('data que não se lê não está acontecendo', () => {
		expect(emAndamento('qualquer', undefined, as('19:30'))).toBe(false);
	});
});

describe('o encontro que já terminou', () => {
	it('é o que passou do fim', () => {
		expect(jaTerminou(PG, FIM, as('19:00'))).toBe(false);
		expect(jaTerminou(PG, FIM, as('22:30'))).toBe(false);
		expect(jaTerminou(PG, FIM, as('22:31'))).toBe(true);
		expect(jaTerminou(PG, undefined, as('21:31'))).toBe(true);
	});

	it('data que não se lê não terminou', () => {
		expect(jaTerminou('qualquer', undefined, as('19:30'))).toBe(false);
	});
});

describe('selo do próximo encontro', () => {
	it('diz "Agora" de meia hora antes até o fim', () => {
		expect(contagemDoEncontro(PG, FIM, as('18:59'))).toBe('Hoje');
		expect(contagemDoEncontro(PG, FIM, as('19:00'))).toBe('Agora');
		expect(contagemDoEncontro(PG, FIM, as('19:35'))).toBe('Agora');
		expect(contagemDoEncontro(PG, FIM, as('22:30'))).toBe('Agora');
		expect(contagemDoEncontro(PG, FIM, as('22:31'))).toBe('Hoje');
	});

	it('o retiro continua "Agora" no segundo dia', () => {
		const domingo = '2026-12-27T17:00:00.000Z';
		expect(contagemDoEncontro(PG, domingo, as('10:00', '2026-12-26'))).toBe('Agora');
	});

	it('conta os dias que faltam', () => {
		expect(contagemDoEncontro(PG, FIM, as('23:00', '2026-12-23'))).toBe('Amanhã');
		expect(contagemDoEncontro(PG, FIM, as('08:00', '2026-12-20'))).toBe('Em 4 dias');
		expect(contagemDoEncontro(PG, FIM, as('08:00', '2026-12-01'))).toBeNull();
	});

	it('o que já passou, na cópia guardada no aparelho, não ganha selo', () => {
		expect(contagemDoEncontro(PG, FIM, as('08:00', '2026-12-26'))).toBeNull();
		expect(contagemDoEncontro('qualquer', undefined, as('08:00'))).toBeNull();
	});
});
