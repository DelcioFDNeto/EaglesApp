/**
 * Endereço dos links que saem do aparelho: convite, escala, agenda, QR e mensagens.
 *
 * No aplicativo nativo a página abre num endereço que só existe no próprio aparelho
 * (`https://localhost`): por isso vale o endereço oficial do build (`PUBLIC_SITE_URL`). O da página
 * serve só em desenvolvimento, quando o oficial não é HTTPS.
 */
export function enderecoParaLinks(oficial: string | undefined, daPagina: string): string {
	return oficial?.startsWith('https://') ? oficial.replace(/\/+$/, '') : daPagina;
}

/** Caminho do encontro no app. */
export function caminhoDoEvento(id: string): string {
	return `/eventos/${id}`;
}
