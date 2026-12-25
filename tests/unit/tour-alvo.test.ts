/** Achar o botão pelo que está escrito nele, e saber de que tela é um endereço. */
import { describe, expect, it, vi } from 'vitest';
import { casa } from '../../src/lib/tour/alvo';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/sessao.svelte', () => ({ sessao: { dados: null } }));
vi.mock('$lib/transicoes', () => ({ pularProximaTransicao: vi.fn() }));

describe('o nome do botão no roteiro e o texto na tela', () => {
	it('o nome inteiro vale mais do que um começo igual', () => {
		expect(casa('Feriados', 'Feriados')).toBe(2);
		expect(casa('Feriados de 2026', 'Feriados')).toBe(1);
		expect(casa('Avisos (3)', 'Avisos')).toBe(1);
	});

	it('um pedaço de palavra não é o botão, nem com acento', () => {
		expect(casa('Mesa de montagem', 'Mês')).toBe(0);
		expect(casa('Voltar', 'Vou')).toBe(0);
		expect(casa('Sairá', 'Sair')).toBe(0);
		expect(casa('Vou2', 'Vou')).toBe(0);
	});

	it('o nome no meio do texto não conta', () => {
		expect(casa('Ver Agenda', 'Agenda')).toBe(0);
	});
});

describe('de que tela do roteiro é este endereço', async () => {
	const { combina } = await import('../../src/lib/tour/palco');
	const ID = '3f2b8c1e-9a4d-4e57-8b6f-0c1d2e3f4a5b';

	it('a rota escrita é só ela mesma', () => {
		expect(combina('/eventos', '/eventos')).toBe(true);
		expect(combina('/eventos', '/eventos/calendario')).toBe(false);
	});

	it('a página de um encontro, de um subgrupo ou de uma pessoa vale para qualquer um deles', () => {
		expect(combina({ de: 'encontro' }, `/eventos/${ID}`)).toBe(true);
		expect(combina({ de: 'subgrupo' }, `/grupos/${ID}`)).toBe(true);
		expect(combina({ de: 'pessoa' }, `/pessoas/${ID}`)).toBe(true);
	});

	it('uma página irmã, ou de dentro dela, não é ela', () => {
		expect(combina({ de: 'encontro' }, '/eventos/calendario')).toBe(false);
		expect(combina({ de: 'encontro' }, `/eventos/${ID}/editar`)).toBe(false);
		expect(combina({ de: 'encontro' }, `/pessoas/${ID}`)).toBe(false);
	});
});
