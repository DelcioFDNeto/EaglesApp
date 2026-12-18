import { describe, expect, it } from 'vitest';
import { ICONES } from '../../src/lib/cadastro/icones';
import { COMO_CONHECEU, TALENTOS, TURNOS } from '../../src/lib/shared/cadastro';

/** Só comandos e números de caminho SVG: um erro de digitação some com o ícone sem aviso. */
const CAMINHO_SVG = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;

describe('ícones das escolhas do cadastro', () => {
	// Uma opção nova (ex.: um talento) sem ícone deixaria um cartão vazio na tela.
	it.each([...COMO_CONHECEU, ...TURNOS, ...TALENTOS].map((o) => o.chave))('%s tem ícone', (c) => {
		expect(ICONES[c]).toMatch(CAMINHO_SVG);
	});

	it('ícones de apoio existem', () => {
		const apoio = ['carro', 'a_pe', 'joinha', 'nao', 'ficha', 'mapa', 'agenda', 'cartao', 'pino'];
		// Etapa "Sua foto" e entrada na equipe (Outside / ano).
		for (const c of [...apoio, 'camera', 'galeria', 'retrato', 'outside', 'ano', 'sem_outside'])
			expect(ICONES[c], c).toMatch(CAMINHO_SVG);
	});
});
