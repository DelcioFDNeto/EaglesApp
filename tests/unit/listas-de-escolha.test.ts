/**
 * A setinha das listas de escolha vem do `app.css`: a imagem, a posição e o "não repetir" são
 * propriedades separadas. Uma tela que escreve `background: cor` num `select` apaga as duas
 * últimas, e o tema escuro, que põe a imagem de volta, cobre o texto de setinhas.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const telas = readdirSync('src', { recursive: true, encoding: 'utf8' })
	.filter((f) => f.endsWith('.svelte'))
	.map((f) => `src/${f}`);

/** Regras de CSS de um componente que valem para `select` e escrevem `background:`. */
function fundosAbreviados(arquivo: string): string[] {
	const css = readFileSync(arquivo, 'utf8').match(/<style[^>]*>([\s\S]*)<\/style>/)?.[1] ?? '';
	return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
		.filter(([, seletor, corpo]) => /\bselect\b/.test(seletor!) && /\bbackground\s*:/.test(corpo!))
		.map(([, seletor]) => `${arquivo}: ${seletor!.trim().replace(/\s+/g, ' ')}`);
}

describe('listas de escolha', () => {
	it('acha as telas', () => {
		expect(telas.length).toBeGreaterThan(50);
	});

	it('nenhuma tela apaga a posição da setinha', () => {
		expect(telas.flatMap(fundosAbreviados)).toEqual([]);
	});
});
