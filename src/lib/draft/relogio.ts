/**
 * O tempo da revelação: um roteiro que espera, pausa, adianta e para.
 *
 * `esperar` devolve `false` quando o relógio parou: o roteiro sai dali sem mexer mais na tela.
 */
export type Relogio = {
	esperar(ms: number): Promise<boolean>;
	pausar(): void;
	seguir(): void;
	/** Solta a espera de agora, sem esperar o resto. */
	adiantar(): void;
	parar(): void;
};

export function criarRelogio(): Relogio {
	let parado = false;
	let pausado = false;
	let espera: { falta: number; desde: number; soltar: (seguiu: boolean) => void } | null = null;
	let alarme: ReturnType<typeof setTimeout> | undefined;

	function soltar(seguiu: boolean) {
		clearTimeout(alarme);
		const atual = espera;
		espera = null;
		atual?.soltar(seguiu);
	}

	function contar() {
		if (!espera || pausado) return;
		espera.desde = Date.now();
		alarme = setTimeout(() => soltar(true), espera.falta);
	}

	return {
		esperar(ms) {
			if (parado) return Promise.resolve(false);
			return new Promise((resolve) => {
				espera = { falta: ms, desde: Date.now(), soltar: resolve };
				contar();
			});
		},
		pausar() {
			if (pausado) return;
			pausado = true;
			clearTimeout(alarme);
			if (espera) espera.falta = Math.max(0, espera.falta - (Date.now() - espera.desde));
		},
		seguir() {
			if (!pausado) return;
			pausado = false;
			contar();
		},
		adiantar: () => soltar(true),
		parar() {
			parado = true;
			soltar(false);
		}
	};
}
