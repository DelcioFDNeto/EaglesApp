import { describe, expect, it } from 'vitest';
import { comparecimento } from '../../src/lib/eventos/comparecimento';

describe('comparecimento da chamada', () => {
	it('é a parte de quem confirmou que veio', () => {
		expect(comparecimento({ totalInscritos: 10, taxaPresenca: 70 })).toBe('70%');
		expect(comparecimento({ totalInscritos: 4, taxaPresenca: 0 })).toBe('0%');
	});

	it('sem ninguém confirmado no app, não há com o que comparar', () => {
		expect(comparecimento({ totalInscritos: 0, taxaPresenca: 0 })).toBeNull();
	});
});
