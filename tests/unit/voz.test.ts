/** A pessoa fala com o Asa: do microfone ao texto no campo, com o microfone sempre fechado no fim. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAO_DEU_PARA_OUVIR, TAXA, montarWav } from '$shared/audio-ia';

type Aberto = { altura: () => number; terminar: () => Promise<Uint8Array>; cancelar: () => void };
const gravador = vi.hoisted(() => ({
	da: true,
	abrir: null as null | ((aoCair: () => void) => Promise<unknown>)
}));
vi.mock('$lib/assistente/gravador', async (original) => ({
	...(await original<typeof import('$lib/assistente/gravador')>()),
	daParaGravar: () => gravador.da,
	gravar: (aoCair: () => void) => gravador.abrir!(aoCair)
}));
const api = vi.hoisted(() => ({ get: vi.fn(), enviar: vi.fn() }));
vi.mock('$lib/api', () => ({
	api: { get: api.get },
	apiFetch: (caminho: string, opcoes: RequestInit) => api.enviar(caminho, opcoes)
}));

import { porqueNaoGravou } from '$lib/assistente/gravador';
import { Voz } from '$lib/assistente/estado-voz.svelte';

const falado = montarWav(
	Int16Array.from({ length: 2 * TAXA }, (_, i) => Math.round(9000 * Math.sin(i / 11)))
);
const calado = montarWav(new Int16Array(2 * TAXA));
const eventos = (...lista: unknown[]) =>
	new Response(lista.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''), {
		headers: { 'Content-Type': 'text/event-stream' }
	});
const recusa = (status: number, erro: string) =>
	new Response(JSON.stringify({ erro }), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

let ditos: string[] = [];
let voz: Voz;
let abertos: Array<Aberto & { caiu: () => void }> = [];

function microfone(wav: Uint8Array = falado) {
	gravador.abrir = async (aoCair) => {
		const aberto = {
			altura: () => 0.5,
			terminar: vi.fn(async () => wav),
			cancelar: vi.fn(),
			caiu: aoCair
		};
		abertos.push(aberto);
		return aberto;
	};
}

beforeEach(() => {
	vi.stubGlobal('requestAnimationFrame', () => 0);
	vi.stubGlobal('cancelAnimationFrame', () => {});
	ditos = [];
	abertos = [];
	gravador.da = true;
	microfone();
	api.get.mockReset().mockResolvedValue(new Response(JSON.stringify({ ouve: true })));
	api.enviar.mockReset().mockResolvedValue(eventos({ tipo: 'fim', texto: 'Quem vai no PG?' }));
	voz = new Voz((dito) => ditos.push(dito));
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('o botão', () => {
	it('aparece quando o servidor ouve e o aparelho grava', async () => {
		await voz.conferir();
		expect(voz.disponivel).toBe(true);
	});

	it.each([
		['o aparelho não grava', () => (gravador.da = false)],
		[
			'o servidor não ouve',
			() => api.get.mockResolvedValue(new Response(JSON.stringify({ ouve: false })))
		],
		['a API é a anterior', () => api.get.mockResolvedValue(new Response('', { status: 404 }))],
		['não há conexão', () => api.get.mockRejectedValue(new TypeError('Failed to fetch'))]
	])('não aparece quando %s', async (_, preparar) => {
		preparar();
		await voz.conferir();
		expect(voz.disponivel).toBe(false);
	});
});

describe('falar', () => {
	it('grava, manda o áudio e entrega o que foi dito, sem enviar a mensagem', async () => {
		await voz.comecar();
		expect(voz.situacao).toBe('gravando');
		// Enquanto a pessoa fala, o modelo já carrega.
		expect(api.get).toHaveBeenCalledWith('/api/ia/ouvir?preparar=1');
		await voz.terminar();
		expect(ditos).toEqual(['Quem vai no PG?']);
		expect(voz.situacao).toBe('parada');
		const [caminho, opcoes] = api.enviar.mock.calls[0]!;
		expect(caminho).toBe('/api/ia/ouvir');
		expect(opcoes).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'audio/wav' } });
		expect(new Uint8Array(await (opcoes.body as Blob).arrayBuffer())).toEqual(falado);
	});

	it('silêncio nem sai do aparelho', async () => {
		microfone(calado);
		await voz.comecar();
		await voz.terminar();
		expect(api.enviar).not.toHaveBeenCalled();
		expect(voz.erro).toBe(NAO_DEU_PARA_OUVIR);
		expect(voz.situacao).toBe('parada');
	});

	it('conta quantas pessoas há na frente', async () => {
		const visto: number[] = [];
		api.enviar.mockImplementation(async () => {
			const corpo = new ReadableStream<Uint8Array>({
				async start(c) {
					const mandar = (e: unknown) =>
						c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(e)}\n\n`));
					mandar({ tipo: 'espera', naFrente: 2 });
					await vi.waitFor(() => expect(voz.naFrente).toBe(2));
					visto.push(voz.naFrente);
					mandar({ tipo: 'fim', texto: 'Oi, Asa' });
					c.close();
				}
			});
			return new Response(corpo, { headers: { 'Content-Type': 'text/event-stream' } });
		});
		await voz.comecar();
		await voz.terminar();
		expect(visto).toEqual([2]);
		expect(voz.naFrente).toBe(0);
	});

	/** Sem `requestAnimationFrame`: com a tela apagada, o navegador não o chama. */
	const comTelaApagada = () =>
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });

	it('em 30 segundos termina sozinho, mesmo com a tela apagada', async () => {
		comTelaApagada();
		await voz.comecar();
		await vi.advanceTimersByTimeAsync(29_900);
		expect(voz.situacao).toBe('gravando');
		await vi.advanceTimersByTimeAsync(200);
		expect(ditos).toEqual(['Quem vai no PG?']);
	});

	it('a gravação cancelada não termina a seguinte antes da hora', async () => {
		comTelaApagada();
		await voz.comecar();
		await vi.advanceTimersByTimeAsync(20_000);
		voz.cancelar();
		await voz.comecar();
		await vi.advanceTimersByTimeAsync(15_000);
		expect(voz.situacao).toBe('gravando');
		expect(ditos).toEqual([]);
	});

	it('o sistema fechou o microfone: vale o que já foi dito', async () => {
		await voz.comecar();
		abertos[0]!.caiu();
		await vi.waitFor(() => expect(ditos).toHaveLength(1));
	});
});

