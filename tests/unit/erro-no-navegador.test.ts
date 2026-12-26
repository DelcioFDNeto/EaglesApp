import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleError } from '../../src/hooks.client';

/** O que o SvelteKit diria sozinho, e que não pode chegar à tela. */
const EM_INGLES = { 404: 'Not Found', 500: 'Internal Error' };

function frase(error: unknown, status: 404 | 500): string {
	const visto = handleError({ error, status, message: EM_INGLES[status], event: {} as never });
	return (visto as App.Error).message;
}

let registrado: ReturnType<typeof vi.spyOn>;
beforeEach(() => (registrado = vi.spyOn(console, 'error').mockImplementation(() => {})));
afterEach(() => vi.restoreAllMocks());

describe('o que a página de erro diz', () => {
	it('endereço que não existe', () => {
		expect(frase(new Error('Not found: /xyz'), 404)).toBe('Este endereço não existe no app.');
	});

	it.each([
		['Chrome', 'Failed to fetch dynamically imported module: https://x/_app/nodes/7.js'],
		['Firefox', 'error loading dynamically imported module: https://x/_app/nodes/7.js'],
		['Safari', 'Importing a module script failed.'],
		['estilo da tela', 'Unable to preload CSS for /_app/immutable/assets/7.css']
	])('tela que não baixou (%s)', (_onde, mensagem) => {
		expect(frase(new TypeError(mensagem), 500)).toBe(
			'Esta tela não baixou. Confira a internet e tente de novo.'
		);
	});

	it('o resto não conta o detalhe na tela, mas o deixa no console', () => {
		const erro = new TypeError("Cannot read properties of undefined (reading 'nome')");
		expect(frase(erro, 500)).toBe('Não foi possível abrir esta tela.');
		expect(registrado).toHaveBeenCalledWith(erro);
	});
});
