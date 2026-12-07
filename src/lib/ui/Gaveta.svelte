<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import Icone from './Icone.svelte';

	/**
	 * Bottom sheet / gaveta móvel interrompível.
	 * Curva iOS `cubic-bezier(0.32, 0.72, 0, 1)`, arraste 1:1 direto no DOM
	 * (zero estado reativo no pointermove), fechamento por distância ou velocidade.
	 */
	let {
		aberta = $bindable(false),
		titulo,
		children
	}: {
		aberta: boolean;
		titulo: string;
		children: Snippet;
	} = $props();

	let painelEl: HTMLElement | undefined = $state();
	let fundoEl: HTMLElement | undefined = $state();
	let fechando = $state(false);
	let renderizar = $state(false);

	// Controle de gesto direto no DOM (sem re-render por frame).
	let arrastando = false;
	let inicioY = 0;
	let inicioTempo = 0;
	let deltaY = 0;

	$effect(() => {
		if (aberta) {
			renderizar = true;
			fechando = false;
			tick().then(() => {
				painelEl?.focus();
			});
		} else if (renderizar) {
			fechando = true;
			const timer = setTimeout(() => {
				renderizar = false;
				fechando = false;
			}, 260);
			return () => clearTimeout(timer);
		}
	});

	function fechar() {
		aberta = false;
	}

	function aoTeclar(e: KeyboardEvent) {
		if (e.key === 'Escape' && aberta) {
			e.preventDefault();
			fechar();
		}
	}

	let alturaArraste = 360;

	function iniciarArraste(e: PointerEvent) {
		if (arrastando || !painelEl) return;
		arrastando = true;
		inicioY = e.clientY;
		inicioTempo = performance.now();
		deltaY = 0;
		alturaArraste = painelEl.offsetHeight || 360;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		painelEl.style.transition = 'none';
		if (fundoEl) fundoEl.style.transition = 'none';
	}

	function moverArraste(e: PointerEvent) {
		if (!arrastando || !painelEl) return;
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
		const tempo = Math.max(1, performance.now() - inicioTempo);
		const velocidade = deltaY / tempo;

		if (deltaY > alturaArraste * 0.35 || velocidade > 0.35) {
			painelEl.style.transform = '';
			fechar();
		} else {
			painelEl.style.transform = '';
		}
		deltaY = 0;
	}

	/**
	 * A gaveta abre no fim do <body>. Dentro de uma tela, ela ficaria no contexto de
	 * empilhamento da área de conteúdo (o `view-transition-name` das transições cria um), e a
	 * barra inferior e o topo passariam por cima dela e do fundo escurecido. Os eventos seguem
	 * funcionando: o Svelte escuta os delegados também no `document`.
	 */
	function noCorpo(no: HTMLElement) {
		document.body.appendChild(no);
		return {
			destroy() {
				no.remove();
			}
		};
	}
</script>

<svelte:window onkeydown={aoTeclar} />

{#if renderizar}
	<div class="camada" class:fechando use:noCorpo>
		<div class="fundo" bind:this={fundoEl} aria-hidden="true" onclick={fechar}></div>
		<div
			class="painel"
			role="dialog"
			aria-modal="true"
			aria-label={titulo}
			tabindex="-1"
			bind:this={painelEl}
		>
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
				<h2>{titulo}</h2>
				<button type="button" class="fechar" aria-label="Fechar" onclick={fechar}>
					<Icone nome="fechar" tamanho={18} />
				</button>
			</div>

			<div class="corpo">
				{@render children()}
			</div>
		</div>
	</div>
{/if}

<style>
	.camada {
		position: fixed;
		inset: 0;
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

	.fechando .fundo {
		opacity: 0;
		transition: opacity 220ms var(--ease-saida);
	}

	.painel {
		position: relative;
		z-index: 1;
		width: min(100%, 540px);
		max-height: min(86dvh, 720px);
		display: flex;
		flex-direction: column;
		background: var(--cor-superficie-elevada);
		border-top: 1px solid var(--cor-linha);
		border-radius: 20px 20px 0 0;
		box-shadow: var(--sombra-3);
		padding-bottom: env(safe-area-inset-bottom, 0px);
		transform: translateY(0);
		transition: transform var(--dur-gaveta) var(--ease-gaveta);

		@starting-style {
			transform: translateY(100%);
		}
	}

	.painel:focus {
		outline: none;
	}

	.fechando .painel {
		transform: translateY(100%);
		transition: transform 240ms var(--ease-gaveta);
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
		gap: var(--esp-3);
		padding: var(--esp-1) var(--esp-4) var(--esp-3);
		border-bottom: 1px solid var(--cor-linha-sutil);
	}

	h2 {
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
		.fechando .painel {
			opacity: 0;
			transform: none;
		}
	}
</style>
