/** O naipe junta cor, símbolo e palavra: a cor precisa se ler nos dois temas. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DESENHO, corDoNaipe } from '../../src/lib/draft/naipes';
import { NAIPES, ORDEM_DOS_NAIPES } from '../../src/lib/shared/draft';

const css = readFileSync('src/lib/styles/tokens.css', 'utf8');
const iSistema = css.indexOf('@media (prefers-color-scheme: dark)');
const temas = { claro: css.slice(0, iSistema), escuro: css.slice(iSistema) };

const canal = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luz = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => canal(parseInt(hex.slice(i, i + 2), 16) / 255));
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contraste = (a: string, b: string) => {
	const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
	return (x! + 0.05) / (y! + 0.05);
};
const valor = (tema: string, token: string) =>
	tema.match(new RegExp(`${token}: (#[0-9a-f]{6});`))?.[1] ?? 'sem token';

describe('naipes', () => {
	it('todo naipe tem palavra, sigla e desenho', () => {
		for (const n of ORDEM_DOS_NAIPES) {
			expect(NAIPES[n].rotulo.length).toBeGreaterThan(2);
			if (n !== 'coringa') expect(NAIPES[n].sigla).toHaveLength(3);
			expect(DESENHO[n]).toMatch(/^M[\d\sA-Za-z.,-]+Z$/);
		}
		expect(new Set(ORDEM_DOS_NAIPES.map((n) => DESENHO[n])).size).toBe(ORDEM_DOS_NAIPES.length);
	});

	it.each(Object.entries(temas))(
		'no tema %s, a cor se lê como texto nas superfícies',
		(_, tema) => {
			const superficies = ['--cor-fundo', '--cor-superficie', '--cor-superficie-2'];
			for (const n of ORDEM_DOS_NAIPES) {
				if (n === 'coringa') continue;
				const token = corDoNaipe(n).match(/--naipe-[a-z]+/)![0];
				for (const s of superficies) {
					expect(
						contraste(valor(tema, token), valor(tema, s)),
						`${n} em ${s}`
					).toBeGreaterThanOrEqual(4.5);
				}
			}
		}
	);

	it('o coringa não tem cor própria: é das quatro', () => {
		expect(corDoNaipe('coringa')).toBe('var(--cor-texto)');
	});
});
