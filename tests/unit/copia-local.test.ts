import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** O IndexedDB do aparelho, na memória. */
const guardado = new Map<string, { dado: unknown; atualizadoEm: number }>();
vi.mock('../../src/lib/cache/indexeddb', () => ({
	cacheSalvar: async (_store: string, chave: string, dado: unknown) =>
		void guardado.set(chave, { dado, atualizadoEm: Date.now() }),
	cacheLer: async (_store: string, chave: string) => guardado.get(chave) ?? null,
	cacheLimparTudo: async () => guardado.clear()
}));

const apiFetch = vi.fn<(caminho: string) => Promise<Response>>();
vi.mock('$lib/api', () => ({ apiFetch: (caminho: string) => apiFetch(caminho) }));

import {
	abrirComCopia,
	buscarComCache,
	esquecerPedidos,
	limparCacheLocal,
	maisNovo,
	mesmaPessoa,
	sincronizarEspecialidades
} from '../../src/lib/cache/sync';
import { SEM_CONEXAO, SEM_RESPOSTA } from '../../src/lib/pedir';

const FULANO = { nome: 'Fulano de Tal' };
const BELTRANA = { nome: 'Beltrana Moura' };

const internet = (onLine: boolean) => vi.stubGlobal('navigator', { onLine });
const responde = (dados: unknown) => async () => Response.json(dados);
const servidorFora = async () => new Response('', { status: 503 });
const semSinal = () => Promise.reject(new TypeError('Failed to fetch'));
/** A resposta que só chega quando o teste manda. */
function respostaPresa(dados: unknown): () => void {
	let entregar = () => {};
	apiFetch.mockImplementationOnce(
		() => new Promise((ok) => (entregar = () => ok(Response.json(dados))))
	);
	return () => entregar();
}

const SABADO = new Date('2026-12-19T10:00:00Z');
const OUTRO_SABADO = new Date('2026-12-26T18:00:00Z');

/** Alguém entrou no app neste aparelho. */
const comSessao = (token: string | null) => vi.stubGlobal('localStorage', { getItem: () => token });

