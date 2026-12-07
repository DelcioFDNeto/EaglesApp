/**
 * Pedidos que o service worker nunca guarda nem serve do cache:
 *   - a autenticação: uma resposta guardada poderia mostrar a tela de login de outra pessoa em
 *     dispositivo compartilhado;
 *   - a gestão do Eagles Awards: o rascunho traz os vencedores antes da cerimônia, e o cache
 *     continua no aparelho depois que o líder sai.
 */
export function foraDoCache(pathname: string): boolean {
	return (
		pathname.startsWith('/entrar') ||
		pathname.startsWith('/convite') ||
		pathname.startsWith('/sair') ||
		pathname.startsWith('/api/health') ||
		pathname.startsWith('/api/hall/premiacoes')
	);
}
