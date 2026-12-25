/** O "voltar" do Android é um pedido de fechar: fecha o índice aberto no meio, e depois o tour. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aoPedirParaFechar } from '../../src/lib/tour/voltar';

describe('o pedido de fechar do aparelho', () => {
	const criados: Vigia[] = [];
	class Vigia extends EventTarget {
		destroy = vi.fn();
		constructor() {
			super();
			criados.push(this);
		}
		/** Como o navegador faz: pergunta antes, e só fecha se ninguém segurar. */
		pedir(): void {
			if (this.dispatchEvent(new Event('cancel', { cancelable: true }))) {
				this.dispatchEvent(new Event('close'));
			}
		}
	}

	beforeEach(() => {
		criados.length = 0;
		vi.stubGlobal('CloseWatcher', Vigia);
	});
	afterEach(() => vi.unstubAllGlobals());

	it('sem nada aberto no meio, fecha', () => {
		const fechar = vi.fn();
		aoPedirParaFechar({ antes: () => false, fechar });
		criados[0]!.pedir();
		expect(fechar).toHaveBeenCalledOnce();
	});

	it('com o índice aberto, só ele fecha, e o pedido seguinte fecha o tour', () => {
		const fechar = vi.fn();
		let indice = true;
		aoPedirParaFechar({
			antes: () => {
				const estava = indice;
				indice = false;
				return estava;
			},
			fechar
		});
		criados[0]!.pedir();
		expect(fechar).not.toHaveBeenCalled();
		criados[0]!.pedir();
		expect(fechar).toHaveBeenCalledOnce();
	});

	it('ao sair, solta o vigia', () => {
		const soltar = aoPedirParaFechar({ antes: () => false, fechar: vi.fn() });
		soltar();
		expect(criados[0]!.destroy).toHaveBeenCalledOnce();
	});

	it('num navegador sem o recurso, não faz nada', () => {
		vi.stubGlobal('CloseWatcher', undefined);
		expect(() => aoPedirParaFechar({ antes: () => false, fechar: vi.fn() })()).not.toThrow();
	});
});
