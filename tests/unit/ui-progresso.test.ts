import { describe, expect, it } from 'vitest';
import { calcularProgresso, resolverTomProgresso } from '../../src/lib/ui/progresso';

describe('BarraProgresso — cálculo e tom semântico', () => {
	it('normaliza valores dentro do intervalo [0, maximo] e lida com limites inválidos', () => {
		expect(calcularProgresso(50, 100)).toEqual({
			valorSeguro: 50,
			maximoSeguro: 100,
			fracao: 0.5,
			percentual: 50
		});
		expect(calcularProgresso(-10, 100)).toEqual({
			valorSeguro: 0,
			maximoSeguro: 100,
			fracao: 0,
			percentual: 0
		});
		expect(calcularProgresso(140, 100)).toEqual({
			valorSeguro: 100,
			maximoSeguro: 100,
			fracao: 1,
			percentual: 100
		});
		expect(calcularProgresso(3, 5)).toEqual({
			valorSeguro: 3,
			maximoSeguro: 5,
			fracao: 0.6,
			percentual: 60
		});
		expect(calcularProgresso(Number.NaN, 0)).toEqual({
			valorSeguro: 0,
			maximoSeguro: 100,
			fracao: 0,
			percentual: 0
		});
	});

	it('resolve tom automático por faixas e preserva tons explícitos', () => {
		expect(resolverTomProgresso('auto', 75)).toBe('sucesso');
		expect(resolverTomProgresso('auto', 100)).toBe('sucesso');
		expect(resolverTomProgresso('auto', 74)).toBe('aviso');
		expect(resolverTomProgresso('auto', 50)).toBe('aviso');
		expect(resolverTomProgresso('auto', 49)).toBe('erro');
		expect(resolverTomProgresso('auto', 0)).toBe('erro');

		expect(resolverTomProgresso('marca', 10)).toBe('marca');
		expect(resolverTomProgresso('sucesso', 20)).toBe('sucesso');
	});
});
