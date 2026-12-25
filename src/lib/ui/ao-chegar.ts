/** Avisos únicos de que um elemento chegou à tela. Um observador só, para o app inteiro, em cada margem. */
function avisarUmaVez(rootMargin: string) {
	// De cada um: o mesmo elemento pode esperar pelos dois avisos.
	const esperando = new WeakMap<Element, () => void>();
	let observador: IntersectionObserver | null = null;
	const observar = () =>
		(observador ??= new IntersectionObserver(
			(entradas) => {
				for (const { target, isIntersecting } of entradas) {
					if (!isIntersecting) continue;
					observador?.unobserve(target);
					esperando.get(target)?.();
					esperando.delete(target);
				}
			},
			{ rootMargin }
		));

	return (no: Element, aviso: () => void) => {
		if (typeof IntersectionObserver === 'undefined') {
			aviso();
			return;
		}
		esperando.set(no, aviso);
		observar().observe(no);
		return {
			destroy() {
				observador?.unobserve(no);
				esperando.delete(no);
			}
		};
	};
}

/** Pouco antes de aparecer. É o que segura o download das fotos numa página com muitas pessoas. */
export const aoChegarPerto = avisarUmaVez('240px');

/** Já dentro da tela, passada a beira de baixo. É quando o que chega pode se mostrar. */
export const aoEntrarNaTela = avisarUmaVez('0px 0px -16% 0px');
