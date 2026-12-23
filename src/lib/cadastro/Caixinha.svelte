<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';

	/** Caixa de marcar da ficha: a linha inteira é o alvo, e o visto se desenha ao marcar. */
	let {
		marcada = $bindable(false),
		destaque = false,
		children,
		...resto
	}: {
		marcada?: boolean;
		/** Com moldura: para a autorização, que precisa ser vista. */
		destaque?: boolean;
		children: Snippet;
	} & Omit<HTMLInputAttributes, 'type' | 'checked' | 'children'> = $props();
</script>

<label class="caixinha" class:destaque class:invalida={resto['aria-invalid'] === 'true'}>
	<span class="caixa">
		<input type="checkbox" bind:checked={marcada} {...resto} />
		<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" /></svg>
	</span>
	<span>{@render children()}</span>
</label>

<style>
	.caixinha {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		cursor: pointer;
	}

	.destaque {
		align-items: flex-start;
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		transition:
			border-color var(--transicao),
			background-color var(--transicao);
	}

	.destaque:has(input:checked) {
		border-color: rgb(239 90 102 / 0.55);
		background: rgb(200 32 47 / 0.08);
	}

	.destaque.invalida {
		border-color: var(--cor-erro);
	}

	.caixa {
		position: relative;
		flex: none;
		width: 24px;
		height: 24px;
	}

	input {
		appearance: none;
		-webkit-appearance: none;
		display: block;
		width: 24px;
		height: 24px;
		margin: 0;
		border: 1.5px solid var(--cor-linha-forte);
		border-radius: 7px;
		background: transparent;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao);
	}

	input:checked {
		background: #c8202f;
		border-color: #c8202f;
	}

	input:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	svg {
		position: absolute;
		inset: 4px;
		pointer-events: none;
		fill: none;
		stroke: #ffffff;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	path {
		stroke-dasharray: 14;
		stroke-dashoffset: 14;
		transition: stroke-dashoffset var(--dur-indicador) var(--ease-saida);
	}

	input:checked + svg path {
		stroke-dashoffset: 0;
	}

	@media (prefers-reduced-motion: reduce) {
		path {
			transition: none;
		}
	}
</style>
