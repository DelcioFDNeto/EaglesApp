<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import Icone from './Icone.svelte';
	import { velocidadeDoGesto } from './velocidade';

	/**
	 * Bottom sheet / gaveta móvel interrompível.
	 * Usa <dialog> nativo: em modo modal (`showModal`), o navegador prende o foco
	 * dentro (focus trap), aplica `inert` ao fundo, fecha com `Esc` e devolve o
	 * foco ao gatilho ao fechar. Quando `modal={false}` (ex.: durante o Tour
	 * Guiado no celular), abre via `show()` para permanecer abaixo do cartão do tour.
	 *
	 * `variante="painel"`: altura fixa, com o conteúdo rolando por dentro; no
	 * computador, fica no canto e a tela continua à vista.
	 */
	let {
		aberta = $bindable(false),
		titulo,
		modal = true,
		variante = 'folha',
		antes = undefined,
		acoes = undefined,
		children
	}: {
		aberta: boolean;
		titulo: string;
		modal?: boolean;
		variante?: 'folha' | 'painel';
		/** À esquerda do título. */
		antes?: Snippet;
		/** Botões no topo, antes do Fechar. */
		acoes?: Snippet;
		children: Snippet;
	} = $props();

	const id = $props.id();
	let dialogo: HTMLDialogElement | undefined = $state();
	let painelEl: HTMLElement | undefined = $state();
	let fundoEl: HTMLElement | undefined = $state();
	let gatilhoAntes: HTMLElement | null = null;

	// Controle de gesto direto no DOM (sem re-render por frame).
	let arrastando = false;
	let inicioY = 0;
	let deltaY = 0;
	const gesto = velocidadeDoGesto();

	$effect(() => {
		if (!dialogo) return;
		if (aberta) {
			if (!dialogo.open) {
				if (modal) {
					gatilhoAntes = document.activeElement as HTMLElement | null;
					dialogo.showModal();
					void tick().then(() => {
						const primeiro = painelEl?.querySelector<HTMLElement>('[data-foco-inicial]');
						(primeiro ?? painelEl)?.focus({ preventScroll: true });
					});
				} else {
					dialogo.show();
				}
			}
		} else if (dialogo.open) {
			dialogo.close();
			if (gatilhoAntes?.isConnected) {
				const alvo = gatilhoAntes;
				gatilhoAntes = null;
				void tick().then(() => {
					if (document.activeElement === document.body || !document.activeElement) {
						alvo.focus({ preventScroll: true });
					}
				});
			} else {
				gatilhoAntes = null;
			}
		}
	});

	function fechar() {
		aberta = false;
	}

	let alturaArraste = 360;

	function iniciarArraste(e: PointerEvent) {
		if (arrastando || !painelEl) return;
		arrastando = true;
		inicioY = e.clientY;
		deltaY = 0;
		gesto.marcar(e.clientY, performance.now());
		alturaArraste = painelEl.offsetHeight || 360;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		painelEl.style.transition = 'none';
		if (fundoEl) fundoEl.style.transition = 'none';
	}

	function moverArraste(e: PointerEvent) {
		if (!arrastando || !painelEl) return;
		gesto.marcar(e.clientY, performance.now());
		const bruto = e.clientY - inicioY;
		// Resistência elástica acima da borda natural; 1:1 para baixo.
		deltaY = bruto < 0 ? bruto * 0.18 : bruto;
		painelEl.style.transform = `translateY(${deltaY}px)`;
		if (fundoEl && deltaY >= 0) {
			const prog = Math.min(1, deltaY / alturaArraste);
			fundoEl.style.opacity = String(1 - prog * 0.85);
		}
	}

	function finalizarArraste() {
		if (!arrastando || !painelEl) return;
		arrastando = false;
		painelEl.style.transition = '';
		if (fundoEl) {
			fundoEl.style.transition = '';
			fundoEl.style.opacity = '';
		}
		const velocidade = gesto.aoSoltar(performance.now());

		if (deltaY > alturaArraste * 0.35 || (deltaY > 0 && velocidade > 0.35)) {
			painelEl.style.transform = '';
			fechar();
		} else {
			painelEl.style.transform = '';
		}
		deltaY = 0;
	}
</script>

<dialog
	bind:this={dialogo}
	class="gaveta"
	class:fixa={variante === 'painel'}
	aria-labelledby="{id}-titulo"
	aria-modal={modal ? 'true' : undefined}
	onclose={() => (aberta = false)}
	oncancel={(e) => {
		e.preventDefault();
		fechar();
	}}
