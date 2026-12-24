/** Limite do servidor por arquivo (`$server/arquivos/validacao`). */
export const LIMITE_ARQUIVO = 3 * 1024 * 1024;

/** Lado maior depois de reduzir: ainda dá para ler um comprovante ou termo. */
const LADO_MAXIMO = 2560;

/** Lado da foto de uma pessoa: o servidor guarda até 800 px. */
const LADO_DO_RECORTE = 800;

/** Foto aberta para enquadrar: sobra para aproximar o rosto sem borrar. */
const LADO_PARA_ENQUADRAR = 1600;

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

export const FOTO_NAO_ABRE = 'Não conseguimos abrir essa foto. Tente outra, em JPG ou PNG.';

/** Uma foto aberta no aparelho, para a pessoa enquadrar o rosto. */
export type FotoAberta = {
	/** Endereço para mostrar na tela. */
	url: string;
	largura: number;
	altura: number;
	/** De onde sai o recorte. */
	fonte: CanvasImageSource;
	/** Solta a memória do endereço. */
	fechar: () => void;
};

/**
 * Abre a foto escolhida. Rejeita quando o navegador não abre a imagem (ex.: HEIC
 * fora do Safari); quem chama avisa a pessoa. Nada sai do aparelho aqui.
 */
export async function abrirFoto(arquivo: File): Promise<FotoAberta> {
	const tela = await desenharReduzida(arquivo, LADO_PARA_ENQUADRAR);
	const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.9));
	if (!blob) throw new Error('Sem como preparar a imagem.');
	const url = URL.createObjectURL(blob);
	return {
		url,
		largura: tela.width,
		altura: tela.height,
		fonte: tela,
		fechar: () => URL.revokeObjectURL(url)
	};
}

/** Reabre um recorte já feito: o do rascunho da ficha ou a foto que está no perfil. */
export async function abrirRecorte(url: string): Promise<FotoAberta> {
	const img = new Image();
	img.src = url;
	await img.decode();
	return {
		url,
		largura: img.naturalWidth,
		altura: img.naturalHeight,
		fonte: img,
		fechar: () => {}
	};
}

type Corte = { x: number; y: number; lado: number };

/** O quadrado escolhido, com até 800 px de lado. */
function desenharRecorte({ fonte }: Pick<FotoAberta, 'fonte'>, corte: Corte): HTMLCanvasElement {
	const lado = Math.min(LADO_DO_RECORTE, corte.lado);
	const tela = document.createElement('canvas');
	tela.width = lado;
	tela.height = lado;
	const ctx = tela.getContext('2d');
	if (!ctx) throw new Error('Sem como desenhar a imagem.');
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(fonte, corte.x, corte.y, corte.lado, corte.lado, 0, 0, lado, lado);
	return tela;
}

/** Como vai na ficha do cadastro: pequeno para caber no rascunho do aparelho e ir junto com ela. */
export function recortarFoto(foto: Pick<FotoAberta, 'fonte'>, corte: Corte): string {
	return desenharRecorte(foto, corte).toDataURL('image/jpeg', 0.85);
}

/** Como vai para o perfil. */
export async function recorteEmArquivo(
	foto: Pick<FotoAberta, 'fonte'>,
	corte: Corte
): Promise<File> {
	const tela = desenharRecorte(foto, corte);
	const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.9));
	if (!blob) throw new Error('Não foi possível preparar a foto. Tente outra.');
	return new File([blob], 'foto.jpg', { type: 'image/jpeg' });
}
