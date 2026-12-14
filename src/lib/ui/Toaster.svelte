<script lang="ts">
	import { onMount } from 'svelte';
	import { toasts, type TomToast } from '$lib/toasts.svelte';

	const CAMINHOS: Record<TomToast, string> = {
		info: 'M10 6.2v.6M10 9v5',
		sucesso: 'M6 10.5l2.6 2.6L14 7.8',
		aviso: 'M10 6v5M10 13.4v.6',
		erro: 'M7 7l6 6M13 7l-6 6'
	};

	// Arraste 1:1 direto no DOM (zero estado reativo por pointermove).
	let arrastandoId: string | null = null;
	let inicioY = 0;
	let inicioTempo = 0;
	let deltaY = 0;

	onMount(() => {
		const aoMudarVisibilidade = () => {
			if (document.hidden) toasts.pausarTodos();
			else toasts.retomarTodos();
		};
		document.addEventListener('visibilitychange', aoMudarVisibilidade);
		return () => document.removeEventListener('visibilitychange', aoMudarVisibilidade);
	});

	function iniciarArraste(e: PointerEvent, id: string) {
		if (arrastandoId !== null) return;
		if ((e.target as HTMLElement).closest('button')) return;
		const el = e.currentTarget as HTMLElement;
		arrastandoId = id;
		inicioY = e.clientY;
		inicioTempo = performance.now();
		deltaY = 0;
		el.setPointerCapture(e.pointerId);
		el.style.transition = 'none';
		toasts.pausarTodos();
	}

	function moverArraste(e: PointerEvent, id: string) {
		if (arrastandoId !== id) return;
		const el = e.currentTarget as HTMLElement;
		const bruto = e.clientY - inicioY;
		// Resistência suave se puxar para cima; 1:1 ao arrastar para baixo (direção de saída).
		deltaY = bruto < 0 ? bruto * 0.2 : bruto;
		el.style.transform = `translateY(${deltaY}px)`;
		if (deltaY > 0) {
			el.style.opacity = String(Math.max(0.2, 1 - deltaY / 110));
		}
	}

	function finalizarArraste(e: PointerEvent, id: string) {
		if (arrastandoId !== id) return;
		const el = e.currentTarget as HTMLElement;
		arrastandoId = null;
		el.style.transition = '';
		const tempo = Math.max(1, performance.now() - inicioTempo);
		const velocidade = deltaY / tempo;

		if (deltaY >= 40 || velocidade > 0.25) {
			el.style.transform = 'translateY(115%)';
			el.style.opacity = '0';
			toasts.dispensar(id);
		} else {
			el.style.transform = '';
			el.style.opacity = '';
		}
		deltaY = 0;
		toasts.retomarTodos();
	}
	const toastsPolite = $derived(toasts.itens.filter((i) => i.tom !== 'erro'));
	const toastsAssertive = $derived(toasts.itens.filter((i) => i.tom === 'erro'));
</script>

