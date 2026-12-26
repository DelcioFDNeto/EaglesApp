/** Só o fim do gesto decide se foi um peteleco. */
const JANELA_MS = 100;

/**
 * A velocidade com que o dedo solta, em px/ms (para baixo é positiva). A média do gesto inteiro não
 * vê o peteleco dado no fim de um arraste lento. Aqui valem os últimos 100 ms, e parar antes de
 * soltar zera.
 */
export function velocidadeDoGesto() {
	let pontos: Array<{ y: number; t: number }> = [];
	/** Fica de onde o dedo estava há 100 ms; num gesto mais curto, de onde começou. */
	const aparar = (t: number) => {
		while (pontos.length > 1 && pontos[1]!.t <= t - JANELA_MS) pontos.shift();
	};
	return {
		marcar(y: number, t: number) {
			pontos.push({ y, t });
			aparar(t);
		},
		/** Lê e recomeça. */
		aoSoltar(t: number): number {
			aparar(t);
			const [de] = pontos;
			const ate = pontos[pontos.length - 1];
			pontos = [];
			if (!de || !ate) return 0;
			return (ate.y - de.y) / Math.max(1, Math.min(JANELA_MS, t - de.t));
		}
	};
}
