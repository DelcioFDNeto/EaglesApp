/**
 * O que foi tocado sai do lugar em que estava e vem para a frente: `destino` parte do tamanho e
 * da posição que `de` tinha na tela. Só `transform`, e só depois de `destino` estar na tela.
 */
export function voarDe(destino: HTMLElement | undefined, de: DOMRect, duracao = 520): void {
	const para = destino?.getBoundingClientRect();
	if (!destino || !para?.width || !de.width) return;
	const x = de.left + de.width / 2 - (para.left + para.width / 2);
	const y = de.top + de.height / 2 - (para.top + para.height / 2);
	const curva = getComputedStyle(destino).getPropertyValue('--ease-saida').trim() || 'ease-out';
	destino.animate(
		[
			{ transform: `translate(${x}px, ${y}px) scale(${de.width / para.width})` },
			{ transform: 'none' }
		],
		{ duration: duracao, easing: curva }
	);
}