{#snippet cartaoToast(item: (typeof toasts.itens)[number])}
	<div
		class="toast tom-{item.tom}"
		class:saindo={item.saindo}
		role="group"
		onpointerdown={(e) => iniciarArraste(e, item.id)}
		onpointermove={(e) => moverArraste(e, item.id)}
		onpointerup={(e) => finalizarArraste(e, item.id)}
		onpointercancel={(e) => finalizarArraste(e, item.id)}
	>
		<svg class="icone-tom" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
			<circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" stroke-width="1.5" />
			<path
				d={CAMINHOS[item.tom]}
				fill="none"
				stroke="currentColor"
				stroke-width="1.8"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
		<span class="texto">{item.texto}</span>
		<button
			type="button"
			class="fechar"
			aria-label="Fechar aviso"
			onclick={() => toasts.dispensar(item.id)}
		>
			<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
				<path
					d="M4.5 4.5l7 7M11.5 4.5l-7 7"
					fill="none"
					stroke="currentColor"
					stroke-width="1.7"
					stroke-linecap="round"
				/>
			</svg>
		</button>
	</div>
{/snippet}

<div
	class="toaster"
	role="region"
	aria-label="Notificações rápidas"
	onmouseenter={() => toasts.pausarTodos()}
	onmouseleave={() => toasts.retomarTodos()}
	onfocusin={() => toasts.pausarTodos()}
	onfocusout={() => toasts.retomarTodos()}
>
	<div class="grupo-toasts" role="status" aria-live="polite" aria-relevant="additions text">
		{#each toastsPolite as item (item.id)}
			{@render cartaoToast(item)}
		{/each}
	</div>
	<div class="grupo-toasts" role="alert" aria-live="assertive" aria-relevant="additions text">
		{#each toastsAssertive as item (item.id)}
			{@render cartaoToast(item)}
		{/each}
	</div>
</div>

<style>
	.toaster {
		position: fixed;
		right: var(--esp-4);
		left: var(--esp-4);
		bottom: calc(var(--altura-barra, 64px) + env(safe-area-inset-bottom, 0px) + var(--esp-3));
		z-index: 80;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
		pointer-events: none;
	}

	.grupo-toasts {
		display: flex;
		flex-direction: column;
		align-items: inherit;
		gap: var(--esp-2);
		width: 100%;
		pointer-events: none;
	}

	.grupo-toasts:empty {
		display: none;
	}

	@media (min-width: 960px) {
		.toaster {
			left: auto;
			right: var(--esp-5);
			bottom: var(--esp-5);
			align-items: flex-end;
		}
	}

	.toast {
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		width: min(100%, 380px);
		padding: var(--esp-3) var(--esp-3) var(--esp-3) var(--esp-4);
		border-radius: var(--raio-lg);
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie-elevada);
		color: var(--cor-texto);
		box-shadow: var(--sombra-3);
		font-size: var(--texto-sm);
		font-weight: 500;
		line-height: 1.4;
		touch-action: pan-x;
		cursor: grab;
		opacity: 1;
		transform: translateY(0) scale(1);
		/* Transição interrompível (nunca @keyframes em toasts). */
		transition:
			opacity 240ms var(--ease-saida),
			transform 320ms var(--ease-saida);

		@starting-style {
			opacity: 0;
			transform: translateY(24px) scale(0.96);
		}
	}

	.toast:active {
		cursor: grabbing;
	}

	.toast.saindo {
		opacity: 0;
		transform: translateY(20px) scale(0.96);
		transition:
			opacity 180ms var(--ease-saida),
			transform 200ms var(--ease-saida);
	}

	.icone-tom {
		flex: none;
	}

	.tom-sucesso {
		border-color: color-mix(in srgb, var(--cor-sucesso) 42%, var(--cor-linha));
	}
	.tom-sucesso .icone-tom {
		color: var(--cor-sucesso);
	}
	/* O visto se desenha ao chegar, como nas confirmações. */
	.tom-sucesso .icone-tom path {
		stroke-dasharray: 14;
		animation: desenhar-visto 280ms var(--ease-saida) 80ms both;
	}

	.tom-erro {
		border-color: color-mix(in srgb, var(--cor-erro) 45%, var(--cor-linha));
	}
	.tom-erro .icone-tom {
		color: var(--cor-erro);
	}

	.tom-aviso {
		border-color: color-mix(in srgb, var(--cor-aviso) 45%, var(--cor-linha));
	}
	.tom-aviso .icone-tom {
		color: var(--cor-aviso);
	}

	.tom-info .icone-tom {
		color: var(--cor-marca);
	}

	.texto {
		flex: 1;
		min-width: 0;
		overflow-wrap: break-word;
	}

	.fechar {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: var(--raio-sm);
		background: transparent;
		color: var(--cor-texto-3);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.fechar:active {
		transform: scale(0.92);
	}

	@media (hover: hover) and (pointer: fine) {
		.fechar:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.toast {
			transform: none;
			transition: opacity 150ms ease;

			@starting-style {
				opacity: 0;
				transform: none;
			}
		}
		.toast.saindo {
			transform: none;
		}
		.tom-sucesso .icone-tom path {
			animation: none;
		}
	}
</style>
