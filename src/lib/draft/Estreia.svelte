<script lang="ts">
	import type { Snippet } from 'svelte';
	import VersoCarta from './VersoCarta.svelte';

	/**
	 * O Draft ainda fechado: um leque com uma carta virada para cada time, sobre a mesma cena da
	 * revelação. O leque abre uma vez ao aparecer; com mouse, abre um pouco mais.
	 */
	let {
		titulo,
		detalhe,
		cartas = 4,
		children
	}: {
		titulo: string;
		detalhe: string;
		/** Quantas cartas no leque. */
		cartas?: number;
		children: Snippet;
	} = $props();
</script>

<section class="estreia tema-escuro">
	<div class="leque" aria-hidden="true">
		{#each { length: cartas } as _, i (i)}
			<div class="carta" style="--i: {i - (cartas - 1) / 2}; --ordem: {i}"><VersoCarta /></div>
		{/each}
	</div>
	<div class="texto">
		<h2>{titulo}</h2>
		<p>{detalhe}</p>
		<div class="acoes">{@render children()}</div>
	</div>
</section>

<style>
	.estreia {
		display: grid;
		gap: var(--esp-4);
		padding: var(--esp-5) var(--esp-4);
		border-radius: 20px;
		background:
			radial-gradient(ellipse 80% 70% at 50% -10%, rgb(255 176 160 / 0.2), transparent 70%),
			radial-gradient(ellipse 100% 60% at 50% 112%, rgb(200 32 47 / 0.5), transparent 74%), #100508;
		color: var(--cor-texto);
		overflow: hidden;
	}

	.leque {
		position: relative;
		height: 216px;
	}

	.carta {
		position: absolute;
		top: 18px;
		left: calc(50% - 62px);
		width: 124px;
		aspect-ratio: 5 / 7;
		border-radius: 7% / 5%;
		transform: rotate(calc(var(--i) * var(--abre, 13deg)));
		transform-origin: 50% 135%;
		transition: transform 420ms var(--ease-saida);
		animation: abrir-leque 700ms var(--ease-saida) calc(120ms + var(--ordem) * 45ms) backwards;
	}

	@keyframes abrir-leque {
		from {
			opacity: 0;
			transform: translateY(46px) rotate(0deg);
		}
	}

	@media (hover: hover) {
		.estreia:hover .carta {
			--abre: 17deg;
		}
	}

	.texto {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
		text-align: center;
	}

	h2 {
		margin: 0;
		font-size: clamp(1.6rem, 6.4vw, 2.4rem);
		letter-spacing: -0.03em;
		line-height: 1.08;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}

	p {
		margin: 0;
		max-width: 52ch;
		color: var(--cor-texto-2);
		text-wrap: pretty;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--esp-2);
		margin-top: var(--esp-2);
	}

	@media (min-width: 860px) {
		.estreia {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-items: center;
			padding: var(--esp-6);
		}

		.leque {
			order: 2;
			height: 280px;
		}

		.carta {
			left: calc(50% - 82px);
			width: 164px;
		}

		.texto {
			align-items: flex-start;
			text-align: left;
		}

		.acoes {
			justify-content: flex-start;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.carta {
			transition: none;
			animation: none;
		}
	}
</style>
