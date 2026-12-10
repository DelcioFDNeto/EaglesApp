import { describe, expect, it } from 'vitest';
import { montarListaProvidenciar, normalizarNomeLivre } from '../../src/lib/shared/categorias';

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

describe('montarListaProvidenciar', () => {
	it('monta a lista do PG no formato do WhatsApp, na ordem recebida', () => {
		expect(
			montarListaProvidenciar({
				titulo: 'PG na casa de Fulano',
				inicio: '2026-12-11T22:00:00Z',
				ehPg: true,
				categorias: [
					{ nome: 'Convite', nomes: ['Ciclano'] },
					{ nome: 'Momento de oração', nomes: [] },
					{ nome: 'Divisão das comidas', nomes: ['todos'] },
					{ nome: 'Mensagem', nomes: ['Beltrana', 'Fulano'] }
				]
			})
		).toBe(
			'PG na casa de Fulano 11/12/26\n\nSe tiver PG, precisamos providenciar:\n• Convite: Ciclano\n• Momento de oração:\n• Divisão das comidas: todos\n• Mensagem: Beltrana, Fulano'
		);
	});

	it('em tipos que não são o PG, a segunda linha é Precisamos providenciar:', () => {
		const texto = montarListaProvidenciar({
			titulo: 'Retiro',
			inicio: '2026-12-11T22:00:00Z',
			ehPg: false,
			categorias: [{ nome: 'Transporte', nomes: ['Beltrano'] }]
		});
		expect(texto.split('\n')[2]).toBe('Precisamos providenciar:');
	});

	it('a data sai no fuso de Brasília', () => {
		const texto = montarListaProvidenciar({
			titulo: 'PG',
			inicio: '2026-12-12T02:30:00Z',
			ehPg: true,
			categorias: []
		});
		expect(texto.startsWith('PG 11/12/26')).toBe(true);
	});
});
