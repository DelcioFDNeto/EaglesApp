import { describe, expect, it } from 'vitest';
import { estadoInicial, montarPedido, valorComMinimo } from '../../src/lib/financeiro/formulario';

const ctx = {
	categoriaMensalId: 'cat-mensal',
	categoriaVendasId: 'cat-vendas',
	hoje: '2026-12-05'
};

describe('pedido da folha de lançamento', () => {
	it('contribuição de dois meses vira um pedido com os dois meses, sem data quando é hoje', () => {
		const r = montarPedido(
			{
				...estadoInicial(ctx),
				categoriaId: 'cat-mensal',
				valorTexto: '30,00',
				pessoaId: 'p1',
				meses: ['2026-11', '2026-12']
			},
			ctx
		);
		expect(r).toEqual({
			ok: true,
			rota: '/api/financeiro/movimentacoes',
			corpo: {
				kind: 'entrada',
				categoryId: 'cat-mensal',
				amountCents: 3000,
				paymentMethod: 'pix',
				personId: 'p1',
				referenceMonths: ['2026-11', '2026-12']
			}
		});
	});
	it('data de ontem vai ao meio-dia de Brasília', () => {
		const r = montarPedido(
			{ ...estadoInicial(ctx), categoriaId: 'cat-x', valorTexto: '10', data: '2026-12-04' },
			ctx
		);
		expect(r.ok && r.corpo.occurredAt).toBe('2026-12-04T15:00:00.000Z');
	});
	it('venda com Pix e dinheiro vira duas partes', () => {
		const r = montarPedido(
			{
				...estadoInicial(ctx),
				categoriaId: 'cat-vendas',
				pixTexto: '120,00',
				dinheiroTexto: '80,00',
				eventoId: 'ev1'
			},
			ctx
		);
		expect(r.ok && r.corpo).toMatchObject({
			partes: [
				{ paymentMethod: 'pix', amountCents: 12000 },
				{ paymentMethod: 'especie', amountCents: 8000 }
			],
			eventId: 'ev1'
		});
		expect(r.ok && 'amountCents' in r.corpo).toBe(false);
	});
	it('venda só em dinheiro vira uma parte', () => {
		const r = montarPedido(
			{ ...estadoInicial(ctx), categoriaId: 'cat-vendas', dinheiroTexto: '80' },
			ctx
		);
		expect(r.ok && r.corpo.partes).toEqual([{ paymentMethod: 'especie', amountCents: 8000 }]);
	});
	it('entre contas vai para a rota própria', () => {
		const r = montarPedido(
			{
				...estadoInicial(ctx),
				tipo: 'entre_contas',
				valorTexto: '80,00',
				deContaId: 'c-esp',
				paraContaId: 'c-conta'
			},
			ctx
		);
		expect(r).toEqual({
			ok: true,
			rota: '/api/financeiro/transferencias',
			corpo: { deContaId: 'c-esp', paraContaId: 'c-conta', amountCents: 8000 }
		});
	});
	it('valor com milhar e vírgula', () => {
		const r = montarPedido(
			{ ...estadoInicial(ctx), categoriaId: 'cat-x', valorTexto: '1.200,50' },
			ctx
		);
		expect(r.ok && r.corpo.amountCents).toBe(120050);
	});
	it('descrição em branco não vai no pedido', () => {
		const r = montarPedido(
			{ ...estadoInicial(ctx), categoriaId: 'cat-x', valorTexto: '5', descricao: '  ' },
			ctx
		);
		expect(r.ok && 'description' in r.corpo).toBe(false);
	});
	it.each([
		[{ valorTexto: '0', categoriaId: 'cat-x' }, 'Informe um valor maior que zero.'],
		[{ valorTexto: '10', categoriaId: null }, 'Escolha uma categoria.'],
		[{ valorTexto: '10', categoriaId: 'cat-mensal', pessoaId: null }, 'Informe quem pagou.'],
		[
			{ valorTexto: '10', categoriaId: 'cat-mensal', pessoaId: 'p1', meses: [] },
			'Marque pelo menos um mês.'
		],
		[
			{ categoriaId: 'cat-vendas', pixTexto: '', dinheiroTexto: '' },
			'Informe o valor em Pix ou em dinheiro.'
		],
		[
			{ valorTexto: '10', categoriaId: 'cat-x', data: '2026-12-06' },
			'A data não pode ser no futuro.'
		],
		[
			{ tipo: 'entre_contas', valorTexto: '10', deContaId: 'a', paraContaId: 'a' },
			'Escolha duas contas diferentes.'
		]
	] as const)('recusa %o com "%s"', (parcial, erro) => {
		expect(montarPedido({ ...estadoInicial(ctx), ...parcial }, ctx)).toEqual({ ok: false, erro });
	});
});

describe('o mínimo de quem pagou no Valor', () => {
	it('entra no Valor vazio e fica marcado como preenchido pela folha', () => {
		expect(valorComMinimo('', null, 3000)).toEqual({ valorTexto: '30,00', preenchido: '30,00' });
	});

	it('não troca o valor que a pessoa digitou', () => {
		expect(valorComMinimo('50,00', null, 3000)).toEqual({ valorTexto: '50,00', preenchido: null });
	});

	it('trocar de pessoa troca o mínimo que a própria folha pôs', () => {
		expect(valorComMinimo('30,00', '30,00', 4000)).toEqual({
			valorTexto: '40,00',
			preenchido: '40,00'
		});
	});

	it('trocar para quem não tem mínimo limpa o que a folha pôs', () => {
		expect(valorComMinimo('30,00', '30,00', null)).toEqual({ valorTexto: '', preenchido: null });
	});

	it('sem mínimo, o valor digitado fica', () => {
		expect(valorComMinimo('25,00', null, null)).toEqual({ valorTexto: '25,00', preenchido: null });
	});
});
