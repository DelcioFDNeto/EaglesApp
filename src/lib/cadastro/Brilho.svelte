<script lang="ts">
	/**
	 * Parte pronta: um brilho atravessa a carta, uma vez. `vezes` conta as partes
	 * terminadas nesta visita; cada número novo passa um brilho. Quem usa dá a
	 * posição (`position: relative`) e o canto arredondado: o brilho não passa dele.
	 */
	let { vezes }: { vezes: number } = $props();
</script>

{#key vezes}
	{#if vezes > 0}<span class="corte" aria-hidden="true"><span class="brilho"></span></span>{/if}
{/key}

<style>
	.corte,
	.brilho {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.corte {
		overflow: hidden;
		border-radius: inherit;
	}

	.brilho {
		background: linear-gradient(
			105deg,
			transparent 35%,
			rgb(255 255 255 / 0.28) 50%,
			transparent 65%
		);
		transform: translateX(-110%);
		animation: atravessar 600ms var(--ease-movimento) 120ms both;
	}

	@keyframes atravessar {
		to {
			transform: translateX(110%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.brilho {
			display: none;
		}
	}
</style>
