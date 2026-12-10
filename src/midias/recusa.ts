import { formatarLimite } from '../lib/shared/midias';

/** Por que o serviço recusou um arquivo. A API e a tela mostram a mensagem. */
export type CodigoRecusa =
	'nao_e_midia' | 'formato' | 'sem_video' | 'video_longo' | 'falhou' | 'tempo_esgotado';

const MENSAGENS: Record<Exclude<CodigoRecusa, 'video_longo'>, string> = {
	nao_e_midia: 'Este arquivo não é uma foto ou vídeo válido.',
	formato: 'Este formato de foto não é aceito. Envie em JPEG, PNG ou WebP.',
	sem_video: 'Este arquivo não tem vídeo.',
	falhou: 'Não foi possível preparar este arquivo.',
	tempo_esgotado: 'O vídeo demorou demais para ser preparado.'
};

/**
 * Recusa de um arquivo enviado; a `message` é a mensagem exata para a pessoa.
 * `new Recusa('formato')`, ou `new Recusa('video_longo', 180)` com o limite em segundos.
 */
export class Recusa extends Error {
	readonly codigo: CodigoRecusa;

	constructor(codigo: 'video_longo', maxSegundos: number);
	constructor(codigo: Exclude<CodigoRecusa, 'video_longo'>);
	constructor(codigo: CodigoRecusa, maxSegundos = 0) {
		super(
			codigo === 'video_longo'
				? `O vídeo passa de ${formatarLimite(maxSegundos)}.`
				: MENSAGENS[codigo]
		);
		this.name = 'Recusa';
		this.codigo = codigo;
	}
}
