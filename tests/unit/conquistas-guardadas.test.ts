/** Conquistas no perfil: as do servidor com as que só este aparelho ainda conhece. */
import { describe, expect, it } from 'vitest';
import { doAparelho, juntar } from '../../src/lib/conquistas/guardadas';
import { reivindicar } from '../../src/lib/conquistas/regras';

const AGORA = new Date('2026-12-23T12:00:00.000Z');
const ANTES = '2026-10-05T22:10:00.000Z';

function memoria(inicial: Record<string, string> = {}) {
	const m = new Map(Object.entries(inicial));
	return {
		getItem: (k: string) => m.get(k) ?? null,
		setItem: (k: string, v: string) => void m.set(k, v)
	};
}

describe('conquistas do aparelho', () => {
	it('a nova leva o dia; a de antes desta versão não tem', () => {
		const mem = memoria({ 'eagles:conquista:p-1:chegada': '1' });
		reivindicar(mem, 'p-1', 'presenca', AGORA);
		reivindicar(mem, 'p-2', 'ficha-draft', AGORA);
		expect(doAparelho(mem, 'p-1')).toEqual([
			{ chave: 'chegada', em: null },
			{ chave: 'presenca', em: AGORA.toISOString() }
		]);
	});

	it('com o armazenamento bloqueado, não há nenhuma', () => {
		const bloqueado = {
			getItem: () => {
				throw new Error('bloqueado');
			}
		};
		expect(doAparelho(bloqueado, 'p-1')).toEqual([]);
	});
});

describe('juntar com as do servidor', () => {
	it('o servidor decide o dia, e só sobe o que ele não tem', () => {
		const servidor = [{ chave: 'presenca' as const, em: ANTES }];
		const aparelho = [
			{ chave: 'chegada' as const, em: null },
			{ chave: 'presenca' as const, em: AGORA.toISOString() },
			{ chave: 'ficha-draft' as const, em: AGORA.toISOString() }
		];
		expect(juntar(servidor, aparelho)).toEqual({
			todas: [
				{ chave: 'ficha-draft', em: AGORA.toISOString() },
				{ chave: 'presenca', em: ANTES },
				{ chave: 'chegada', em: null }
			],
			faltam: [
				{ chave: 'chegada', em: null },
				{ chave: 'ficha-draft', em: AGORA.toISOString() }
			]
		});
	});

	it('a que esta versão do app não conhece fica de fora', () => {
		const servidor = [{ chave: 'futura' as never, em: ANTES }];
		expect(juntar(servidor, [])).toEqual({ todas: [], faltam: [] });
	});
});
