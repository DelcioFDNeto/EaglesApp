/**
 * Os áudios da equipe tocam na cerimônia e nas prévias do cadastro. O que não vem é `null`, seja
 * porque o servidor recusou, seja porque a rede caiu: é o que essas telas sabem tratar.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, apiCache, buscarArrayBuffer, duranteASaida, gravacoes } from '../../src/lib/api';

const audio = '/api/arquivos/aplausos';
const responder = (resposta: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(resposta));

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('baixar um arquivo da equipe para tocar', () => {
	it('entrega o conteúdo do arquivo', async () => {
		responder(async () => new Response(new Uint8Array([1, 2, 3])));
		const dados = await buscarArrayBuffer(audio);
		expect([...new Uint8Array(dados!)]).toEqual([1, 2, 3]);
	});

	it.each([
		['o servidor recusa', async () => new Response(null, { status: 404 })],
		['a rede cai', async () => Promise.reject(new TypeError('Failed to fetch'))],
		[
			'a rede cai no meio do download',
			async () =>
				new Response(new ReadableStream({ start: (c) => c.error(new TypeError('network error')) }))
		]
	])('quando %s, volta null em vez de estourar', async (_caso, resposta) => {
		responder(resposta);
		expect(await buscarArrayBuffer(audio)).toBeNull();
	});
});

describe('com a conexão parada', () => {
	/** O servidor não responde: o pedido só acaba se alguém desistir dele. */
	const semResposta = () =>
		vi.stubGlobal(
			'fetch',
			vi.fn(
				(_url: string, { signal }: RequestInit) =>
					new Promise((_, erro) => signal?.addEventListener('abort', () => erro(signal.reason)))
			)
		);
	/** Como terminou, ou "esperando". */
	const como = (pedido: Promise<unknown>) => {
		let fim = 'esperando';
		pedido.then(
			() => (fim = 'respondeu'),
			() => (fim = 'desistiu')
		);
		return () => fim;
	};
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('a leitura desiste em 20 segundos, e a tela pode oferecer "Tentar de novo"', async () => {
		semResposta();
		const fim = como(api.get('/api/eventos'));
		await vi.advanceTimersByTimeAsync(19_000);
		expect(fim()).toBe('esperando');
		await vi.advanceTimersByTimeAsync(1_000);
		expect(fim()).toBe('desistiu');
	});

	it('gravar não tem prazo: desistir deixaria a dúvida se salvou', async () => {
		semResposta();
		const fim = como(api.post('/api/eventos', {}));
		await vi.advanceTimersByTimeAsync(120_000);
		expect(fim()).toBe('esperando');
	});

	it('um arquivo grande que já começou a vir não é cortado', async () => {
		let terminar = () => {};
		vi.stubGlobal(
			'fetch',
			vi.fn(async (_url: string, { signal }: RequestInit) => {
				return new Response(
					new ReadableStream({
						start(corpo) {
							signal?.addEventListener('abort', () => corpo.error(signal.reason));
							terminar = () => {
								corpo.enqueue(new Uint8Array([7]));
								corpo.close();
							};
						}
					})
				);
			})
		);
		const pedido = buscarArrayBuffer(audio);
		await vi.advanceTimersByTimeAsync(120_000);
		terminar();
		expect([...new Uint8Array((await pedido)!)]).toEqual([7]);
	});

	it('quem traz o próprio jeito de cancelar continua mandando nele', async () => {
		semResposta();
		const meu = new AbortController();
		const fim = como(api.get('/api/eventos', { signal: meu.signal }));
		await vi.advanceTimersByTimeAsync(120_000);
		expect(fim()).toBe('esperando');
		meu.abort();
		await vi.advanceTimersByTimeAsync(0);
		expect(fim()).toBe('desistiu');
	});
});

it('depois de gravar, quem busca o Início não recebe a resposta que já vinha de antes', async () => {
	const pedidos: string[] = [];
	vi.stubGlobal('navigator', { onLine: true });
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: string) => {
			pedidos.push(url);
			return pedidos.length === 1 ? new Promise<Response>(() => {}) : Response.json({});
		})
	);
	void apiCache.inicio();
	void apiCache.inicio();
	expect(pedidos).toEqual(['/api/inicio']);
	await api.post('/api/eventos/1/rsvp', {});
	await apiCache.inicio();
	expect(pedidos).toEqual(['/api/inicio', '/api/eventos/1/rsvp', '/api/inicio']);
});

