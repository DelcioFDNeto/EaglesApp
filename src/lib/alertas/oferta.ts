import { situacaoDosAlertas, type AlertasDaPessoa, type Aparelho } from './regras';

/**
 * O que oferecer a quem acabou de dizer "Vou" ou "Posso", a hora em que um lembrete faz sentido. Uma
 * coisa por vez, e "Agora não" vale por 30 dias neste aparelho. Peças puras.
 */

const DIAS_SEM_OFERTA = 30;

/** Onde o aparelho guarda a hora do "Agora não". */
export const OFERTA_DISPENSADA = 'eagles:oferta-dispensada';

export type Oferta =
	/** iPhone: a pessoa mesma põe o app na tela de início, e os alertas dependem disso. */
	'passos_no_iphone' | 'alertas' | 'instalar';

export function proximaOferta(
	aparelho: Aparelho,
	/** `null` quando o servidor não respondeu. */
	pessoa: AlertasDaPessoa | null,
	/** O navegador instala com um toque. */
	podeInstalar: boolean
): Oferta | null {
	if (aparelho.iphone && !aparelho.instalado) {
		// O link do WhatsApp abre no Safari mesmo para quem já tem o app na tela de início.
		return pessoa?.endpoints.some(ehDaApple) ? null : 'passos_no_iphone';
	}
	const faltamAlertas =
		pessoa && lembretesChegam(pessoa) && situacaoDosAlertas(aparelho, pessoa) === 'inativo';
	if (faltamAlertas) return 'alertas';
	return podeInstalar ? 'instalar' : null;
}

/** Os lembretes saem para os aparelhos desta pessoa? Sem isso, a oferta não os promete. */
export function lembretesChegam(pessoa: AlertasDaPessoa | null): boolean {
	return Boolean(pessoa?.chave && pessoa.notificacoesLigadas && !pessoa.desligadosNasPreferencias);
}

/** Endereço de um iPhone, que só existe para o app na tela de início. */
export function ehDaApple(endpoint: string): boolean {
	return new URL(endpoint).hostname.endsWith('.push.apple.com');
}

/** `dispensadaEm`: o que ficou guardado no "Agora não", em milissegundos. */
export function ofertaAdiada(dispensadaEm: string | null, agora: number): boolean {
	if (dispensadaEm === null) return false;
	// Data no futuro é relógio que estava adiantado: não pode calar a oferta até lá.
	const passou = agora - Number(dispensadaEm);
	return passou >= 0 && passou < DIAS_SEM_OFERTA * 86_400_000;
}
