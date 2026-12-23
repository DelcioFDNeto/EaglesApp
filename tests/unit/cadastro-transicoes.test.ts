import { describe, expect, it, vi } from 'vitest';
import { deslocamento, sairEtapa, sairNota } from '../../src/lib/cadastro/transicoes';

/** Congelado: a saída não pode deixar marca no elemento, e escrever nele lança erro. */
const no = () => Object.freeze({ setAttribute: vi.fn(), inert: false }) as unknown as HTMLElement;

describe('troca de etapa do cadastro (sentido em que a pessoa anda)', () => {
	it('frente entra pela direita e sai pela esquerda', () => {
		expect(deslocamento('frente')).toBe('24px');
		expect(sairEtapa(no(), { direcao: 'frente' }).css!(0, 1)).toContain('translateX(-24px)');
	});

	it('tras inverte', () => {
		expect(deslocamento('tras')).toBe('-24px');
		expect(sairEtapa(no(), { direcao: 'tras' }).css!(0, 1)).toContain('translateX(24px)');
	});

	it('sair é mais rápido que entrar (260 ms): a tela já mudou, ninguém espera', () => {
		expect(sairEtapa(no(), { direcao: 'frente' }).duration).toBe(140);
		expect(sairEtapa(no(), { direcao: 'frente' }).css!(1, 0)).toContain('translateX(0px)');
	});

	it('movimento reduzido só esmaece', () => {
		expect(deslocamento('frente', true)).toBe('0px');
		expect(sairEtapa(no(), { direcao: 'frente', reduzido: true }).css!(0.5, 0.5)).not.toContain(
			'translate'
		);
	});

	it('não marca a etapa que sai: quem volta no meio da saída reencontra a mesma', () => {
		const n = no();
		sairEtapa(n, { direcao: 'frente' });
		sairNota(n);
		expect(n.setAttribute).not.toHaveBeenCalled();
	});

	it('o aviso corrigido só esmaece, em 120 ms', () => {
		const saida = sairNota(no());
		expect(saida.duration).toBe(120);
		expect(saida.css!(0.5, 0.5)).not.toContain('translate');
	});
});
