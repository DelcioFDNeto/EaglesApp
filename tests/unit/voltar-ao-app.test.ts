/**
 * A tela aberta se atualiza quando a pessoa volta ao app ou quando a internet volta, sem atrapalhar
 * quem está no meio de alguma coisa.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const atualizarMenu = vi.fn();
const procurarVersaoNova = vi.fn();
vi.mock('../../src/lib/sessao.svelte', () => ({ sessao: { atualizar: () => atualizarMenu() } }));
vi.mock('../../src/lib/versao-nova', () => ({ procurarVersaoNova: () => procurarVersaoNova() }));

import { aoMudar, avisarMudanca, ouvirVolta } from '../../src/lib/mudancas';

let ouvintes: Map<string, () => void>;
let tela: { visibilityState: string; janela: boolean; campo: string | null };
let parar: Array<() => void>;

/** Abre uma tela do app e devolve o que ela faz quando os dados podem ter mudado. */
function abrirTela() {
	const recarregar = vi.fn();
	parar.push(aoMudar(recarregar));
	return recarregar;
}
const sair = () => {
	tela.visibilityState = 'hidden';
	ouvintes.get('visibilitychange')!();
};
const voltar = () => {
	tela.visibilityState = 'visible';
	ouvintes.get('visibilitychange')!();
};
const internetVoltou = () => ouvintes.get('online')!();
const passar = (segundos: number) => vi.advanceTimersByTime(segundos * 1000);

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-12-28T15:00:00Z') });
	atualizarMenu.mockClear();
	procurarVersaoNova.mockClear();
	ouvintes = new Map();
	tela = { visibilityState: 'visible', janela: false, campo: null };
	const ouvir = {
		addEventListener: (tipo: string, ouvinte: () => void) => void ouvintes.set(tipo, ouvinte),
		removeEventListener: (tipo: string) => void ouvintes.delete(tipo)
	};
	vi.stubGlobal('window', ouvir);
	vi.stubGlobal('navigator', { onLine: true });
	vi.stubGlobal('document', {
		...ouvir,
		get visibilityState() {
			return tela.visibilityState;
		},
		querySelector: () => (tela.janela ? {} : null),
		get activeElement() {
			return { matches: (quais: string) => tela.campo !== null && quais.includes(tela.campo) };
		}
	});
	parar = [ouvirVolta()];
});
afterEach(() => {
	parar.forEach((p) => p());
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('voltar ao app', () => {
	it('depois de meio minuto fora, a tela e o menu se atualizam', () => {
		const recarregar = abrirTela();
		sair();
		passar(30);
		voltar();
		passar(1);
		expect(recarregar.mock.calls).toEqual([[false]]);
		expect(atualizarMenu).toHaveBeenCalledTimes(1);
		expect(procurarVersaoNova).toHaveBeenCalledTimes(1);
	});

	it('ida rápida a outro app não pede nada', () => {
		const recarregar = abrirTela();
		sair();
		passar(29);
		voltar();
		passar(1);
		expect(recarregar).not.toHaveBeenCalled();
		expect(atualizarMenu).not.toHaveBeenCalled();
	});

	it('quando a internet volta, também se atualiza', () => {
		const recarregar = abrirTela();
		internetVoltou();
		passar(1);
		expect(recarregar).toHaveBeenCalledTimes(1);
	});

	it('voltar e a internet voltar juntos é uma vez só', () => {
		const recarregar = abrirTela();
		sair();
		passar(60);
		voltar();
		internetVoltou();
		passar(1);
		expect(recarregar).toHaveBeenCalledTimes(1);
	});

	it.each([
		['uma janela aberta', () => (tela.janela = true)],
		['um campo em uso', () => (tela.campo = 'textarea')]
	])('com %s, espera a próxima volta', (_caso, ocupar) => {
		const recarregar = abrirTela();
		ocupar();
		sair();
		passar(60);
		voltar();
		passar(1);
		expect(recarregar).not.toHaveBeenCalled();

		tela.janela = false;
		tela.campo = null;
		sair();
		passar(60);
		voltar();
		passar(1);
		expect(recarregar).toHaveBeenCalledTimes(1);
	});

	it('sem internet não tenta: quem cuida é a volta dela', () => {
		const recarregar = abrirTela();
		vi.stubGlobal('navigator', { onLine: false });
		sair();
		passar(60);
		voltar();
		passar(1);
		expect(recarregar).not.toHaveBeenCalled();

		vi.stubGlobal('navigator', { onLine: true });
		internetVoltou();
		passar(1);
		expect(recarregar).toHaveBeenCalledTimes(1);
	});

	it('a internet que volta com o app escondido fica para quando a pessoa abrir', () => {
		const recarregar = abrirTela();
		sair();
		internetVoltou();
		passar(60);
		expect(recarregar).not.toHaveBeenCalled();
		voltar();
		passar(1);
		expect(recarregar).toHaveBeenCalledTimes(1);
	});

	it('a tela que a pessoa abriu logo ao voltar já veio nova', () => {
		const deAntes = abrirTela();
		sair();
		passar(60);
		voltar();
		parar.pop()!();
		const nova = abrirTela();
		passar(1);
		expect(deAntes).not.toHaveBeenCalled();
		expect(nova).not.toHaveBeenCalled();
	});
});

describe('algo mudou por cima da tela', () => {
	it('a tela e o menu se atualizam na hora, mesmo com a janela que mudou ainda aberta', () => {
		const recarregar = abrirTela();
		tela.janela = true;
		avisarMudanca();
		expect(recarregar.mock.calls).toEqual([[true]]);
		expect(atualizarMenu).toHaveBeenCalledTimes(1);
	});
});
