import { api } from '$lib/api';
import { LIMITE_ARQUIVO, reduzirFoto } from '$lib/imagem';
import { pedir } from '$lib/pedir';

const FORMATOS = ['image/jpeg', 'image/png', 'image/webp'];

/** Para o `accept` do campo de arquivo. */
export const FORMATOS_DA_FOTO = FORMATOS.join(',');

/**
 * Envia a foto e já a coloca no perfil de quem está usando o app. Devolve o endereço dela. O que dá
 * errado vira um `Error` com a frase para a tela.
 */
export async function enviarFotoDePerfil(arquivo: File): Promise<string> {
	if (arquivo.size === 0) throw new Error('O arquivo selecionado está vazio.');
	// Nem todo navegador diz o tipo: sem ele, quem confere é o servidor.
	if (arquivo.type && !FORMATOS.includes(arquivo.type)) {
		throw new Error('Escolha uma imagem nos formatos JPEG, PNG ou WebP.');
	}
	const foto = await reduzirFoto(arquivo);
	if (foto.size > LIMITE_ARQUIVO) throw new Error('A imagem excede o limite máximo de 3 MB.');

	const corpo = new FormData();
	corpo.append('scope', 'perfil_foto');
	corpo.append('file', foto);
	const { arquivo: guardada } = await pedir<{ arquivo: { url: string } }>(
		api.upload('/api/arquivos', corpo),
		'Não foi possível enviar a foto.'
	);
	await pedir(
		api.put('/api/pessoas/me', { fotoUrl: guardada.url }),
		'A foto foi enviada, mas não foi possível salvá-la no perfil.'
	);
	return guardada.url;
}
