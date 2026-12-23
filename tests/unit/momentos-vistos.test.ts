/**
 * Fotos novas no Início: o cartão mostra um encontro por vez e some quando a pessoa vê as fotos
 * dele neste aparelho.
 */
import { describe, expect, it } from 'vitest';
import { marcarVisto, porVer } from '../../src/lib/eventos/momentos-vistos';
import { contarMidias, type MomentosNovos } from '../../src/lib/shared/midias';

const DIA = 86_400_000;
const AGORA = Date.UTC(2026, 11, 23, 12);
const ha = (dias: number) => new Date(AGORA - dias * DIA).toISOString();

function memoria() {
	const guardado = new Map<string, string>();
	return {
		guardado,
		getItem: (k: string) => guardado.get(k) ?? null,
		setItem: (k: string, v: string) => void guardado.set(k, v)
	};
}

const encontro = (eventoId: string, ultimaEm: string): MomentosNovos => ({
	eventoId,
	titulo: `Encontro ${eventoId}`,
	inicio: ha(3),
	fotos: 1,
	videos: 0,
	ultimaEm,
	itens: []
});

describe('fotos por ver', () => {
	it('começa pelo que recebeu a última e passa ao seguinte depois de visto', () => {
		const mem = memoria();
		const novos = [encontro('a', ha(1)), encontro('b', ha(2))];
		expect(porVer(mem, 'p-1', novos)?.eventoId).toBe('a');
		marcarVisto(mem, 'p-1', 'a', ha(1), AGORA);
		expect(porVer(mem, 'p-1', novos)?.eventoId).toBe('b');
		marcarVisto(mem, 'p-1', 'b', ha(2), AGORA);
		expect(porVer(mem, 'p-1', novos)).toBeUndefined();
		expect(porVer(mem, 'p-1', [])).toBeUndefined();
	});

	it('volta quando chega outra, e não volta porque a última foi apagada', () => {
		const mem = memoria();
		marcarVisto(mem, 'p-1', 'a', ha(2), AGORA);
		expect(porVer(mem, 'p-1', [encontro('a', ha(1))])).toBeDefined();
		expect(porVer(mem, 'p-1', [encontro('a', ha(3))])).toBeUndefined();
	});

	it('cada pessoa do mesmo aparelho tem as suas', () => {
		const mem = memoria();
		marcarVisto(mem, 'p-1', 'a', ha(1), AGORA);
		expect(porVer(mem, 'p-2', [encontro('a', ha(1))])).toBeDefined();
	});

	it('guarda só o que ainda pode aparecer no Início', () => {
		const mem = memoria();
		marcarVisto(mem, 'p-1', 'antigo', ha(13), AGORA - 5 * DIA);
		marcarVisto(mem, 'p-1', 'a', ha(1), AGORA);
		expect([...mem.guardado.values()].map((v) => Object.keys(JSON.parse(v)))).toEqual([
			['antigo', 'a']
		]);
		marcarVisto(mem, 'p-1', 'b', ha(0), AGORA + 2 * DIA);
		expect([...mem.guardado.values()].map((v) => Object.keys(JSON.parse(v)))).toEqual([['a', 'b']]);
	});

	it('sem poder guardar, ou com lixo guardado, o cartão continua aparecendo', () => {
		const bloqueado = {
			getItem: () => {
				throw new Error('x');
			},
			setItem: () => {
				throw new Error('x');
			}
		};
		expect(() => marcarVisto(bloqueado, 'p-1', 'a', ha(1), AGORA)).not.toThrow();
		expect(porVer(bloqueado, 'p-1', [encontro('a', ha(1))])).toBeDefined();

		for (const lixo of ['{', 'null', '7', '"a"', '{"a":7}']) {
			const mem = { getItem: () => lixo, setItem: () => {} };
			expect(porVer(mem, 'p-1', [encontro('a', ha(1))])).toBeDefined();
		}
	});
});

it('quantas fotos e vídeos, em texto', () => {
	expect(contarMidias(1, 0)).toBe('1 foto');
	expect(contarMidias(13, 1)).toBe('13 fotos e 1 vídeo');
	expect(contarMidias(0, 2)).toBe('2 vídeos');
	expect(contarMidias(0, 0)).toBe('');
});
