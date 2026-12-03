/** Limite do servidor por arquivo (`$server/arquivos/validacao`). */
export const LIMITE_ARQUIVO = 3 * 1024 * 1024;

/** Lado maior depois de reduzir: ainda dá para ler um comprovante ou termo. */
const LADO_MAXIMO = 2560;

/**
 * Reduz uma foto que passa do limite do servidor. Foto de celular passa fácil
 * de 3 MB, e quem envia não tem como diminuir sozinho.
 *
 * PDF e imagem que já cabe voltam como vieram. Se o navegador não conseguir
 * abrir a imagem, também volta o original, e quem chamou avisa do tamanho.
 */
export async function reduzirFoto(arquivo: File): Promise<File> {
	if (arquivo.size <= LIMITE_ARQUIVO || arquivo.type === 'application/pdf') return arquivo;

	const url = URL.createObjectURL(arquivo);
	try {
		// <img> já respeita a orientação da câmera (EXIF).
		const img = new Image();
		img.src = url;
		await img.decode();

		const escala = Math.min(1, LADO_MAXIMO / Math.max(img.naturalWidth, img.naturalHeight));
		const tela = document.createElement('canvas');
		tela.width = Math.round(img.naturalWidth * escala);
		tela.height = Math.round(img.naturalHeight * escala);

		const ctx = tela.getContext('2d');
		if (!ctx) return arquivo;
		// JPEG não tem transparência: sem o fundo, ela viraria preto.
		ctx.fillStyle = '#fff';
		ctx.fillRect(0, 0, tela.width, tela.height);
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, 0, 0, tela.width, tela.height);

		const menor = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.85));
		if (!menor) return arquivo;
		return new File([menor], `${arquivo.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
	} catch {
		return arquivo;
	} finally {
		URL.revokeObjectURL(url);
	}
}
