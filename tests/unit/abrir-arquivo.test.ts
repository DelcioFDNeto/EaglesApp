/**
 * O comprovante e o termo assinado abrem em outra aba, depois de baixados com a sessão de quem
 * tocou. Quando o arquivo não vem, um aviso diz por quê: sem ele, o toque não faria nada.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirArquivo } from '../../src/lib/abrir-arquivo';
import { toasts } from '../../src/lib/toasts.svelte';

const outraAba = vi.fn();
const aviso = vi.spyOn(toasts, 'erro').mockReturnValue('');
const responder = (resposta: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(resposta));

beforeEach(() => {
	vi.stubGlobal('window', { open: outraAba });
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.clearAllMocks();
});

describe('abrir um arquivo da equipe', () => {
	it('o que veio abre em outra aba, sem aviso e sem deixar a aba alcançar o app', async () => {
		const aba = { opener: 'o app' };
		outraAba.mockReturnValue(aba);
		responder(async () => new Response('conteúdo'));
		await abrirArquivo('/api/arquivos/recibo', 'comprovante');
		// Com `noopener`, o navegador devolveria null, e a aba aberta pareceria bloqueada.
		expect(outraAba).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^blob:/), '_blank');
		expect(aba.opener).toBeNull();
		expect(aviso).not.toHaveBeenCalled();
	});

	it.each([
		[
			'o servidor recusa',
			async () => new Response(null, { status: 404 }),
			'Não foi possível abrir o comprovante.'
		],
		[
			'a rede cai',
			async () => Promise.reject(new TypeError('Failed to fetch')),
			'Sem conexão. Não foi possível abrir o comprovante.'
		]
	])('quando %s, avisa e não abre nada', async (_caso, resposta, texto) => {
		responder(resposta);
		await abrirArquivo('/api/arquivos/recibo', 'comprovante');
		expect(aviso).toHaveBeenCalledExactlyOnceWith(texto);
		expect(outraAba).not.toHaveBeenCalled();
	});
});
