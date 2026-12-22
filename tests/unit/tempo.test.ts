import { describe, expect, it } from 'vitest';
import { haQuantosDias } from '../../src/lib/shared/tempo';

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
