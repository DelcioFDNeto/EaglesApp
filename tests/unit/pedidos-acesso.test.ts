import { describe, expect, it } from 'vitest';
import {
	errosDoPedido,
	formaDeResponder,
	type DadosDoPedido
} from '../../src/lib/cadastro/pedidos';
import { resumoDeCadastros } from '../../src/lib/cadastro/resumo';

const URL_FICHA = 'https://app.eagles.test/cadastro/abc123';

describe('pedido de acesso: o formulário', () => {
	const certo: DadosDoPedido = {
		nome: 'Fulano de Tal',
		email: 'fulano@exemplo.com',
		telefone: '',
		maior: true
	};

	it('aceita o pedido completo, com ou sem telefone', () => {
		expect(errosDoPedido(certo)).toEqual({});
		expect(errosDoPedido({ ...certo, telefone: '(91) 98888-0001' })).toEqual({});
	});

	it('aponta de uma vez tudo o que falta', () => {
		const erros = errosDoPedido({ nome: ' ', email: 'fulano', telefone: '98888', maior: false });
		expect(Object.keys(erros)).toEqual(['nome', 'email', 'telefone', 'maior']);
	});
});

describe('pedido de acesso: a resposta da liderança', () => {
	const pedido = { nome: 'fulano  de tal', email: 'fulano@exemplo.com' };

	it('com telefone, abre a conversa da pessoa no WhatsApp com a ficha pronta', () => {
		const { rotulo, href } = formaDeResponder({ ...pedido, telefone: '91988880001' }, URL_FICHA);
		expect(rotulo).toBe('Mandar ficha no WhatsApp');
		const url = new URL(href);
		expect(`${url.origin}${url.pathname}`).toBe('https://wa.me/5591988880001');
		expect(url.searchParams.get('text')).toContain(URL_FICHA);
		expect(url.searchParams.get('text')).toMatch(/^Oi, fulano! /);
	});

	it.each([[null], ['98888-0001'], ['ramal 12']])(
		'sem um telefone que sirva (%s), a ficha vai por e-mail',
		(telefone) => {
			const { rotulo, href } = formaDeResponder({ ...pedido, telefone }, URL_FICHA);
			expect(rotulo).toBe('Mandar ficha por e-mail');
			expect(href).toMatch(/^mailto:fulano@exemplo\.com\?subject=/);
			// Programas de e-mail mostram o "+" como está: o espaço vai como %20.
			expect(href).not.toContain('+');
			expect(decodeURIComponent(href)).toContain(URL_FICHA);
		}
	);
});

describe('resumo do que espera a liderança', () => {
	it.each([
		[1, 2, '1 pedido de acesso, 2 fichas'],
		[2, 1, '2 pedidos de acesso, 1 ficha'],
		[1, 0, '1 pedido de acesso'],
		[0, 1, '1 ficha'],
		[0, 0, '']
	])('%i pedidos e %i fichas: "%s"', (pedidos, fichas, texto) => {
		expect(resumoDeCadastros(pedidos, fichas)).toBe(texto);
	});
});
