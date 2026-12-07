<script lang="ts">
	/**
	 * Brasão dos Eagles: a águia de frente, de asas abertas.
	 * Decorativo (o nome "Eagles" ou o título da tela ficam no texto ao lado).
	 *
	 * São três camadas do mesmo desenho (1912 × 1774): as asas ficam atrás do
	 * corpo, e a direita é a esquerda espelhada. As posições em % são os recortes
	 * dentro dele: mudar uma desencaixa a asa do ombro.
	 *
	 * `abrir`: as asas abrem uma vez ao aparecer, girando pelo ombro, depois de `atraso` ms.
	 * `lazy`: onde o brasão está escondido (convite no desktop), nada é baixado.
	 */
	let {
		tamanho = 120,
		abrir = false,
		atraso = 140,
		imediato = false
	}: { tamanho?: number; abrir?: boolean; atraso?: number; imediato?: boolean } = $props();
</script>

<span class="brasao" class:abrir style="--t: {tamanho}px; --atraso: {atraso}ms" aria-hidden="true">
	<span class="asa esquerda">
		<img
			src="/arte/brasao-asa.webp"
			alt=""
			width="296"
			height="410"
			loading={imediato ? 'eager' : 'lazy'}
		/>
	</span>
	<span class="asa direita">
		<img
			src="/arte/brasao-asa.webp"
			alt=""
			width="296"
			height="410"
			loading={imediato ? 'eager' : 'lazy'}
		/>
	</span>
	<img
		class="corpo"
		src="/arte/brasao-corpo.webp"
		alt=""
		width="326"
		height="412"
		loading={imediato ? 'eager' : 'lazy'}
	/>
</span>

<style>
	.brasao {
		position: relative;
		display: block;
		flex: none;
		width: var(--t);
		height: calc(var(--t) * 0.928);
	}

	.asa,
	.corpo {
		position: absolute;
	}

	.asa {
		top: 0.06%;
		width: 46.29%;
	}

	.asa img,
	.corpo {
		display: block;
		height: auto;
	}

	.asa img {
		width: 100%;
	}

	.esquerda {
		left: 0;
		transform-origin: 88% 66%;
	}

	.direita {
		left: 53.61%;
		transform-origin: 12% 66%;
	}

	.direita img {
		transform: scaleX(-1);
	}

	.corpo {
		left: 24.48%;
		top: 30.55%;
		width: 50.99%;
	}

	/* Abre uma vez: as asas saem erguidas, de trás do corpo, e passam um pouco do ponto. */
	.abrir .esquerda {
		animation: abrir-esquerda 760ms var(--ease-saida) var(--atraso) both;
	}

	.abrir .direita {
		animation: abrir-direita 760ms var(--ease-saida) var(--atraso) both;
	}

	.abrir .corpo {
		animation: corpo-chega 420ms var(--ease-saida) calc(var(--atraso) - 140ms) both;
	}

	@keyframes abrir-esquerda {
		0% {
			opacity: 0;
			transform: rotate(35deg) scale(0.8);
		}
		55% {
			opacity: 1;
			transform: rotate(-4deg);
		}
		100% {
			transform: rotate(0deg);
		}
	}

	@keyframes abrir-direita {
		0% {
			opacity: 0;
			transform: rotate(-35deg) scale(0.8);
		}
		55% {
			opacity: 1;
			transform: rotate(4deg);
		}
		100% {
			transform: rotate(0deg);
		}
	}

	@keyframes corpo-chega {
		from {
			opacity: 0;
			transform: translateY(6px) scale(0.96);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.abrir .esquerda,
		.abrir .direita,
		.abrir .corpo {
			animation: none;
		}
	}
</style>
