/**
 * Peças puras das fotos e vídeos dos eventos ("Momentos"), usadas pela API,
 * pela tela e pelo serviço isolado de mídias (src/midias/). O serviço importa
 * este arquivo por caminho relativo: aqui não pode haver apelidos ($lib…).
 */

/** Tamanho de cada parte no envio de um arquivo grande (5 MB). */
export const TAMANHO_PARTE = 5 * 1024 * 1024;
/** Partes no máximo por arquivo (100 × 5 MB = 500 MB). */
export const MAX_PARTES = 100;

export type TipoMidia = 'foto' | 'video';
export type SituacaoMidia = 'enviando' | 'processando' | 'pronta' | 'recusada';
export type VarianteMidia = 'grande' | 'miniatura' | 'video' | 'capa';

const VARIANTES: Record<TipoMidia, readonly VarianteMidia[]> = {
	foto: ['grande', 'miniatura'],
	video: ['video', 'capa']
};

/** As versões que o serviço guarda de cada tipo de mídia. */
export function variantesDe(tipo: TipoMidia): readonly VarianteMidia[] {
	return VARIANTES[tipo];
}

/** Tipo de conteúdo fixo de cada versão (nunca o que o arquivo diz de si). */
export const CONTENT_TYPE_DA_VARIANTE: Record<VarianteMidia, string> = {
	grande: 'image/jpeg',
	miniatura: 'image/webp',
	video: 'video/mp4',
	capa: 'image/webp'
};

/** O WebP não guarda imagem com um lado maior que este. */
const LADO_MAXIMO_WEBP = 16_383;

/**
 * O lado maior com que se guarda a foto de um documento (comprovante, termo, anexo): até
 * 4096 px. A comprida, como a captura de tela com rolagem, passa disso para a letra não borrar:
 * só encolhe se o lado menor, onde a linha de texto cabe, tiver mais de 2048 px.
 */
export function ladoMaiorDoDocumento(largura: number, altura: number): number {
	const maior = Math.max(largura, altura);
	const menor = Math.min(largura, altura);
	const escala = Math.min(1, Math.max(4096 / maior, 2048 / menor));
	return Math.min(LADO_MAXIMO_WEBP, Math.round(maior * escala));
}

/** Limite de duração em português: "3 minutos", "1 minuto", "40 segundos", "1 segundo". */
export function formatarLimite(segundos: number): string {
	if (segundos >= 60 && segundos % 60 === 0) {
		const minutos = segundos / 60;
		return minutos === 1 ? '1 minuto' : `${minutos} minutos`;
	}
	return segundos === 1 ? '1 segundo' : `${segundos} segundos`;
}

/** Por quantos dias o que chegou aos momentos de um encontro é novidade no Início. */
export const DIAS_DE_NOVIDADE = 14;

/** "13 fotos e 1 vídeo", ou vazio. */
export function contarMidias(fotos: number, videos: number): string {
	const partes: string[] = [];
	if (fotos > 0) partes.push(`${fotos} ${fotos === 1 ? 'foto' : 'fotos'}`);
	if (videos > 0) partes.push(`${videos} ${videos === 1 ? 'vídeo' : 'vídeos'}`);
	return partes.join(' e ');
}

/** Uma foto ou um vídeo dos momentos, como a API entrega à tela. */
export type MidiaApi = {
	id: string;
	tipo: TipoMidia;
	situacao: SituacaoMidia;
	/** Por que o serviço recusou (só em `recusada`). */
	motivo: string | null;
	largura: number | null;
	altura: number | null;
	duracaoSegundos: number | null;
	enviadoPorNome: string | null;
	podeRemover: boolean;
	/** Links assinados de cada versão, válidos por 30 minutos; só em `pronta`. */
	urls: Partial<Record<VarianteMidia, string>>;
};

/** Resposta de `GET /api/eventos/[id]/midias`. */
export type ListaMidiasApi = {
	podeAdicionar: boolean;
	limites: { videoMaxSegundos: number; videoMaxMb: number };
	/** Quando a última ficou pronta. A API anterior não manda. */
	ultimaEm?: string | null;
	itens: MidiaApi[];
};

/** O que chegou há pouco aos momentos de um encontro, para o Início. */
export type MomentosNovos = {
	eventoId: string;
	titulo: string;
	inicio: string;
	/** Tudo o que o encontro tem, e não só o que é novo. */
	fotos: number;
	videos: number;
	/** Quando a última ficou pronta. */
	ultimaEm: string;
	/** As últimas, da mais nova à mais antiga. `url`: a miniatura, com link assinado. */
	itens: Array<{ id: string; tipo: TipoMidia; url: string }>;
};
