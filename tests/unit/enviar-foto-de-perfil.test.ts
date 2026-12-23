/**
 * A foto de perfil vai e já fica no perfil, num passo só, da ficha e dos primeiros passos. O que dá
 * errado volta em palavras para a tela.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const upload = vi.fn();
const put = vi.fn();
vi.mock('../../src/lib/api', () => ({ api: { upload, put } }));

const { enviarFotoDePerfil } = await import('../../src/lib/foto-de-perfil');

const foto = (bytes = 10, type = 'image/jpeg') =>
	new File([new Uint8Array(bytes)], 'eu.jpg', { type });
const resposta = (status: number, corpo: unknown) =>
	new Response(JSON.stringify(corpo), { status });
const URL_DA_FOTO = '/api/arquivos/00000000-0000-4000-8000-000000000001';

beforeEach(() => {
	upload.mockReset().mockResolvedValue(resposta(201, { arquivo: { url: URL_DA_FOTO } }));
	put.mockReset().mockResolvedValue(resposta(200, { ok: true }));
});

describe('enviar a foto de perfil', () => {
	it('envia, coloca no perfil e devolve o endereço', async () => {
		expect(await enviarFotoDePerfil(foto())).toBe(URL_DA_FOTO);
		const [rota, corpo] = upload.mock.calls[0]!;
		expect(rota).toBe('/api/arquivos');
		expect((corpo as FormData).get('scope')).toBe('perfil_foto');
		expect(put).toHaveBeenCalledWith('/api/pessoas/me', { fotoUrl: URL_DA_FOTO });
	});

	it.each([
		['vazio', foto(0), 'O arquivo selecionado está vazio.'],
		[
			'de outro formato',
			foto(10, 'application/pdf'),
			'Escolha uma imagem nos formatos JPEG, PNG ou WebP.'
		],
		['grande demais', foto(3 * 1024 * 1024 + 1), 'A imagem excede o limite máximo de 3 MB.']
	])('arquivo %s nem sai do aparelho', async (_caso, arquivo, erro) => {
		await expect(enviarFotoDePerfil(arquivo)).rejects.toThrow(erro);
		expect(upload).not.toHaveBeenCalled();
	});

	it('o servidor diz por que recusou', async () => {
		upload.mockResolvedValue(resposta(400, { erro: 'Exige o consentimento do responsável.' }));
		await expect(enviarFotoDePerfil(foto())).rejects.toThrow('Exige o consentimento');
		upload.mockResolvedValue(resposta(502, 'x'));
		await expect(enviarFotoDePerfil(foto())).rejects.toThrow('Não foi possível enviar a foto.');
	});

	it('a foto chegou, mas o perfil não a aceitou', async () => {
		put.mockResolvedValue(resposta(400, { erro: 'Preencha os campos obrigatórios: Telefone.' }));
		await expect(enviarFotoDePerfil(foto())).rejects.toThrow('Preencha os campos obrigatórios');
	});

	it('sem conexão', async () => {
		upload.mockRejectedValue(new TypeError('Failed to fetch'));
		await expect(enviarFotoDePerfil(foto())).rejects.toThrow(
			'Sem conexão. Tente de novo quando a internet voltar.'
		);
	});
});