beforeEach(() => {
	vi.useFakeTimers({ now: SABADO });
	internet(true);
	comSessao('token');
	guardado.clear();
	apiFetch.mockReset();
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('sem internet, a última cópia', () => {
	it('vale mesmo dias depois, e diz de quando é', async () => {
		apiFetch.mockImplementation(responde(FULANO));
		expect(await buscarComCache('/api/inicio')).toEqual({ dados: FULANO });

		vi.setSystemTime(OUTRO_SABADO);
		internet(false);
		expect(await buscarComCache('/api/inicio')).toEqual({
			dados: FULANO,
			copiaDe: +SABADO,
			falha: SEM_CONEXAO
		});
	});

	it('serve também quando a rede cai no meio ou o servidor falha', async () => {
		apiFetch.mockImplementation(responde(FULANO));
		await buscarComCache('/api/pessoas/me');
		const copia = { dados: FULANO, copiaDe: +SABADO };
		apiFetch.mockImplementationOnce(semSinal);
		expect(await buscarComCache('/api/pessoas/me')).toEqual({ ...copia, falha: SEM_CONEXAO });
		apiFetch.mockImplementationOnce(servidorFora);
		expect(await buscarComCache('/api/pessoas/me')).toEqual({ ...copia, falha: SEM_RESPOSTA });
	});

	it('sem cópia nenhuma, diz se faltou a internet ou o servidor', async () => {
		apiFetch.mockImplementationOnce(servidorFora);
		await expect(buscarComCache('/api/inicio')).rejects.toThrow(SEM_RESPOSTA);
		internet(false);
		await expect(buscarComCache('/api/inicio')).rejects.toThrow(SEM_CONEXAO);
	});

	it('com sinal fraco, o aparelho se diz conectado, mas o que faltou foi a internet', async () => {
		apiFetch.mockImplementationOnce(semSinal);
		await expect(buscarComCache('/api/inicio')).rejects.toThrow(SEM_CONEXAO);
	});
});

describe('ao abrir uma tela com a internet lenta', () => {
	/** Já houve uma visita antes: a cópia dela está no aparelho. */
	async function comCopia(dados: unknown = FULANO) {
		apiFetch.mockImplementationOnce(responde(dados));
		await buscarComCache('/api/inicio');
		vi.setSystemTime(OUTRO_SABADO);
	}
	/** A leitura do aparelho termina antes de qualquer resposta. */
	const lerAparelho = () => vi.advanceTimersByTimeAsync(0);

	it('a última cópia aparece na hora, com a data dela, e a resposta entra quando chega', async () => {
		await comCopia();
		const entregar = respostaPresa(BELTRANA);
		const mostrarCopia = vi.fn();
		const pedido = abrirComCopia('/api/inicio', mostrarCopia);
		await lerAparelho();
		expect(mostrarCopia).toHaveBeenCalledWith({ dados: FULANO, copiaDe: +SABADO });
		entregar();
		expect(await pedido).toEqual({ dados: BELTRANA });
		expect(mostrarCopia).toHaveBeenCalledTimes(1);
	});

	it('na primeira visita não há cópia: só a resposta', async () => {
		apiFetch.mockImplementation(responde(FULANO));
		const mostrarCopia = vi.fn();
		expect(await abrirComCopia('/api/inicio', mostrarCopia)).toEqual({ dados: FULANO });
		await lerAparelho();
		expect(mostrarCopia).not.toHaveBeenCalled();
	});

	it('se a resposta não vem, o fim é a cópia, que diz de quando é', async () => {
		await comCopia();
		apiFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
		expect(await abrirComCopia('/api/inicio', () => {})).toEqual({
			dados: FULANO,
			copiaDe: +SABADO,
			falha: SEM_CONEXAO
		});
	});

	it('sem internet, a cópia já é a resposta: a tela não troca duas vezes', async () => {
		await comCopia();
		internet(false);
		const mostrarCopia = vi.fn();
		const { copiaDe } = await abrirComCopia('/api/inicio', mostrarCopia);
		await lerAparelho();
		expect(copiaDe).toBe(+SABADO);
		expect(mostrarCopia).not.toHaveBeenCalled();
	});

	it('quem saiu enquanto o aparelho lia não aparece para quem entra', async () => {
		await comCopia();
		respostaPresa(BELTRANA);
		const mostrarCopia = vi.fn();
		void abrirComCopia('/api/inicio', mostrarCopia);
		void limparCacheLocal();
		await lerAparelho();
		expect(mostrarCopia).not.toHaveBeenCalled();
	});
});

describe('ao se atualizar, a tela', () => {
	const copia = { dados: FULANO, copiaDe: +SABADO, falha: SEM_RESPOSTA };

	it('que já mostra o de agora não troca pela última cópia: diz o que faltou', () => {
		expect(() => maisNovo(copia, true)).toThrow(SEM_RESPOSTA);
		expect(() => maisNovo({ ...copia, falha: SEM_CONEXAO }, true)).toThrow(SEM_CONEXAO);
	});

	it('ainda vazia, ou com uma cópia, aceita a que houver', () => {
		expect(maisNovo(copia, false)).toBe(copia);
	});

	it('aceita sempre o que o servidor respondeu', () => {
		const resposta = { dados: BELTRANA };
		expect(maisNovo(resposta, true)).toBe(resposta);
	});
});

describe('o mesmo pedido ao mesmo tempo', () => {
	it('sai uma vez, e a resposta serve a todos', async () => {
		const entregar = respostaPresa(FULANO);
		const moldura = buscarComCache('/api/inicio');
		const tela = abrirComCopia('/api/inicio', () => {});
		entregar();
		expect(await moldura).toEqual({ dados: FULANO });
		expect(await tela).toEqual({ dados: FULANO });
		expect(apiFetch).toHaveBeenCalledTimes(1);
	});

	it('com a resposta entregue, o seguinte pede de novo', async () => {
		apiFetch.mockImplementation(responde(FULANO));
		await buscarComCache('/api/inicio');
		await buscarComCache('/api/inicio');
		expect(apiFetch).toHaveBeenCalledTimes(2);
	});

	it('depois de gravar algo, a resposta que já vinha é de antes: pede de novo', async () => {
		const entregar = respostaPresa(FULANO);
		const antes = buscarComCache('/api/inicio');
		esquecerPedidos();
		apiFetch.mockImplementationOnce(responde(BELTRANA));
		expect(await buscarComCache('/api/inicio')).toEqual({ dados: BELTRANA });
		entregar();
		await antes;
		// O pedido antigo, ao terminar, não apaga o registro do novo.
		expect(apiFetch).toHaveBeenCalledTimes(2);
	});

	it('quem entra depois não recebe o que a pessoa anterior pediu', async () => {
		respostaPresa(FULANO);
		void buscarComCache('/api/inicio').catch(() => {});
		await limparCacheLocal();
		apiFetch.mockImplementationOnce(responde(BELTRANA));
		expect(await buscarComCache('/api/inicio')).toEqual({ dados: BELTRANA });
	});
});

describe('quem sai da conta não deixa nada', () => {
	it('a resposta que chega depois da saída não é guardada nem devolvida', async () => {
		const entregar = respostaPresa(FULANO);
		const pedido = buscarComCache('/api/inicio');
		const aindaVale = mesmaPessoa();
		await limparCacheLocal();
		entregar();
		await expect(pedido).rejects.toThrow();
		expect(guardado.size).toBe(0);
		expect(aindaVale()).toBe(false);
		expect(mesmaPessoa()()).toBe(true);
	});

	it('se o app fechou antes de apagar a cópia, ela não aparece para quem abre sem entrar', async () => {
		apiFetch.mockImplementationOnce(responde(FULANO));
		await buscarComCache('/api/inicio');
		comSessao(null);
		const mostrarCopia = vi.fn();
		apiFetch.mockResolvedValue(new Response('', { status: 401 }));
		await expect(abrirComCopia('/api/inicio', mostrarCopia)).rejects.toThrow(SEM_RESPOSTA);
		internet(false);
		await expect(buscarComCache('/api/inicio')).rejects.toThrow(SEM_CONEXAO);
		expect(mostrarCopia).not.toHaveBeenCalled();
	});

	it('o pedido de quem saiu também não recebe a cópia de quem entrou', async () => {
		let falhar = () => {};
		apiFetch.mockImplementationOnce(
			() => new Promise((_, erro) => (falhar = () => erro(new TypeError('Failed to fetch'))))
		);
		const pedido = buscarComCache('/api/inicio');
		await limparCacheLocal();
		apiFetch.mockImplementation(responde(BELTRANA));
		await buscarComCache('/api/inicio');
		falhar();
		await expect(pedido).rejects.toThrow();
		expect(guardado.get('/api/inicio')?.dado).toEqual(BELTRANA);
	});

	it('a renovação de quando a internet volta também não guarda', async () => {
		const entregas = ['perfil', 'aparelhos', 'início'].map((dado) => respostaPresa({ dado }));
		const renovacao = sincronizarEspecialidades();
		await limparCacheLocal();
		entregas.forEach((entregar) => entregar());
		await renovacao;
		expect(guardado.size).toBe(0);
	});
});
