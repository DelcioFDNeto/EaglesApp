import { ROSTO_DO_ASA } from '$ui/arte';

/**
 * Pedidos que o service worker nunca guarda nem serve do cache:
 *   - a autenticação: uma resposta guardada poderia mostrar a tela de login de outra pessoa em
 *     dispositivo compartilhado;
 *   - a gestão do Eagles Awards: o rascunho traz os vencedores antes da cerimônia, e o cache
 *     continua no aparelho depois que o líder sai;
 *   - a IA: as sugestões falam de pessoas e não ficam no aparelho.
 */
export function foraDoCache(pathname: string): boolean {
	return (
		pathname.startsWith('/entrar') ||
		pathname.startsWith('/convite') ||
		pathname.startsWith('/sair') ||
		pathname.startsWith('/api/health') ||
		pathname.startsWith('/api/hall/premiacoes') ||
		pathname.startsWith('/api/ia/')
	);
}

/** O rosto do Asa e a marca-d'água da saudação, que está no menu e no Início. */
const EM_TODA_TELA = [ROSTO_DO_ASA, '/arte/aguia-marca-dagua.svg'];

/**
 * Do que não muda, o que já vem com o app. A arte das telas de entrada e a prévia de links ficam
 * para a hora em que aparecem: quem já está no app não as vê.
 */
export const vaiNaInstalacao = (pathname: string): boolean =>
	EM_TODA_TELA.includes(pathname) || !/^\/(arte\/|og-|splash-ios\/)/.test(pathname);
