import { describe, expect, it } from 'vitest';
import { ordemDosPedidos } from '../../src/lib/ordem-dos-pedidos';

describe('respostas na ordem dos pedidos', () => {
	it('na ordem certa, toda resposta vale', () => {
		const pedir = ordemDosPedidos();
		const primeira = pedir();
		const segunda = pedir();
		expect(primeira()).toBe(true);
		expect(segunda()).toBe(true);
	});

	it('a resposta antiga que chega depois da nova não vale mais', () => {
		const pedir = ordemDosPedidos();
		const primeira = pedir();
		const segunda = pedir();
		expect(segunda()).toBe(true);
		expect(primeira()).toBe(false);
	});

	it('se a nova falha e não chega, a anterior ainda vale', () => {
		const pedir = ordemDosPedidos();
		const primeira = pedir();
		pedir();
		expect(primeira()).toBe(true);
	});

	it('o mesmo pedido pode trazer mais de uma resposta', () => {
		const pedir = ordemDosPedidos();
		const vale = pedir();
		expect(vale()).toBe(true);
		expect(vale()).toBe(true);
	});

	it('uma mudança feita na tela deixa para trás o que já estava pedido', () => {
		const pedir = ordemDosPedidos();
		const antes = pedir();
		pedir()();
		expect(antes()).toBe(false);
		expect(pedir()()).toBe(true);
	});

	it('cada lista tem a sua ordem', () => {
		const uma = ordemDosPedidos();
		const outra = ordemDosPedidos();
		const antiga = uma();
		outra()();
		expect(antiga()).toBe(true);
	});
});
