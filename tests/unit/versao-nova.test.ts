/** A versão nova baixa em segundo plano e entra na próxima troca de tela. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const update = vi.fn(async () => {});
/** O que o navegador tem: um service worker por versão do app. */
let container: {
	controller: object | null;
	addEventListener: (tipo: string, ouvinte: () => void) => void;
	getRegistration: () => Promise<unknown>;
};
let aoTrocar: () => void;
const assume = (versao: number) => {
	container.controller = { versao };
	aoTrocar();
};

const troca = (type: string, de: string, para: string) =>
	({
		type,
		from: { url: new URL(de, 'https://eagles.teste') },
		to: { url: new URL(para, 'https://eagles.teste') }
	}) as never;

/** O módulo guarda quem cuidava da página quando ela abriu. */
async function abrirPagina() {
	vi.resetModules();
	return import('../../src/lib/versao-nova');
}

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-12-28T12:00:00Z') });
	update.mockClear();
	container = {
		controller: { versao: 1 },
		addEventListener: (_, ouvinte) => (aoTrocar = ouvinte),
		getRegistration: async () => ({ update })
	};
	vi.stubGlobal('navigator', { serviceWorker: container });
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('a hora de entrar', () => {
	it('sem versão nova, as telas trocam como sempre', async () => {
		const { entraVersaoNova } = await abrirPagina();
		expect(entraVersaoNova(troca('link', '/inicio', '/eventos'))).toBe(false);
	});

	it('com a nova pronta, o toque num link para outra tela abre do zero', async () => {
		const { entraVersaoNova } = await abrirPagina();
		assume(2);
		expect(entraVersaoNova(troca('link', '/inicio', '/eventos'))).toBe(true);
	});

	it('trocar de aba, voltar ou ser levado depois de salvar não recarrega', async () => {
		const { entraVersaoNova } = await abrirPagina();
		assume(2);
		expect(entraVersaoNova(troca('link', '/eventos', '/eventos?ver=mes'))).toBe(false);
		expect(entraVersaoNova(troca('popstate', '/eventos', '/inicio'))).toBe(false);
		expect(entraVersaoNova(troca('goto', '/eventos/novo', '/eventos/1'))).toBe(false);
	});

	it('na primeira visita, o app que acabou de ser guardado é o mesmo que está aberto', async () => {
		container.controller = null;
		const { entraVersaoNova } = await abrirPagina();
		assume(1);
		expect(entraVersaoNova(troca('link', '/inicio', '/eventos'))).toBe(false);
		assume(2);
		expect(entraVersaoNova(troca('link', '/inicio', '/eventos'))).toBe(true);
	});

	it('navegador sem service worker segue como sempre', async () => {
		vi.stubGlobal('navigator', {});
		const { entraVersaoNova, procurarVersaoNova } = await abrirPagina();
		expect(entraVersaoNova(troca('link', '/inicio', '/eventos'))).toBe(false);
		vi.advanceTimersByTime(3_600_000);
		expect(() => procurarVersaoNova()).not.toThrow();
	});
});

it('quem deixa o app aberto procura a versão nova no máximo uma vez por hora', async () => {
	const { procurarVersaoNova } = await abrirPagina();
	const procurar = async () => {
		procurarVersaoNova();
		await Promise.resolve();
		await Promise.resolve();
	};
	// Ao abrir, o próprio navegador já procurou.
	await procurar();
	expect(update).not.toHaveBeenCalled();
	vi.advanceTimersByTime(3_600_000);
	await procurar();
	await procurar();
	expect(update).toHaveBeenCalledTimes(1);
});
