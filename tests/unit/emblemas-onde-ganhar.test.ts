/** No perfil, o emblema que falta leva a pessoa ao lugar onde se faz aquilo. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ondeGanhar } from '../../src/lib/emblemas/onde-ganhar';
import { REGRAS, type Regra } from '../../src/lib/shared/emblemas';

const regras = Object.keys(REGRAS) as Regra[];

/** O código da tela com o das peças dela. */
function tela(rota: string): string {
	const codigo = readFileSync(`src/routes${rota}/+page.svelte`, 'utf8');
	const pecas = [...codigo.matchAll(/from '\$lib\/(.+\/[A-Z]\w+\.svelte)'/g)].map(([, p]) =>
		readFileSync(`src/lib/${p}`, 'utf8')
	);
	return codigo + pecas.join('');
}

describe('onde se ganha cada emblema', () => {
	it.each(regras.map((regra) => [regra, ondeGanhar(regra)] as const).filter(([, onde]) => onde))(
		'%s: o lugar existe',
		(_regra, onde) => {
			if ('tour' in onde!) return;
			const [rota, secao] = 'href' in onde! ? onde.href.split('#') : ['/perfil', onde!.campo];
			expect(tela(rota!)).toContain(secao ? `id="${secao}"` : '<main');
		}
	);

	it('o que o tempo dá, ou só a liderança entrega, não leva a lugar nenhum', () => {
		expect(regras.filter((r) => !ondeGanhar(r))).toEqual(['chegada', 'anos']);
		expect(ondeGanhar(null)).toBeNull();
	});

	it('a API pode ter uma regra que este app ainda não conhece', () => {
		expect(ondeGanhar('regra-do-futuro')).toBeNull();
		expect(ondeGanhar('constructor')).toBeNull();
	});
});
