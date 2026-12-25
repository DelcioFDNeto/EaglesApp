import { api } from '$lib/api';
import { emblemas } from '$lib/emblemas/estado.svelte';
import { pedir } from '$lib/pedir';

/** Para o `accept` do campo de arquivo. */
export const FORMATOS_DA_FOTO = 'image/jpeg,image/png,image/webp';

/** Por que nem adianta abrir este arquivo; `null` se dá para tentar. */
export function erroDoArquivo(arquivo: File): string | null {
	if (arquivo.size === 0) return 'O arquivo selecionado está vazio.';
	// Nem todo navegador diz o tipo: sem ele, quem decide é a tentativa de abrir.
	if (arquivo.type && !arquivo.type.startsWith('image/')) {
		return 'Escolha uma imagem nos formatos JPEG, PNG ou WebP.';
	}
	return null;
}

/**
 * Envia a foto já enquadrada e a coloca no perfil de quem está usando o app. Devolve o endereço
 * dela. O que dá errado vira um `Error` com a frase para a tela.
 */
export async function enviarFotoDePerfil(foto: File): Promise<string> {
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
	emblemas.fez();
	return guardada.url;
}