it('conta o que está sendo gravado: no começo e no fim de cada pedido', async () => {
	let terminar = () => {};
	responder(() => new Promise((ok) => (terminar = () => ok(Response.json({})))));
	const antes = gravacoes();
	void api.get('/api/eventos');
	expect(gravacoes()).toBe(antes);

	const gravando = api.patch('/api/tarefas/1', {});
	expect(gravacoes()).toBe(antes + 1);
	terminar();
	await gravando;
	expect(gravacoes()).toBe(antes + 2);
});

describe('sessão encerrada (401)', () => {
	const abrir = async (pathname: string, search = '') => {
		const location = { pathname, search, hash: '', href: `${pathname}${search}` };
		vi.stubGlobal('window', { location });
		vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
		responder(async () => new Response(null, { status: 401 }));
		await api.get('/api/eventos/abc');
		return location.href;
	};

	it('manda para a entrada, que sabe para onde a pessoa ia', async () => {
		expect(await abrir('/eventos/abc', '?checkin=1')).toBe(
			`/entrar?destino=${encodeURIComponent('/eventos/abc?checkin=1')}`
		);
	});

	it('do Início, a entrada de sempre', async () => {
		expect(await abrir('/inicio')).toBe('/entrar');
	});

	it('na própria entrada, fica onde está', async () => {
		expect(await abrir('/entrar', '?destino=%2Feventos%2Fabc')).toBe(
			'/entrar?destino=%2Feventos%2Fabc'
		);
	});
});

/**
 * No aparelho de mais de uma pessoa: o pedido de quem saiu que ainda estava no caminho volta com
 * 401. Ele não pode levar quem entra à tela de quem saiu, nem encerrar a sessão dela.
 */
describe('recusa que chega depois de a sessão mudar', () => {
	const CHAVE = 'eagles_token';
	const NA_TELA_DE_QUEM_SAIU = '/pessoas/abc';

	function aparelho(token: string) {
		const guardado = new Map([[CHAVE, token]]);
		const location = {
			pathname: NA_TELA_DE_QUEM_SAIU,
			search: '',
			hash: '',
			href: NA_TELA_DE_QUEM_SAIU
		};
		vi.stubGlobal('window', { location });
		vi.stubGlobal('localStorage', {
			getItem: (c: string) => guardado.get(c) ?? null,
			setItem: (c: string, v: string) => guardado.set(c, v),
			removeItem: (c: string) => guardado.delete(c)
		});
		let recusar!: () => void;
		responder(
			() =>
				new Promise((resolve) => {
					recusar = () => resolve(new Response(null, { status: 401 }));
				})
		);
		return { guardado, location, recusar: () => recusar() };
	}

	it('depois de sair, não leva à entrada com o endereço de quem saiu', async () => {
		const { guardado, location, recusar } = aparelho('de-quem-saiu');
		const pedido = api.get('/api/notificacoes');
		guardado.delete(CHAVE);
		recusar();
		expect((await pedido).status).toBe(401);
		expect(location.href).toBe(NA_TELA_DE_QUEM_SAIU);
	});

	it('com outra pessoa já dentro, a sessão dela continua', async () => {
		const { guardado, location, recusar } = aparelho('de-quem-saiu');
		const pedido = api.get('/api/notificacoes');
		guardado.set(CHAVE, 'de-quem-entrou');
		recusar();
		await pedido;
		expect(guardado.get(CHAVE)).toBe('de-quem-entrou');
		expect(location.href).toBe(NA_TELA_DE_QUEM_SAIU);
	});

	it('no meio da saída, quem leva à entrada é a própria saída', async () => {
		const { location, recusar } = aparelho('de-quem-sai');
		await duranteASaida(async () => {
			const pedido = api.get('/api/notificacoes');
			recusar();
			await pedido;
		});
		expect(location.href).toBe(NA_TELA_DE_QUEM_SAIU);
	});

	it('acabada a saída, a sessão recusada volta a levar à entrada', async () => {
		const { location, recusar } = aparelho('vencido');
		await duranteASaida(async () => {
			throw new Error('a rede caiu');
		}).catch(() => {});
		const pedido = api.get('/api/notificacoes');
		recusar();
		await pedido;
		expect(location.href).toBe(`/entrar?destino=${encodeURIComponent(NA_TELA_DE_QUEM_SAIU)}`);
	});
});