describe('desistir', () => {
	it('durante a gravação: fecha o microfone, e nada é enviado', async () => {
		await voz.comecar();
		voz.cancelar();
		expect(abertos[0]!.cancelar).toHaveBeenCalledOnce();
		expect(voz.situacao).toBe('parada');
		expect(api.enviar).not.toHaveBeenCalled();
	});

	it('antes de o navegador liberar: o microfone que abrir depois fecha na hora', async () => {
		let liberar!: (a: Aberto) => void;
		gravador.abrir = () => new Promise((ok) => (liberar = ok as typeof liberar));
		const comecando = voz.comecar();
		expect(voz.situacao).toBe('abrindo');
		voz.cancelar();
		const aberto = { altura: () => 0, terminar: vi.fn(), cancelar: vi.fn() };
		liberar(aberto);
		await comecando;
		expect(aberto.cancelar).toHaveBeenCalledOnce();
		expect(voz.situacao).toBe('parada');
	});

	it('enquanto o Asa ouve: para o pedido, e o que chegar depois não entra no campo', async () => {
		let sinal!: AbortSignal;
		let responder!: () => void;
		api.enviar.mockImplementation(async (_: string, opcoes: RequestInit) => {
			sinal = opcoes.signal!;
			await new Promise<void>((ok) => (responder = ok));
			return eventos({ tipo: 'fim', texto: 'tarde demais' });
		});
		await voz.comecar();
		const terminando = voz.terminar();
		await vi.waitFor(() => expect(sinal).toBeDefined());
		voz.cancelar();
		expect(sinal.aborted).toBe(true);
		responder();
		await terminando;
		expect(ditos).toEqual([]);
		expect(voz.erro).toBe('');
	});
});

describe('quando não dá certo', () => {
	it('a rede caiu: o áudio fica, e manda de novo sem falar outra vez', async () => {
		api.enviar.mockRejectedValueOnce(new TypeError('Failed to fetch'));
		await voz.comecar();
		await voz.terminar();
		expect(voz.erro).toBe('Sem conexão. O áudio continua aqui: tente de novo.');
		expect(voz.daParaRepetir).toBe(true);
		await voz.repetir();
		expect(ditos).toEqual(['Quem vai no PG?']);
		expect(abertos).toHaveLength(1);
		expect([voz.erro, voz.daParaRepetir]).toEqual(['', false]);
	});

	it('a conexão caiu no meio da resposta também', async () => {
		api.enviar.mockResolvedValueOnce(eventos({ tipo: 'espera', naFrente: 1 }));
		await voz.comecar();
		await voz.terminar();
		expect(voz.erro).toBe('Sem conexão. O áudio continua aqui: tente de novo.');
		expect(voz.daParaRepetir).toBe(true);
	});

	it.each([
		[503, true],
		[429, false],
		[403, false]
	])('a recusa %i mostra o motivo; repetir: %s', async (status, repetir) => {
		api.enviar.mockResolvedValueOnce(recusa(status, 'Motivo da recusa.'));
		await voz.comecar();
		await voz.terminar();
		expect(voz.erro).toBe('Motivo da recusa.');
		expect(voz.daParaRepetir).toBe(repetir);
	});

	it('o Asa não entendeu: melhor falar de novo do que mandar o mesmo áudio', async () => {
		api.enviar.mockResolvedValueOnce(eventos({ tipo: 'erro', erro: NAO_DEU_PARA_OUVIR }));
		await voz.comecar();
		await voz.terminar();
		expect(voz.erro).toBe(NAO_DEU_PARA_OUVIR);
		expect(voz.daParaRepetir).toBe(false);
	});

	it('sem licença, diz onde liberar', async () => {
		gravador.abrir = async () => {
			throw new DOMException('negado', 'NotAllowedError');
		};
		await voz.comecar();
		expect(voz.situacao).toBe('parada');
		expect(voz.erro).toBe(
			'O microfone está bloqueado para o app. Libere nas permissões do navegador e tente de novo.'
		);
	});

	it.each([
		['NotFoundError', 'Não há microfone neste aparelho.'],
		['NotReadableError', 'Outro programa está usando o microfone. Feche e tente de novo.'],
		['QualquerOutro', 'Não deu para abrir o microfone. Tente de novo ou escreva.']
	])('%s tem a sua explicação', (nome, texto) => {
		expect(porqueNaoGravou(new DOMException('x', nome))).toBe(texto);
	});
});
