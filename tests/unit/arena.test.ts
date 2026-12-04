import { describe, expect, it } from 'vitest';
import { COR_ARENA, ativarArena } from '../../src/lib/arena/arena';

/** Documento mínimo: o `<html>` com classes e as metas `theme-color` do app.html. */
function documentoFalso(cores: string[]) {
	const classes = new Set<string>();
	const metas = cores.map((content) => ({ content }));
	const documento = {
		documentElement: {
			classList: {
				add: (c: string) => classes.add(c),
				remove: (c: string) => classes.delete(c)
			}
		},
		querySelectorAll: (seletor: string) => (seletor === 'meta[name="theme-color"]' ? metas : [])
	} as unknown as Document;
	return { documento, metas, classes };
}

describe('Arena: cenário que troca a cor do navegador e o fundo da página', () => {
	it('troca o theme-color e marca o html; a última liberação restaura', () => {
		const doc = documentoFalso(['#FBF7F6', '#17090C']);
		const soltarA = ativarArena(doc.documento);
		const soltarB = ativarArena(doc.documento);
		expect(doc.metas.map((m) => m.content)).toEqual([COR_ARENA, COR_ARENA]);
		expect(doc.classes.has('arena-ativa')).toBe(true);
		soltarA();
		soltarA(); // idempotente
		expect(doc.classes.has('arena-ativa')).toBe(true);
		soltarB();
		expect(doc.classes.has('arena-ativa')).toBe(false);
		expect(doc.metas.map((m) => m.content)).toEqual(['#FBF7F6', '#17090C']);
	});
});
