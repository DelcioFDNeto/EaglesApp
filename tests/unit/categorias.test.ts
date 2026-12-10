import { describe, expect, it } from 'vitest';
import { normalizarNomeLivre } from '../../src/lib/shared/categorias';

describe('normalizarNomeLivre', () => {
	it('tira os espaços das pontas e junta os repetidos', () => {
		expect(normalizarNomeLivre('  Fulano   (Lions) ')).toBe('Fulano (Lions)');
	});

	it('nome só com espaços vira null', () => {
		expect(normalizarNomeLivre('   ')).toBeNull();
	});

	it('aceita até 80 caracteres', () => {
		expect(normalizarNomeLivre('a'.repeat(80))).toBe('a'.repeat(80));
		expect(normalizarNomeLivre('a'.repeat(81))).toBeNull();
	});
});
