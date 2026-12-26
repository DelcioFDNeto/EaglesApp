/** O que o tour guarda neste aparelho: os módulos já vistos e onde a pessoa parou (TG-05). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	chaveDoProgresso,
	guardarProgresso,
	lerProgresso,
	marcarVisto
} from '../../src/lib/tour/progresso';

describe('progresso do tour', () => {
	let guardado: Map<string, string>;

	beforeEach(() => {
		guardado = new Map();
		vi.stubGlobal('localStorage', {
			getItem: (k: string) => guardado.get(k) ?? null,
			setItem: (k: string, v: string) => void guardado.set(k, v)
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it('quem nunca abriu começa do zero', () => {
		expect(lerProgresso('p1')).toEqual({ vistos: [], onde: null });
	});

	it('guarda por pessoa: duas contas no mesmo aparelho não se misturam', () => {
		guardarProgresso('p1', { vistos: ['inicio'], onde: 'eventos.novo' });
		expect(lerProgresso('p1')).toEqual({ vistos: ['inicio'], onde: 'eventos.novo' });
		expect(lerProgresso('p2')).toEqual({ vistos: [], onde: null });
		expect(chaveDoProgresso('p1')).not.toBe(chaveDoProgresso('p2'));
	});

	it('um módulo visto duas vezes conta uma', () => {
		const p = marcarVisto(marcarVisto({ vistos: [], onde: null }, 'inicio'), 'inicio');
		expect(p.vistos).toEqual(['inicio']);
	});

	it('o que está guardado e não faz sentido é ignorado', () => {
		for (const ruim of ['{', 'null', '7', '{"vistos":"x","onde":3}', '{"vistos":[1,"inicio"]}']) {
			guardado.set(chaveDoProgresso('p1'), ruim);
			const p = lerProgresso('p1');
			expect(p.onde).toBeNull();
			expect(p.vistos.every((v) => typeof v === 'string')).toBe(true);
		}
	});

	it('com o armazenamento bloqueado, o tour segue sem guardar', () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('bloqueado');
			},
			setItem: () => {
				throw new Error('bloqueado');
			}
		});
		expect(lerProgresso('p1')).toEqual({ vistos: [], onde: null });
		expect(() => guardarProgresso('p1', { vistos: ['inicio'], onde: null })).not.toThrow();
	});
});
