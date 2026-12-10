import { env } from '$server/env';
import { MAX_PARTES, TAMANHO_PARTE } from '$shared/midias';

/** Como a API fala com o serviço de mídias e os limites que ela confere antes. */
export type ConfigMidias = {
	/** Endereço interno do serviço, sem barra no fim (ex.: http://midias:4000). */
	url: string;
	/** Segredo compartilhado com o serviço (cabeçalho `x-midias-chave`). */
	chave: string;
	/** Segredo dos links assinados de foto e vídeo. */
	segredoLink: string;
	videoMaxBytes: number;
	videoMaxSegundos: number;
	fotoMaxBytes: number;
	cotaBytes: number;
};

const MB = 1024 * 1024;
const GB = 1024 * MB;
const FOTO_MAX_BYTES = 25 * MB;

export type LimitesMidias = Pick<
	ConfigMidias,
	'videoMaxBytes' | 'videoMaxSegundos' | 'fotoMaxBytes' | 'cotaBytes'
>;

/**
 * Os limites de tamanho, duração e espaço, valendo também sem o serviço
 * configurado (a tela mostra os limites mesmo assim). O vídeo nunca passa do
 * que cabe em partes (100 × 5 MB), qualquer que seja `MIDIAS_VIDEO_MAX_MB`.
 */
export function limitesMidias(): LimitesMidias {
	const e = env();
	return {
		videoMaxBytes: Math.min((e.MIDIAS_VIDEO_MAX_MB ?? 300) * MB, MAX_PARTES * TAMANHO_PARTE),
		videoMaxSegundos: e.MIDIAS_VIDEO_MAX_SEGUNDOS ?? 180,
		fotoMaxBytes: FOTO_MAX_BYTES,
		cotaBytes: Math.floor((e.MIDIAS_COTA_GB ?? 10) * GB)
	};
}

let avisado = false;

/**
 * Configuração do serviço de mídias, ou `null` quando falta `MIDIAS_URL`,
 * `MIDIAS_CHAVE` ou `MIDIAS_LINK_SEGREDO` (avisa no log uma vez).
 */
export function configMidias(): ConfigMidias | null {
	const e = env();
	if (!e.MIDIAS_URL || !e.MIDIAS_CHAVE || !e.MIDIAS_LINK_SEGREDO) {
		if (!avisado && e.NODE_ENV !== 'test') {
			avisado = true;
			console.warn(
				'[midias] MIDIAS_URL, MIDIAS_CHAVE e MIDIAS_LINK_SEGREDO não estão todas configuradas: ' +
					'arte do convite, imagens nos anexos e fotos e vídeos dos eventos ficam indisponíveis.'
			);
		}
		return null;
	}
	return {
		url: e.MIDIAS_URL.replace(/\/+$/, ''),
		chave: e.MIDIAS_CHAVE,
		segredoLink: e.MIDIAS_LINK_SEGREDO,
		...limitesMidias()
	};
}
