/**
 * Os tokens de cor vivem em três blocos de `tokens.css`: o claro (`:root`), o
 * escuro do sistema (`@media (prefers-color-scheme: dark)`) e o escuro escolhido
 * na tela (`.tema-escuro`). Um token novo esquecido em um dos dois escuros deixa
 * as cores erradas só para parte das pessoas, sem ninguém perceber no teste visual.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { itensNavegacao } from '../../src/lib/navegacao';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';

const css = readFileSync('src/lib/styles/tokens.css', 'utf8');
const iSistema = css.indexOf('@media (prefers-color-scheme: dark)');
const iEscolhido = css.indexOf('.tema-escuro {');
const nomes = (t: string) => new Set(t.match(/--[\w-]+(?=\s*:)/g));
const claro = nomes(css.slice(0, iSistema));
const sistema = nomes(css.slice(iSistema, iEscolhido));
const escolhido = nomes(css.slice(iEscolhido));

describe('tokens dos temas', () => {
	it('acha os três blocos', () => {
		expect(iSistema).toBeGreaterThan(0);
		expect(iEscolhido).toBeGreaterThan(iSistema);
	});

	it('escuro do sistema e escuro escolhido definem as mesmas variáveis', () => {
		expect([...sistema].sort()).toEqual([...escolhido].sort());
	});

	it('todo token do escuro existe no claro', () => {
		expect([...sistema].filter((n) => !claro.has(n))).toEqual([]);
	});

	it('todo módulo do menu tem a sua cor nos três temas', () => {
		const doMenu = itensNavegacao(ROLE_SEEDS.flatMap((papel) => papel.permissions));
		for (const tema of [claro, sistema, escolhido])
			expect(doMenu.map((i) => `--mod-${i.tom}`).filter((cor) => !tema.has(cor))).toEqual([]);
	});

	it('o realce de cartão existe nos três temas', () => {
		for (const tema of [claro, sistema, escolhido]) expect(tema.has('--realce-cartao')).toBe(true);
	});
});
