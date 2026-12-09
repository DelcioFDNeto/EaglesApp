/**
 * Utilitários leves de microinteração do Hall da Fama (zero dependências).
 *
 * Princípios de performance e acessibilidade:
 *  - Atualiza apenas o elemento alvo via `requestAnimationFrame`, sem estado reativo por frame.
 *  - Ignora toque (`pointerType === 'touch'`) para não deixar hover preso no celular.
 *  - Desliga completamente quando `desativado` (modo calmo / `prefers-reduced-motion`).
 */

export type ResultadoTilt = {
	rx: number;
	ry: number;
	gx: number;
	gy: number;
};

/** Calcula ângulos de inclinação 3D e posição do reflexo especular a partir de `nx, ny ∈ [-1, 1]`. */
export function calcularTilt3D(
	nx: number,
	ny: number,
	maxGrausX = 9,
	maxGrausY = maxGrausX
): ResultadoTilt {
	const cx = Math.max(-1, Math.min(1, nx));
	const cy = Math.max(-1, Math.min(1, ny));
	return {
		rx: Number((-cy * maxGrausX).toFixed(2)) || 0,
		ry: Number((cx * maxGrausY).toFixed(2)) || 0,
		gx: Number((((cx + 1) / 2) * 100).toFixed(1)) || 0,
		gy: Number((((cy + 1) / 2) * 100).toFixed(1)) || 0
	};
}

export type OpcoesTilt = {
	maxGrausX?: number;
	maxGrausY?: number;
	desativado?: boolean;
};

/**
 * Ação Svelte de inclinação 3D + reflexo especular no ponteiro fino (desktop).
 * Escreve `--tilt-rx`, `--tilt-ry`, `--brilho-x`, `--brilho-y` e `data-inclinando` no próprio nó.
 */
export function inclinacao3d(no: HTMLElement, opcoes: OpcoesTilt = {}) {
	let cfg = {
		maxGrausX: opcoes.maxGrausX ?? 9,
		maxGrausY: opcoes.maxGrausY ?? opcoes.maxGrausX ?? 9,
		desativado: opcoes.desativado ?? false
	};

	let raf = 0;
	let pendente: { clientX: number; clientY: number } | null = null;
	let ativo = false;

	function limpar() {
		if (raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
		pendente = null;
		ativo = false;
		delete no.dataset.inclinando;
		no.style.setProperty('--tilt-rx', '0deg');
		no.style.setProperty('--tilt-ry', '0deg');
		no.style.setProperty('--tilt-ativo', '0');
		no.style.setProperty('--tilt-dur', '340ms');
		no.style.setProperty('--tilt-escala', '1');
		no.style.setProperty('--tilt-pausa', 'running');
	}

	function aplicarFrame() {
		raf = 0;
		if (!pendente || cfg.desativado) return;
		const rect = no.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return;
		const nx = ((pendente.clientX - rect.left) / rect.width) * 2 - 1;
		const ny = ((pendente.clientY - rect.top) / rect.height) * 2 - 1;
		const { rx, ry, gx, gy } = calcularTilt3D(nx, ny, cfg.maxGrausX, cfg.maxGrausY);
		no.style.setProperty('--tilt-rx', `${rx}deg`);
		no.style.setProperty('--tilt-ry', `${ry}deg`);
		no.style.setProperty('--brilho-x', `${gx}%`);
		no.style.setProperty('--brilho-y', `${gy}%`);
		no.style.setProperty('--tilt-ativo', '1');
		no.style.setProperty('--tilt-dur', '65ms');
		no.style.setProperty('--tilt-escala', '1.045');
		no.style.setProperty('--tilt-pausa', 'paused');
		if (!ativo) {
			ativo = true;
			no.dataset.inclinando = '1';
		}
	}

	function aoMover(e: PointerEvent) {
		if (cfg.desativado || e.pointerType === 'touch') return;
		pendente = { clientX: e.clientX, clientY: e.clientY };
		if (!raf) raf = requestAnimationFrame(aplicarFrame);
	}

	function aoSair() {
		if (!ativo && !raf) return;
		limpar();
	}

	no.addEventListener('pointermove', aoMover, { passive: true });
	no.addEventListener('pointerleave', aoSair, { passive: true });
	no.addEventListener('pointercancel', aoSair, { passive: true });

	return {
		update(novas: OpcoesTilt = {}) {
			cfg = {
				maxGrausX: novas.maxGrausX ?? 9,
				maxGrausY: novas.maxGrausY ?? novas.maxGrausX ?? 9,
				desativado: novas.desativado ?? false
			};
			if (cfg.desativado) limpar();
		},
		destroy() {
			if (raf) cancelAnimationFrame(raf);
			no.removeEventListener('pointermove', aoMover);
			no.removeEventListener('pointerleave', aoSair);
			no.removeEventListener('pointercancel', aoSair);
		}
	};
}

/**
 * Decodificação cinética curta para dígitos/anos na abertura da cerimônia.
 * Resolve caractere por caractere da esquerda para a direita sem atrasar a cena.
 */
export function animarDecodificacao(
	alvo: string,
	duracaoMs: number,
	atrasoMs: number,
	aoAtualizar: (texto: string) => void
): () => void {
	if (typeof window === 'undefined' || !alvo) {
		aoAtualizar(alvo);
		return () => {};
	}
	const digitos = '0123456789';
	const letras = 'EAGLESAWARDS2026';
	let raf = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let parado = false;

	const iniciar = () => {
		if (parado) return;
		const t0 = performance.now();
		const passo = (agora: number) => {
			if (parado) return;
			const p = Math.min(1, (agora - t0) / Math.max(1, duracaoMs));
			const revelados = Math.floor(p * alvo.length);
			let saida = '';
			for (let i = 0; i < alvo.length; i++) {
				const ch = alvo[i]!;
				if (i < revelados || ch === ' ') {
					saida += ch;
				} else {
					const fonte = /\d/.test(ch) ? digitos : letras;
					const idx = Math.floor((agora / 38 + i * 7) % fonte.length);
					saida += fonte[idx]!;
				}
			}
			aoAtualizar(saida);
			if (p < 1) {
				raf = requestAnimationFrame(passo);
			} else {
				aoAtualizar(alvo);
			}
		};
		raf = requestAnimationFrame(passo);
	};

	if (atrasoMs > 0) {
		timer = setTimeout(iniciar, atrasoMs);
	} else {
		iniciar();
	}

	return () => {
		parado = true;
		if (timer !== undefined) clearTimeout(timer);
		if (raf) cancelAnimationFrame(raf);
	};
}
