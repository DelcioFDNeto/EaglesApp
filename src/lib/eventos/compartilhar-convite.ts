import { linkWhatsapp } from '$shared/whatsapp';

export type ResultadoEnvio = 'compartilhado' | 'cancelado' | 'sem-suporte';

/**
 * Envia o convite pelo compartilhamento do aparelho, com a arte e o texto
 * juntos. Sem arte, abre o WhatsApp só com o texto.
 *
 * A arte já precisa estar baixada como `File`: o Safari só aceita
 * compartilhar dentro do toque, sem esperar download no meio.
 * `sem-suporte` quer dizer que a tela deve oferecer "Baixar arte" e
 * "Abrir WhatsApp".
 */
export async function enviarConvite(o: {
	texto: string;
	arte: File | null;
}): Promise<ResultadoEnvio> {
	if (!o.arte) {
		window.open(linkWhatsapp(o.texto), '_blank', 'noopener,noreferrer');
		return 'compartilhado';
	}

	const nav = typeof navigator === 'undefined' ? undefined : navigator;
	if (
		typeof nav?.canShare !== 'function' ||
		typeof nav.share !== 'function' ||
		!nav.canShare({ files: [o.arte] })
	) {
		return 'sem-suporte';
	}

	try {
		await nav.share({ files: [o.arte], text: o.texto });
		return 'compartilhado';
	} catch (e) {
		// Fechou a janela de compartilhar: nada a fazer.
		if ((e as { name?: string })?.name === 'AbortError') return 'cancelado';
		// NotAllowedError (fora do toque) ou outra recusa: a tela mostra as alternativas.
		return 'sem-suporte';
	}
}
