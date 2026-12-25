/**
 * Avisa uma vez, quando o elemento está para aparecer na tela. É o que segura o download das
 * fotos numa página com muitas pessoas. Um observador só para o app inteiro.
 */
const MARGEM = '240px';

const esperando = new WeakMap<Element, () => void>();
let observador: IntersectionObserver | null = null;

function observar(): IntersectionObserver {
	observador ??= new IntersectionObserver(
		(entradas) => {
			for (const { target, isIntersecting } of entradas) {
				if (!isIntersecting) continue;
				observador?.unobserve(target);
				esperando.get(target)?.();
				esperando.delete(target);
			}
		},
		{ rootMargin: MARGEM }
	);
	return observador;
}

export function aoChegarPerto(no: Element, aviso: () => void) {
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
}
