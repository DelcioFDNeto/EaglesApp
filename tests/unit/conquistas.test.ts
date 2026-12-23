/**
 * Conquistas das telas internas: aparecem uma vez por pessoa neste aparelho.
 * Sem token válido ou sem armazenamento (navegação privada, cota cheia), a
 * conquista some em silêncio e a ação da pessoa segue normalmente.
 */
import { describe, expect, it } from 'vitest';
import {
	CONQUISTAS,
	fichaDraftCompleta,
	pessoaDoToken,
	reivindicar
} from '../../src/lib/conquistas/regras';

const jwt = (payload: object) =>
	`cab.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.ass`;

/** Armazenamento em memória, com a mesma forma do `localStorage`. */
function memoria(): Pick<Storage, 'getItem' | 'setItem'> {
	const m = new Map<string, string>();
	return {
		getItem: (k) => m.get(k) ?? null,
		setItem: (k, v) => void m.set(k, v)
	};
}

describe('conquistas', () => {
	it('lê o personId do token', () => {
		expect(pessoaDoToken(jwt({ personId: 'p-1', email: 'x@y' }))).toBe('p-1');
		for (const ruim of [null, undefined, '', 'abc', 'a.%%%.c', jwt({}), jwt({ personId: 7 })])
			expect(pessoaDoToken(ruim)).toBeNull();
	});

	it('cada conquista vale uma vez por pessoa', () => {
		const mem = memoria();
		expect(reivindicar(mem, 'p-1', 'presenca')).toBe(true);
		expect(reivindicar(mem, 'p-1', 'presenca')).toBe(false);
		expect(reivindicar(mem, 'p-2', 'presenca')).toBe(true);
		expect(reivindicar(mem, 'p-1', 'ficha-draft')).toBe(true);
		expect(reivindicar(mem, null, 'presenca')).toBe(false);
	});

	it('armazenamento bloqueado: sem conquista e sem erro', () => {
		const bloqueado = {
			getItem: () => {
				throw new Error('x');
			},
			setItem: () => {
				throw new Error('x');
			}
		};
		expect(reivindicar(bloqueado, 'p-1', 'presenca')).toBe(false);
	});

	it('ficha do Draft completa só com os quatro campos', () => {
		const cheia = {
			alturaCm: 178,
			pesoKg: 72.5,
			lateralidade: 'destro',
			tamanhoCamiseta: 'M'
		} as const;
		expect(fichaDraftCompleta(cheia)).toBe(true);
		for (const campo of Object.keys(cheia))
			expect(fichaDraftCompleta({ ...cheia, [campo]: null })).toBe(false);
		expect(fichaDraftCompleta(null)).toBe(false);
		expect(fichaDraftCompleta(undefined)).toBe(false);
	});

	it('textos das conquistas', () => {
		expect(CONQUISTAS.presenca.titulo).toBe('Presença confirmada');
		expect(CONQUISTAS['primeiros-passos'].titulo).toBe('Primeiros passos completos');
		expect(CONQUISTAS['ficha-draft'].titulo).toBe('Ficha do Draft completa');
		expect(CONQUISTAS.chegada.titulo).toBe('Tudo pronto');
	});
});
