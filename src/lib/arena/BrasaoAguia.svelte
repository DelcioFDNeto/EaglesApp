<script lang="ts">
	/**
	 * Brasão dos Eagles: a cabeça da logo ao centro e duas asas abertas atrás.
	 * Decorativo (o nome "Eagles" ou o título da tela ficam no texto ao lado).
	 *
	 * `abrir`: as asas abrem uma vez ao aparecer, girando pela raiz, escondida
	 * atrás da cabeça. A raiz da asa fica em 94,5% × 89% do desenho (asa.svg).
	 */
	let { tamanho = 120, abrir = false }: { tamanho?: number; abrir?: boolean } = $props();
</script>

<span class="brasao" class:abrir style="--t: {tamanho}px" aria-hidden="true">
	<span class="asa esquerda"><img src="/arte/asa.svg" alt="" width="217" height="276" /></span>
	<span class="asa direita"><img src="/arte/asa.svg" alt="" width="217" height="276" /></span>
	<img class="cabeca" src="/arte/aguia-cabeca.webp" alt="" width="371" height="401" />
</span>

<style>
	.brasao {
		position: relative;
		display: block;
		flex: none;
		width: var(--t);
		height: calc(var(--t) * 0.84);
	}

	.asa {
		position: absolute;
		top: 4%;
		width: 46.2%;
	}

	.asa img,
	.cabeca {
		display: block;
		width: 100%;
		height: auto;
	}

	.esquerda {
		right: 51.2%;
		transform-origin: 94.5% 89%;
	}

	.direita {
		left: 51.2%;
		transform-origin: 5.5% 89%;
	}

	.direita img {
		transform: scaleX(-1);
	}

	.cabeca {
		position: absolute;
		left: 22%;
		bottom: 2%;
		width: 56%;
	}

	/* Abre uma vez: as asas saem de trás da cabeça e passam um pouco do ponto. */
	.abrir .esquerda {
		animation: abrir-esquerda 760ms var(--ease-saida) 140ms both;
	}

	.abrir .direita {
		animation: abrir-direita 760ms var(--ease-saida) 140ms both;
	}

	.abrir .cabeca {
		animation: cabeca-chega 420ms var(--ease-saida) both;
	}

	@keyframes abrir-esquerda {
		0% {
			opacity: 0;
			transform: rotate(35deg);
		}
		55% {
			opacity: 1;
			transform: rotate(-5deg);
		}
		100% {
			transform: rotate(0deg);
		}
	}

	@keyframes abrir-direita {
		0% {
			opacity: 0;
			transform: rotate(-35deg);
		}
		55% {
			opacity: 1;
			transform: rotate(5deg);
		}
		100% {
			transform: rotate(0deg);
		}
	}

	@keyframes cabeca-chega {
		from {
			opacity: 0;
			transform: translateY(6px) scale(0.96);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.abrir .esquerda,
		.abrir .direita,
		.abrir .cabeca {
			animation: none;
		}
	}
</style>
