import { ehIphone, estaInstalado } from '$lib/alertas/navegador';

/**
 * Integração com o ambiente iOS / iPadOS e modo PWA:
 * - Detecta Dynamic Island via `env(safe-area-inset-top)` real (>= 54 px em iPhone PWA).
 * - Mantém `--teclado-ios` atualizado via `visualViewport` (já que o Safari ignora `interactive-widget`).
 * - Sincroniza o selo numérico do ícone na Tela de Início (Badging API, iOS 16.4+).
 */

const LIMIAR_DYNAMIC_ISLAND_PX = 54;
const LIMIAR_TECLADO_PX = 80;

type NavegadorComSelo = Navigator & {
	setAppBadge?: (count?: number) => Promise<void>;
	clearAppBadge?: () => Promise<void>;
};

export function detectarDynamicIsland(
	iphone: boolean,
	instalado: boolean,
	safeTopPx: number
): boolean {
	return iphone && instalado && Number.isFinite(safeTopPx) && safeTopPx >= LIMIAR_DYNAMIC_ISLAND_PX;
}

export function calcularAlturaTeclado(
	innerHeight: number,
	viewportHeight: number,
	viewportOffsetTop: number
): number {
	const diferenca = Math.round(innerHeight - viewportHeight - viewportOffsetTop);
	return diferenca >= LIMIAR_TECLADO_PX ? diferenca : 0;
}

/** Atualiza a contagem no ícone do app na Tela de Início (iOS 16.4+ PWA / desktop). */
export function atualizarSeloApp(total: number): void {
	if (typeof navigator === 'undefined') return;
	const nav = navigator as NavegadorComSelo;
	const n = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
	try {
		if (n > 0) {
			void nav.setAppBadge?.(n)?.catch?.(() => {});
		} else {
			void nav.clearAppBadge?.()?.catch?.(() => {});
		}
	} catch {
		// Navegador sem suporte ou fora de contexto instalado.
	}
}

export function limparSeloApp(): void {
	atualizarSeloApp(0);
}

class AmbienteIos {
	iphone = $state(false);
	instalado = $state(false);
	safeTop = $state(0);
	tecladoPx = $state(0);

	get temDynamicIsland(): boolean {
		return detectarDynamicIsland(this.iphone, this.instalado, this.safeTop);
	}

	iniciar(): () => void {
		if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};

		this.iphone = ehIphone();
		this.instalado = estaInstalado();

		const sonda = document.createElement('div');
		sonda.setAttribute('aria-hidden', 'true');
		sonda.style.cssText =
			'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top, 0px);';
		document.body.appendChild(sonda);

		const medir = () => {
			this.instalado = estaInstalado();
			const topo = parseFloat(getComputedStyle(sonda).paddingTop) || 0;
			this.safeTop = Math.round(topo);
			const root = document.documentElement;
			if (this.iphone && this.instalado) root.dataset.iosPwa = '1';
			else delete root.dataset.iosPwa;

			if (this.temDynamicIsland) root.dataset.ilha = '1';
			else delete root.dataset.ilha;
		};

		const medirTeclado = () => {
			const vv = window.visualViewport;
			const altura = vv
				? calcularAlturaTeclado(window.innerHeight, vv.height, vv.offsetTop)
				: 0;
			this.tecladoPx = altura;
			document.documentElement.style.setProperty('--teclado-ios', `${altura}px`);
		};

		medir();
		medirTeclado();

		const aoMudarTela = () => {
			medir();
			medirTeclado();
		};

		window.addEventListener('resize', aoMudarTela, { passive: true });
		window.addEventListener('orientationchange', aoMudarTela, { passive: true });
		const vv = window.visualViewport;
		vv?.addEventListener('resize', medirTeclado, { passive: true });
		vv?.addEventListener('scroll', medirTeclado, { passive: true });

		return () => {
			window.removeEventListener('resize', aoMudarTela);
			window.removeEventListener('orientationchange', aoMudarTela);
			vv?.removeEventListener('resize', medirTeclado);
			vv?.removeEventListener('scroll', medirTeclado);
			sonda.remove();
			document.documentElement.style.setProperty('--teclado-ios', '0px');
			delete document.documentElement.dataset.ilha;
			delete document.documentElement.dataset.iosPwa;
		};
	}
}

export const ambienteIos = new AmbienteIos();
