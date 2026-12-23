import { describe, expect, it } from 'vitest';
import { haQuantosDias, ultimoUso } from '../../src/lib/shared/tempo';

describe('há quantos dias', () => {
	// Uma terça-feira, às 9h da manhã, no fuso de quem olha a tela.
	const agora = new Date(2026, 11, 22, 9, 0);

	it.each([
		['hoje cedo', new Date(2026, 11, 22, 0, 5), 'hoje'],
		['ontem à noite, há menos de 24 horas', new Date(2026, 11, 21, 22, 30), 'ontem'],
		['anteontem', new Date(2026, 11, 20, 23, 59), 'há 2 dias'],
		['no limite da limpeza', new Date(2026, 8, 23, 12, 0), 'há 90 dias'],
		['relógio do aparelho atrasado', new Date(2026, 11, 23, 1, 0), 'hoje']
	])('%s', (_caso, quando, texto) => {
		expect(haQuantosDias(quando, agora)).toBe(texto);
		expect(haQuantosDias(quando.toISOString(), agora)).toBe(texto);
	});
});

describe('último uso', () => {
	const agora = new Date(2026, 11, 22, 9, 0);

	it.each([
		['agora mesmo: só se sabe o dia, e não a hora', new Date(2026, 11, 22, 8, 59), 'hoje'],
		['ontem à noite', new Date(2026, 11, 21, 22, 30), 'ontem'],
		['quase um mês', new Date(2026, 10, 23, 12, 0), 'há 29 dias'],
		['bem mais que isso', new Date(2026, 8, 23, 12, 0), 'há 3 meses']
	])('%s', (_caso, quando, texto) => {
		expect(ultimoUso(quando.toISOString(), agora)).toBe(texto);
	});

	it('sem data, nada', () => {
		expect(ultimoUso(null, agora)).toBeNull();
		expect(ultimoUso(undefined, agora)).toBeNull();
	});
});
