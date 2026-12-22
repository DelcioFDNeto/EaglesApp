/**
 * Os áudios da equipe tocam na cerimônia e nas prévias do cadastro. O que não vem é `null`, seja
 * porque o servidor recusou, seja porque a rede caiu: é o que essas telas sabem tratar.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buscarArrayBuffer } from '../../src/lib/api';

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
