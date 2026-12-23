import { describe, expect, it } from 'vitest';
import { iniciais, nomeExibicao } from '../../src/lib/shared/nome';

describe('iniciais do nome', () => {
	it('duas letras: o primeiro nome e o seguinte, sem contar "de", "da", "dos"', () => {
		expect(iniciais('Fulano de Tal')).toBe('FT');
		expect(iniciais('Beltrana dos Santos Souza')).toBe('BS');
		expect(iniciais('maria da conceição e silva')).toBe('MC');
		expect(iniciais('Mariana Costa')).toBe('MC');
	});

	it('um nome só, vazio ou só com espaços', () => {
		expect(iniciais('Fulano')).toBe('F');
		expect(iniciais('')).toBe('');
		expect(iniciais('   ')).toBe('');
	});

	it('emoji e sinais não viram inicial nem um quadrado quebrado', () => {
		expect(iniciais('🦅 Fulano de Tal')).toBe('FT');
		expect(iniciais('Fulano 🦅')).toBe('F');
		expect(iniciais('(Fu) Tal')).toBe('FT');
		expect(iniciais('Érica Ávila')).toBe('ÉÁ');
	});

	it('quem se chama "Da Silva" não fica sem inicial', () => {
		expect(iniciais('Da')).toBe('D');
	});
});

describe('nome de exibição', () => {
	it('apelido, ou o primeiro nome', () => {
		expect(nomeExibicao({ fullName: 'Fulano de Tal', apelido: ' Fu ' })).toBe('Fu');
		expect(nomeExibicao({ fullName: 'Fulano de Tal', apelido: null })).toBe('Fulano');
	});
});
