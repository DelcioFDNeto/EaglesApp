import { describe, expect, it, vi } from 'vitest';
import { entrarEtapa, sairEtapa } from '../../src/lib/cadastro/transicoes';

/** Nó mínimo: só o que a transição de saída mexe (atributo e `inert`). */
const no = () => ({ setAttribute: vi.fn(), inert: false }) as unknown as HTMLElement;

describe('troca de etapa do cadastro (sentido em que a pessoa anda)', () => {
	it('frente entra pela direita e sai pela esquerda', () => {
		expect(entrarEtapa(no(), { direcao: 'frente' }).css!(0, 1)).toContain('translateX(40px)');
		expect(sairEtapa(no(), { direcao: 'frente' }).css!(0, 1)).toContain('translateX(-32px)');
	});

	it('tras inverte', () => {
		expect(entrarEtapa(no(), { direcao: 'tras' }).css!(0, 1)).toContain('translateX(-40px)');
		expect(sairEtapa(no(), { direcao: 'tras' }).css!(0, 1)).toContain('translateX(32px)');
	});

	it('no fim da entrada a etapa fica no lugar, sem deslocamento', () => {
		expect(entrarEtapa(no(), { direcao: 'frente' }).css!(1, 0)).toContain('translateX(0px)');
	});

	it('movimento reduzido só esmaece', () => {
		expect(entrarEtapa(no(), { direcao: 'frente', reduzido: true }).css!(0.5, 0.5)).not.toContain(
			'translate'
		);
		expect(sairEtapa(no(), { direcao: 'frente', reduzido: true }).css!(0.5, 0.5)).not.toContain(
			'translate'
		);
	});

	it('a etapa que sai fica inerte e fora do leitor de tela', () => {
		const n = no();
		sairEtapa(n, { direcao: 'frente' });
		expect(n.setAttribute).toHaveBeenCalledWith('aria-hidden', 'true');
		expect((n as unknown as { inert: boolean }).inert).toBe(true);
	});
});
