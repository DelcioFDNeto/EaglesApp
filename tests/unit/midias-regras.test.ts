/**
 * Quem adiciona e quem remove fotos e vídeos dos momentos de um evento.
 */

import { describe, expect, it } from 'vitest';
import { podeAdicionarMidia, podeRemoverMidia } from '../../src/lib/server/midias/regras';

describe('podeAdicionarMidia', () => {
	it('quem gerencia o evento adiciona', () => {
		expect(podeAdicionarMidia({ gerencia: true, participou: false, cancelado: false })).toBe(true);
	});

	it('quem participou adiciona', () => {
		expect(podeAdicionarMidia({ gerencia: false, participou: true, cancelado: false })).toBe(true);
	});

	it('quem não gerencia nem participou não adiciona', () => {
		expect(podeAdicionarMidia({ gerencia: false, participou: false, cancelado: false })).toBe(
			false
		);
	});

	it('evento cancelado não recebe mídia nova, nem de quem gerencia', () => {
		expect(podeAdicionarMidia({ gerencia: true, participou: true, cancelado: true })).toBe(false);
		expect(podeAdicionarMidia({ gerencia: true, participou: false, cancelado: true })).toBe(false);
		expect(podeAdicionarMidia({ gerencia: false, participou: true, cancelado: true })).toBe(false);
	});
});

describe('podeRemoverMidia', () => {
	const fulano = '018f0000-0000-7000-8000-000000000001';
	const ciclano = '018f0000-0000-7000-8000-000000000002';

	it('quem enviou remove a sua', () => {
		expect(podeRemoverMidia({ gerencia: false, enviadoPor: fulano, personId: fulano })).toBe(true);
	});

	it('outra pessoa não remove', () => {
		expect(podeRemoverMidia({ gerencia: false, enviadoPor: fulano, personId: ciclano })).toBe(
			false
		);
	});

	it('quem gerencia remove qualquer uma, até a de quem foi apagado', () => {
		expect(podeRemoverMidia({ gerencia: true, enviadoPor: fulano, personId: ciclano })).toBe(true);
		expect(podeRemoverMidia({ gerencia: true, enviadoPor: null, personId: ciclano })).toBe(true);
	});

	it('mídia de quem foi apagado não é de ninguém', () => {
		expect(podeRemoverMidia({ gerencia: false, enviadoPor: null, personId: ciclano })).toBe(false);
	});
});
