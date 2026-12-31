/**
 * Toda tela que mostra dados oferece "Tentar de novo" quando eles não vêm e se atualiza sozinha
 * quando a pessoa volta ao app. Uma tela nova que esqueça disso falha aqui.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROTAS = join(process.cwd(), 'src/routes');

/** Nada a carregar, ou fora da moldura de quem entrou: a atualização sozinha é só dela. */
const SEM_ATUALIZAR: Record<string, string> = {
	'/': 'só leva ao Início ou à entrada',
	'/entrar': 'pública',
	'/esqueci-senha': 'pública',
	'/solicitar-cadastro': 'pública',
	'/resetar-senha': 'pública: o link vale uma vez, e a tela explica quando não vale',
	'/convite/[token]': 'pública: o link vale uma vez, e a tela explica quando não vale',
	'/cadastro/[token]': 'pública: a ficha de quem está preenchendo',
	'/menu': 'mostra a sessão, que a moldura atualiza',
	'/emblemas/novo': 'formulário vazio',
	'/hall-da-fama/cerimonia/[ano]': 'a noite da premiação, em tela cheia: tem a própria falha'
};

const telas = readdirSync(ROTAS, { recursive: true, encoding: 'utf8' })
	.filter((arquivo) => arquivo.endsWith('+page.svelte'))
	.map((arquivo) => ({
		rota: `/${arquivo.replace(/\/?\+page\.svelte$/, '')}`,
		codigo: readFileSync(join(ROTAS, arquivo), 'utf8')
	}));
const comDados = telas.filter(({ rota }) => !(rota in SEM_ATUALIZAR));

describe('toda tela com dados', () => {
	it('a lista daqui só fala de telas que existem', () => {
		const existem = telas.map(({ rota }) => rota);
		expect(existem).toEqual(expect.arrayContaining(Object.keys(SEM_ATUALIZAR)));
	});

	it.each(comDados)('$rota deixa tentar de novo quando não carrega', ({ codigo }) => {
		expect(codigo).toMatch(/<FalhaAoCarregar\b/);
	});

	it.each(comDados)('$rota se atualiza sozinha ao voltar', ({ codigo }) => {
		expect(codigo).toMatch(/\bcarregamento\(\{|\baoMudar\(/);
	});
});
