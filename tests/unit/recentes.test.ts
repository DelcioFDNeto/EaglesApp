import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { itensNavegacao } from '../../src/lib/navegacao';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';

const CHAVE = 'eagles:recentes';
const menu = itensNavegacao([...new Set(ROLE_SEEDS.flatMap((r) => r.permissions))]);

let aparelho: Map<string, string>;
beforeEach(() => {
	aparelho = new Map();
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => aparelho.get(k) ?? null,
		setItem: (k: string, v: string) => void aparelho.set(k, v),
		removeItem: (k: string) => void aparelho.delete(k)
	});
});
afterEach(() => vi.unstubAllGlobals());

/** O app acabou de abrir: o que ele sabe é só o que ficou guardado no aparelho. */
async function abrirApp() {
	vi.resetModules();
	return (await import('../../src/lib/recentes.svelte')).recentes;
}

describe('visitados recentemente', () => {
	const comDetalhe = menu.filter((i) => i.secao !== 'conta' && i.href !== '/inicio');
	it.each(comDetalhe.map((i) => [i.rotulo, i] as const))(
		'uma tela de %s continua na lista ao reabrir o app',
		async (_nome, { href, icone, tom, rotulo }) => {
			(await abrirApp()).registrar(`${href}/1`, 'Uma visita · Eagles', menu);

			expect((await abrirApp()).itens).toEqual([
				{ href: `${href}/1`, titulo: 'Uma visita', icone, tom, modulo: rotulo }
			]);
		}
	);

	it('o ícone e a cor são os do módulo hoje, e não os que estavam guardados', async () => {
		const antigo = { titulo: 'PG', icone: 'agenda', tom: 'roxo', modulo: 'Agenda' };
		aparelho.set(CHAVE, JSON.stringify([{ href: '/eventos/1', ...antigo }]));

		expect((await abrirApp()).itens).toEqual([
			{ href: '/eventos/1', titulo: 'PG', icone: 'eventos', tom: 'eventos', modulo: 'Eventos' }
		]);
	});

	it.each([
		['de fora do app', { href: '//outro.site/eventos/1', titulo: 'PG' }],
		['de um módulo que não existe mais', { href: '/sorteios/1', titulo: 'Sorteio' }],
		['sem título', { href: '/eventos/1' }],
		['vazio', null]
	])('descarta o que está guardado e é %s', async (_caso, guardado) => {
		aparelho.set(CHAVE, JSON.stringify([guardado]));
		expect((await abrirApp()).itens).toEqual([]);
	});
});
