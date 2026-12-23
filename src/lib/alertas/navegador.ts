/** O que muda de um navegador para outro na hora de instalar o app e receber alertas. */

/** iPhone ou iPad. O iPad se apresenta como Mac, mas Mac não tem tela de toque. */
export function ehIphone(): boolean {
	const { userAgent, maxTouchPoints } = navigator;
	return (
		/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1)
	);
}

/** O app foi aberto pelo ícone da tela de início, e não numa aba do navegador. */
export function estaInstalado(): boolean {
	return (
		window.matchMedia('(display-mode: standalone)').matches ||
		(navigator as { standalone?: boolean }).standalone === true
	);
}
