/** Limite do servidor por arquivo (`$server/arquivos/validacao`). */
export const LIMITE_ARQUIVO = 3 * 1024 * 1024;

/** Lado maior depois de reduzir: ainda dá para ler um comprovante ou termo. */
const LADO_MAXIMO = 2560;

/** Lado maior da foto da ficha do cadastro: o servidor guarda até 800 px. */
const LADO_FOTO_FICHA = 800;

/**
 * Abre a imagem e a desenha numa tela com o lado maior em até `ladoMaximo`.
 * Rejeita quando o navegador não abre a imagem (ex.: HEIC fora do Safari).
 */
async function desenharReduzida(arquivo: File, ladoMaximo: number): Promise<HTMLCanvasElement> {
	const url = URL.createObjectURL(arquivo);
	try {
		// <img> já respeita a orientação da câmera (EXIF).
		const img = new Image();
		img.src = url;
		await img.decode();

		const escala = Math.min(1, ladoMaximo / Math.max(img.naturalWidth, img.naturalHeight));
		const tela = document.createElement('canvas');
		tela.width = Math.max(1, Math.round(img.naturalWidth * escala));
		tela.height = Math.max(1, Math.round(img.naturalHeight * escala));

		const ctx = tela.getContext('2d');
		if (!ctx) throw new Error('Sem como desenhar a imagem.');
		// JPEG não tem transparência: sem o fundo, ela viraria preto.
		ctx.fillStyle = '#fff';
		ctx.fillRect(0, 0, tela.width, tela.height);
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, 0, 0, tela.width, tela.height);
		return tela;
	} finally {
		URL.revokeObjectURL(url);
	}
}

/**
 * Reduz uma foto que passa do limite do servidor. Foto de celular passa fácil
 * de 3 MB, e quem envia não tem como diminuir sozinho.
 *
 * PDF e imagem que já cabe voltam como vieram. Se o navegador não conseguir
 * abrir a imagem, também volta o original, e quem chamou avisa do tamanho.
 */
export async function reduzirFoto(arquivo: File): Promise<File> {
	if (arquivo.size <= LIMITE_ARQUIVO || arquivo.type === 'application/pdf') return arquivo;
	try {
		const tela = await desenharReduzida(arquivo, LADO_MAXIMO);
		const menor = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.85));
		if (!menor) return arquivo;
		return new File([menor], `${arquivo.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
	} catch {
		return arquivo;
	}
}

/**
 * Reduz a imagem para enviar: lado maior em até `ladoMaximo`, em JPEG 0,9.
 * Se o navegador não abre a imagem (ex.: HEIC fora do Safari), devolve o
 * arquivo original e o servidor decide.
 */
export async function reduzirParaEnvio(arquivo: File, ladoMaximo = 2048): Promise<File> {
	try {
		const tela = await desenharReduzida(arquivo, ladoMaximo);
		const menor = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.9));
		if (!menor) return arquivo;
		return new File([menor], `${arquivo.name.replace(/\.[^.]+$/, '') || 'imagem'}.jpg`, {
			type: 'image/jpeg'
		});
	} catch {
		return arquivo;
	}
}

/**
 * A foto da ficha do cadastro pelo link: JPEG em data URL, com o lado maior em
 * até 800 px. Pequena para caber no rascunho do aparelho e ir junto com a ficha.
 * Rejeita quando o navegador não abre a imagem; quem chama avisa a pessoa.
 */
export async function fotoParaFicha(arquivo: File): Promise<string> {
	const tela = await desenharReduzida(arquivo, LADO_FOTO_FICHA);
	return tela.toDataURL('image/jpeg', 0.85);
}
