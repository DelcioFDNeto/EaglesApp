/** O que o painel do assistente sabe da tela em que a pessoa está. */
import { describe, expect, it } from 'vitest';
import { encontroDaRota, sugestoesDaTela } from '../../src/lib/assistente/na-tela';

const ID = '3f1f7c36-0d7a-4c55-9d53-2f6f8a1f0b11';

describe('encontro aberto', () => {
	it.each([
		[`/eventos/${ID}`, ID],
		[`/eventos/${ID}/editar`, ID],
		[`/financeiro/eventos/${ID}`, ID],
		['/eventos', null],
		['/eventos/novo', null],
		['/eventos/tipos', null],
		[`/pessoas/${ID}`, null],
		['/inicio', null]
	])('%s', (caminho, encontro) => {
		expect(encontroDaRota(caminho)).toBe(encontro);
	});
});

describe('sugestões da tela', () => {
	const MEMBRO = ['event.view', 'responsibility.view', 'finance.view_own', 'ai.use_basic'];
	const LIDER = [
		...MEMBRO,
		'responsibility.manage',
		'finance.view_all',
		'ai.use_analytics',
		'ai.use_finance'
	];

	it('falam do que está na tela', () => {
		expect(sugestoesDaTela(`/eventos/${ID}`, MEMBRO)[0]).toBe('Quem vai?');
		expect(sugestoesDaTela('/tarefas', MEMBRO)[0]).toContain('tarefas');
		expect(sugestoesDaTela('/financeiro/lancamentos', LIDER)[0]).toContain('saldo');
		expect(sugestoesDaTela('/tela-que-nao-existe', MEMBRO)).toEqual(
			sugestoesDaTela('/inicio', MEMBRO)
		);
	});

	it('são no máximo três, sem repetir, e só do que a pessoa pode ver', () => {
		for (const permissoes of [MEMBRO, LIDER, ['ai.use_basic', 'event.view']]) {
			for (const tela of ['/inicio', '/eventos', `/eventos/${ID}`, '/financeiro', '/frequencia']) {
				const s = sugestoesDaTela(tela, permissoes);
				expect(s.length).toBeGreaterThan(0);
				expect(s.length).toBeLessThanOrEqual(3);
				expect(new Set(s).size).toBe(s.length);
			}
		}
		expect(sugestoesDaTela('/financeiro', MEMBRO).join()).not.toMatch(/saldo|gastamos|devendo/);
		expect(sugestoesDaTela('/pessoas', MEMBRO).join()).not.toContain('sumido');
	});
});
