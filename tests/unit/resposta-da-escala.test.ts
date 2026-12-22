/** Resposta de quem está na escala: o que cada combinação quer dizer. */
import { describe, expect, it } from 'vitest';
import {
	linhasDaEscala,
	precisaDeOutraPessoa,
	situacaoNaEscala
} from '../../src/lib/shared/escala';

const item = (dados: Partial<Parameters<typeof situacaoNaEscala>[0]> = {}) => ({
	status: 'confirmada',
	personId: 'p1',
	resposta: null,
	...dados
});

describe('situação de quem está na escala', () => {
	it.each([
		['posso', null, 'pode'],
		['nao_posso', null, 'nao_pode'],
		[null, null, 'sem_resposta'],
		[null, 'confirmado', 'sem_resposta'],
		[null, 'talvez', 'sem_resposta'],
		[null, 'nao_vou', 'nao_vai']
	])('disse %j da função e %j do encontro: %s', (resposta, presenca, esperada) => {
		expect(situacaoNaEscala(item({ resposta }), presenca)).toBe(esperada);
	});

	it('o que a pessoa disse da função vale mais que a presença', () => {
		expect(situacaoNaEscala(item({ resposta: 'posso' }), 'nao_vou')).toBe('pode');
		expect(situacaoNaEscala(item({ resposta: 'nao_posso' }), 'confirmado')).toBe('nao_pode');
	});

	it('proposta ainda não foi perguntada, mas o "Não vou" já conta', () => {
		expect(situacaoNaEscala(item({ status: 'proposta' }), null)).toBeNull();
		expect(situacaoNaEscala(item({ status: 'proposta' }), 'confirmado')).toBeNull();
		expect(situacaoNaEscala(item({ status: 'proposta' }), 'nao_vou')).toBe('nao_vai');
	});

	it('nome digitado, função cumprida e função trocada não têm situação', () => {
		expect(situacaoNaEscala(item({ personId: null }), null)).toBeNull();
		for (const status of ['cumprida', 'trocada']) {
			expect(situacaoNaEscala(item({ status, resposta: 'nao_posso' }), 'nao_vou')).toBeNull();
		}
	});

	it('encontro que já foi ou foi cancelado: só fica quem não podia', () => {
		const depois = (resposta: string | null, presenca: string | null) =>
			situacaoNaEscala(item({ resposta }), presenca, false);
		expect(depois('nao_posso', null)).toBe('nao_pode');
		expect(depois(null, 'nao_vou')).toBe('nao_vai');
		expect(depois('posso', null)).toBeNull();
		expect(depois(null, null)).toBeNull();
	});

	it('só quem não pode ou não vai pede outra pessoa', () => {
		expect(precisaDeOutraPessoa('nao_pode')).toBe(true);
		expect(precisaDeOutraPessoa('nao_vai')).toBe(true);
		for (const outra of ['pode', 'sem_resposta', null, undefined] as const) {
			expect(precisaDeOutraPessoa(outra)).toBe(false);
		}
	});
});

describe('a escala no texto do grupo', () => {
	const linha = (
		responsabilidadeNome: string,
		pessoaNome: string,
		dados: { status?: string; situacao?: 'pode' | 'nao_pode' | 'nao_vai' | null } = {}
	) => ({ responsabilidadeNome, pessoaNome, status: 'confirmada', ...dados });

	it('uma linha por pessoa, na ordem, sem quem foi trocado', () => {
		expect(
			linhasDaEscala([
				linha('Mensagem', 'Ana', { situacao: 'pode' }),
				linha('Louvor', 'Bia', { status: 'trocada' }),
				linha('Louvor', 'Caio'),
				linha('Louvor', 'Duda', { status: 'proposta' })
			])
		).toEqual(['• Mensagem: Ana', '• Louvor: Caio', '• Louvor: Duda (proposta)']);
	});

	it('quem não pode fica de fora; sem mais ninguém, a função fica a definir', () => {
		expect(
			linhasDaEscala([
				linha('Louvor', 'Ana', { situacao: 'nao_pode' }),
				linha('Louvor', 'Bia', { situacao: 'nao_vai' }),
				linha('Mensagem', 'Caio', { situacao: 'nao_pode' }),
				linha('Mensagem', 'Duda', { situacao: 'pode' })
			])
		).toEqual(['• Louvor: a definir', '• Mensagem: Duda']);
	});
});
