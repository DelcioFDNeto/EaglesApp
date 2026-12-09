import { movimentoReduzido } from '$lib/transicoes';

export type OpcoesHolofote = {
	ativo?: boolean;
};

/**
 * Ação Svelte leve de holofote reativo ao cursor para superfícies de destaque
 * (banner de saudação, ingresso do próximo encontro e cartões KPI clicáveis).
 *
 * Move apenas o elemento folha `[data-holofote]` via `translate3d` dentro de um
 * único `requestAnimationFrame` por quadro — zero recálculo de estilo nos filhos,
 * inativo em telas touch (`pointerType === 'touch'`) e em `prefers-reduced-motion`.
 */
export function holofote(no: HTMLElement, opcoes: OpcoesHolofote = {}) {
	let ligado = opcoes.ativo ?? true;
	let raf = 0;
	let pendente: { x: number; y: number } | null = null;

	const buscarFolha = () => no.querySelector<HTMLElement>('[data-holofote]');

	function aplicar() {
		raf = 0;
		if (!ligado || !pendente) return;
		const folha = buscarFolha();
		if (!folha) return;
		const rect = no.getBoundingClientRect();
		const x = Math.max(0, Math.min(rect.width, pendente.x - rect.left));
		const y = Math.max(0, Math.min(rect.height, pendente.y - rect.top));
		folha.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
		folha.style.opacity = '1';
	}

	function aoMover(e: PointerEvent) {
		if (!ligado || e.pointerType === 'touch' || movimentoReduzido()) return;
		pendente = { x: e.clientX, y: e.clientY };
		if (!raf) raf = requestAnimationFrame(aplicar);
	}

	function aoSair() {
		if (raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
		pendente = null;
		const folha = buscarFolha();
		if (folha) folha.style.opacity = '0';
	}

	no.addEventListener('pointermove', aoMover, { passive: true });
	no.addEventListener('pointerleave', aoSair, { passive: true });
	no.addEventListener('pointercancel', aoSair, { passive: true });

	return {
		update(novas: OpcoesHolofote = {}) {
			ligado = novas.ativo ?? true;
			if (!ligado) aoSair();
		},
		destroy() {
			if (raf) cancelAnimationFrame(raf);
			no.removeEventListener('pointermove', aoMover);
			no.removeEventListener('pointerleave', aoSair);
			no.removeEventListener('pointercancel', aoSair);
		}
	};
}
