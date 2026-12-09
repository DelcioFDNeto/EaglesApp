/**
 * Regras de exibição da Splash Screen de abertura do Eagles App.
 *
 * Princípios:
 *  - Aparece no máximo uma vez por sessão de navegador (`sessionStorage`), enquanto
 *    a tela de destino (`/inicio` ou `/entrar`) já carrega em paralelo por trás.
 *  - Nunca bloqueia acessibilidade (`prefers-reduced-motion`), testes automatizados
 *    (`navigator.webdriver`), links públicos de cadastro nem a projeção em tela cheia
 *    da cerimônia do Eagles Awards.
 */

export const CHAVE_SPLASH_SESSAO = 'eagles:splash-visto';
export const DURACAO_SPLASH_MS = 1220;

const ROTAS_SEM_SPLASH = ['/cadastro', '/hall-da-fama/cerimonia'];

export function rotaDispensaSplash(pathname: string): boolean {
	return ROTAS_SEM_SPLASH.some(
		(prefixo) => pathname === prefixo || pathname.startsWith(`${prefixo}/`)
	);
}

export type ContextoSplash = {
	pathname: string;
	jaViuNaSessao: boolean;
	movimentoReduzido: boolean;
	webdriver?: boolean;
};

export function deveMostrarSplash(ctx: ContextoSplash): boolean {
	if (ctx.jaViuNaSessao || ctx.movimentoReduzido || ctx.webdriver) return false;
	if (rotaDispensaSplash(ctx.pathname)) return false;
	return true;
}

export function lerSplashVisto(): boolean {
	try {
		return (
			typeof sessionStorage !== 'undefined' && sessionStorage.getItem(CHAVE_SPLASH_SESSAO) === '1'
		);
	} catch {
		return false;
	}
}

export function marcarSplashVisto(): void {
	try {
		if (typeof sessionStorage !== 'undefined') {
			sessionStorage.setItem(CHAVE_SPLASH_SESSAO, '1');
		}
	} catch {
		// Safari privado ou storage indisponível: segue sem erro.
	}
}
