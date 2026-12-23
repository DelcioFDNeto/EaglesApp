/** Obrigado a quem serviu: o cartão fica no Início por um dia depois que a pessoa o vê. */
import { describe, expect, it } from 'vitest';
import { porAgradecer } from '../../src/lib/inicio/obrigado';
import type { Servico } from '../../src/lib/shared/escala';

const HORA = 3_600_000;
const AGORA = Date.UTC(2026, 11, 23, 12);

function memoria() {
	const guardado = new Map<string, string>();
	return {
		guardado,
		getItem: (k: string) => guardado.get(k) ?? null,
		setItem: (k: string, v: string) => void guardado.set(k, v)
	};
}

const servico = (eventoId: string): Servico => ({
	eventoId,
	titulo: `Encontro ${eventoId}`,
	inicio: '2026-12-22T22:30:00.000Z',
	funcoes: ['Louvor']
});

describe('obrigado no Início', () => {
	it('fica por 24 horas, contadas da primeira vez que apareceu', () => {
		const mem = memoria();
		const a = servico('a');
		expect(porAgradecer(mem, 'p-1', a, AGORA)).toBe(a);
		expect(porAgradecer(mem, 'p-1', a, AGORA + 23 * HORA)).toBe(a);
		expect(porAgradecer(mem, 'p-1', a, AGORA + 24 * HORA)).toBeUndefined();
	});

	it('o encontro seguinte recebe o dele', () => {
		const mem = memoria();
		porAgradecer(mem, 'p-1', servico('a'), AGORA);
		const b = servico('b');
		expect(porAgradecer(mem, 'p-1', b, AGORA + 48 * HORA)).toBe(b);
		expect(porAgradecer(mem, 'p-1', b, AGORA + 71 * HORA)).toBe(b);
		expect(porAgradecer(mem, 'p-1', b, AGORA + 72 * HORA)).toBeUndefined();
	});

	it('cada pessoa do mesmo aparelho tem o seu', () => {
		const mem = memoria();
		const a = servico('a');
		porAgradecer(mem, 'p-1', a, AGORA);
		expect(porAgradecer(mem, 'p-2', a, AGORA + 30 * HORA)).toBe(a);
	});

	it('com o aparelho sem guardar nada, aparece enquanto o servidor mandar', () => {
		const bloqueado = {
			getItem: () => {
				throw new Error('bloqueado');
			},
			setItem: () => {
				throw new Error('bloqueado');
			}
		};
		const a = servico('a');
		expect(porAgradecer(bloqueado, 'p-1', a, AGORA)).toBe(a);
		const cheio = { ...memoria(), setItem: bloqueado.setItem };
		expect(porAgradecer(cheio, 'p-1', a, AGORA)).toBe(a);
	});

	it('sem ter servido, ou com a API anterior, não há o que mostrar nem guardar', () => {
		const mem = memoria();
		expect(porAgradecer(mem, 'p-1', null, AGORA)).toBeUndefined();
		expect(porAgradecer(mem, 'p-1', undefined, AGORA)).toBeUndefined();
		expect(mem.guardado.size).toBe(0);
	});
});
