import { describe, expect, it } from 'vitest';
import { direcaoDoGesto } from '../../src/lib/hall/gestos';

describe('direcaoDoGesto', () => {
	it('deslizar para a esquerda vai para o próximo', () => {
		expect(direcaoDoGesto(-80, 10)).toBe('proximo');
	});
	it('deslizar para a direita volta', () => {
		expect(direcaoDoGesto(80, 5)).toBe('anterior');
	});
	it('toque curto não troca', () => {
		expect(direcaoDoGesto(30, 0)).toBeNull();
	});
	it('rolar a página na vertical não troca', () => {
		expect(direcaoDoGesto(-80, 70)).toBeNull();
	});
});