>
	<div class="camada">
		<div class="fundo" bind:this={fundoEl} aria-hidden="true" onclick={fechar}></div>
		<div class="painel" bind:this={painelEl} tabindex="-1">
			<div
				class="alca-area"
				aria-hidden="true"
				onpointerdown={iniciarArraste}
				onpointermove={moverArraste}
				onpointerup={finalizarArraste}
				onpointercancel={finalizarArraste}
			>
				<span class="alca"></span>
			</div>

			<div class="topo">
				{@render antes?.()}
				<h2 id="{id}-titulo">{titulo}</h2>
				{@render acoes?.()}
				<button type="button" class="fechar" aria-label="Fechar" onclick={fechar}>
					<Icone nome="fechar" tamanho={18} />
				</button>
			</div>

			<div class="corpo">
				{@render children()}
			</div>
		</div>
	</div>
</dialog>

<style>
	.gaveta {
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		overflow: visible;
	}

	.gaveta:not([open]) {
		display: none;
	}

	.gaveta::backdrop {
		background: transparent;
	}

	.camada {
		position: fixed;
		inset: 0 var(--tour-lado, 0px) 0 0;
		z-index: 60;
		display: flex;
		align-items: flex-end;
		justify-content: center;
	}

	.fundo {
		position: absolute;
		inset: 0;
		background: var(--cor-overlay);
		opacity: 1;
		transition: opacity 280ms var(--ease-gaveta);

		@starting-style {
			opacity: 0;
		}
	}

	.painel {
		position: relative;
		z-index: 1;
		width: min(100%, 540px);
		max-height: min(
			86dvh,
			720px,
			calc(100dvh - env(safe-area-inset-top, 0px) - var(--teclado-ios, 0px) - 12px)
		);
		display: flex;
		flex-direction: column;
		background: var(--cor-superficie-elevada);
		border-top: 1px solid var(--cor-linha);
		border-radius: 20px 20px 0 0;
		box-shadow: var(--sombra-3);
		padding-left: env(safe-area-inset-left, 0px);
		padding-right: env(safe-area-inset-right, 0px);
		padding-bottom: max(env(safe-area-inset-bottom, 0px), var(--teclado-ios, 0px));
		transform: translateY(0);
		transition: transform var(--dur-gaveta) var(--ease-gaveta);

		@starting-style {
			transform: translateY(100%);
		}
	}

	.painel:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: -2px;
	}

	.alca-area {
		display: flex;
		justify-content: center;
		padding: 10px 0 6px;
		touch-action: pan-x;
		cursor: grab;
	}

	.alca-area:active {
		cursor: grabbing;
	}

	.alca {
		width: 40px;
		height: 4px;
		border-radius: var(--raio-cheio);
		background: var(--cor-linha-forte);
		opacity: 0.6;
	}

	.topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-1);
		padding: var(--esp-1) var(--esp-4) var(--esp-3);
		border-bottom: 1px solid var(--cor-linha-sutil);
	}

	h2 {
		flex: 1;
		font-size: var(--texto-lg);
		font-weight: 700;
	}

	.fechar {
		display: inline-grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		margin-right: -8px;
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.fechar:active {
		transform: scale(0.93);
	}

	@media (hover: hover) and (pointer: fine) {
		.fechar:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}

	.corpo {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--esp-4);
		/* No tour, o fim do Menu rola até passar do cartão dele. */
		padding-bottom: calc(var(--esp-4) + var(--tour-fundo, 0px));
	}

	.fixa .painel {
		height: min(
			86dvh,
			720px,
			calc(100dvh - env(safe-area-inset-top, 0px) - var(--teclado-ios, 0px) - 12px)
		);
	}

	.fixa .corpo {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		overflow: hidden;
		padding: 0 var(--esp-3) var(--esp-3);
	}

	@media (min-width: 960px) {
		.fixa .camada {
			justify-content: flex-end;
			padding: var(--esp-5);
		}

		.fixa .fundo {
			background: transparent;
		}

		.fixa .painel {
			width: 408px;
			height: min(620px, 100%);
			max-height: none;
			border: 1px solid var(--cor-linha);
			border-radius: var(--raio-lg);
			transform-origin: bottom right;
			transition:
				opacity var(--dur-entrada) var(--ease-saida),
				transform var(--dur-entrada) var(--ease-saida);

			@starting-style {
				opacity: 0;
				transform: translateY(var(--esp-3)) scale(0.98);
			}
		}

		.fixa .alca-area {
			display: none;
		}

		.fixa .topo {
			padding-top: var(--esp-3);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.painel {
			transform: none;
			transition: opacity 150ms ease;

			@starting-style {
				opacity: 0;
				transform: none;
			}
		}
	}
</style>
