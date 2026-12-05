import { describe, expect, it } from 'vitest';
import { contaPorMetodo, descricaoAutomatica } from '../../src/lib/server/financeiro/lancamento';

const conta = (id: string, kind: string, active = true) => ({ id, kind, active });
const CONTAS = [conta('c-banco', 'banco'), conta('c-especie', 'especie')];

describe('contaPorMetodo: a conta vem da forma de pagamento', () => {
	it('dinheiro vai para a espécie', () => {
		expect(contaPorMetodo(CONTAS, 'especie')).toEqual({ contaId: 'c-especie' });
	});

	it('pix vai para a conta', () => {
		expect(contaPorMetodo(CONTAS, 'pix')).toEqual({ contaId: 'c-banco' });
	});

	it('o caixa conta como espécie', () => {
		expect(
			contaPorMetodo([conta('c-banco', 'banco'), conta('c-caixa', 'caixa')], 'especie')
		).toEqual({ contaId: 'c-caixa' });
	});

	it('duas contas de banco ficam ambíguas', () => {
		expect(contaPorMetodo([...CONTAS, conta('c-pix', 'pix')], 'cartao')).toEqual({
			erro: 'ambigua'
		});
	});

	it('conta desativada não conta', () => {
		expect(contaPorMetodo([...CONTAS, conta('c-velha', 'banco', false)], 'transferencia')).toEqual({
			contaId: 'c-banco'
		});
	});

	it('sem contas, fica sem conta', () => {
		expect(contaPorMetodo([], 'pix')).toEqual({ contaId: null });
	});
});

describe('descricaoAutomatica: a descrição em branco que o servidor escreve', () => {
	it('contribuição mensal diz o mês', () => {
		expect(
			descricaoAutomatica({ categoriaNome: 'Contribuições', mensal: true, mes: '2026-12' })
		).toBe('Contribuição de dezembro/2026');
	});

	it('com evento, a categoria e o título do evento', () => {
		expect(
			descricaoAutomatica({
				categoriaNome: 'Vendas',
				mensal: false,
				eventoTitulo: 'Bazar de dezembro'
			})
		).toBe('Vendas: Bazar de dezembro');
	});

	it('sem nada, o nome da categoria', () => {
		expect(descricaoAutomatica({ categoriaNome: 'Materiais', mensal: false })).toBe('Materiais');
	});
});
