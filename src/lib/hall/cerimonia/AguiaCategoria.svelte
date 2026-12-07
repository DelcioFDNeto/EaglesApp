<script lang="ts">
	/**
	 * Renderiza a águia escolhida para uma categoria do Eagles Awards.
	 * - `padrao`: usa o <BrasaoAguia> clássico de asas que se abrem.
	 * - Qualquer outra chave do catálogo: renderiza a imagem WebP recortada com a animação
	 *   temática configurada para ela (`flutuar`, `pulsar`, `balancar`, `pousar`, `brilhar`).
	 */
	import BrasaoAguia from '$lib/arena/BrasaoAguia.svelte';
	import { buscarAguiaAward, type ChaveAguiaAward } from '$shared/hall/aguias-awards';

	let {
		aguia = 'padrao',
		tamanho = 180,
		animar = false,
		atraso = 140
	}: {
		aguia?: ChaveAguiaAward | string | null;
		tamanho?: number;
		animar?: boolean;
		atraso?: number;
	} = $props();

	const item = $derived(buscarAguiaAward(aguia));
</script>

{#if item.src === null}
	<BrasaoAguia {tamanho} abrir={animar} {atraso} imediato />
{:else}
	<span
		class="aguia-custom"
		class:animar
		data-mov={item.movimento}
		style="--t: {tamanho}px; --atraso: {atraso}ms"
		aria-hidden="true"
	>
		<img src={item.src} alt="" class="imagem" loading="eager" decoding="async" draggable="false" />
	</span>
{/if}

<style>
	.aguia-custom {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: calc(var(--t) * 1.25);
		height: var(--t);
		flex: none;
	}

	.imagem {
		display: block;
		max-width: 100%;
		max-height: 100%;
		width: auto;
		height: auto;
		object-fit: contain;
		filter: drop-shadow(0 14px 24px rgba(0, 0, 0, 0.6))
			drop-shadow(0 0 18px rgba(242, 193, 78, 0.28));
	}

	.animar[data-mov='flutuar'] .imagem {
		animation:
			chegar-heroico 680ms var(--ease-saida) var(--atraso) both,
			flutuar 3.6s ease-in-out calc(var(--atraso) + 680ms) infinite;
	}

	.animar[data-mov='pulsar'] .imagem {
		animation:
			chegar-heroico 680ms var(--ease-saida) var(--atraso) both,
			pulsar-suave 2.8s ease-in-out calc(var(--atraso) + 680ms) infinite;
	}

	.animar[data-mov='balancar'] .imagem {
		transform-origin: 50% 85%;
		animation:
			chegar-heroico 680ms var(--ease-saida) var(--atraso) both,
			balancar 3.2s ease-in-out calc(var(--atraso) + 680ms) infinite;
	}

	.animar[data-mov='pousar'] .imagem {
		animation:
			rasante 780ms cubic-bezier(0.2, 0.85, 0.25, 1) var(--atraso) both,
			flutuar 4s ease-in-out calc(var(--atraso) + 780ms) infinite;
	}

	.animar[data-mov='brilhar'] .imagem {
		animation:
			surgir-brilho 720ms var(--ease-saida) var(--atraso) both,
			flutuar 3.4s ease-in-out calc(var(--atraso) + 720ms) infinite;
	}

	.animar[data-mov='pular'] .imagem {
		animation:
			chegar-heroico 620ms var(--ease-saida) var(--atraso) both,
			pular-animado 1.45s ease-in-out calc(var(--atraso) + 620ms) infinite;
	}

	.animar[data-mov='tremer'] .imagem {
		animation:
			chegar-heroico 680ms var(--ease-saida) var(--atraso) both,
			tremer-tonto 2.6s ease-in-out calc(var(--atraso) + 680ms) infinite;
	}

	@keyframes chegar-heroico {
		from {
			opacity: 0;
			transform: translateY(22px) scale(0.76);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes rasante {
		0% {
			opacity: 0;
			transform: translate(70px, -55px) rotate(12deg) scale(0.68);
		}
		35% {
			opacity: 1;
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes surgir-brilho {
		0% {
			opacity: 0;
			transform: scale(0.72);
			filter: drop-shadow(0 0 36px rgba(255, 241, 184, 0.9)) brightness(1.35);
		}
		100% {
			opacity: 1;
			transform: none;
			filter: drop-shadow(0 14px 24px rgba(0, 0, 0, 0.6))
				drop-shadow(0 0 18px rgba(242, 193, 78, 0.28));
		}
	}

	@keyframes flutuar {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-7px);
		}
	}

	@keyframes pulsar-suave {
		0%,
		100% {
			transform: scale(1);
		}
		50% {
			transform: scale(1.04);
		}
	}

	@keyframes balancar {
		0%,
		100% {
			transform: rotate(-3deg);
		}
		50% {
			transform: rotate(3deg);
		}
	}

	@keyframes pular-animado {
		0%,
		100% {
			transform: translateY(0) scale(1);
		}
		35% {
			transform: translateY(-10px) scale(1.03) rotate(-1.5deg);
		}
		65% {
			transform: translateY(-3px) rotate(1.5deg);
		}
	}

	@keyframes tremer-tonto {
		0%,
		100% {
			transform: translateX(0) rotate(0deg);
		}
		15% {
			transform: translateX(-3px) rotate(-2deg);
		}
		30% {
			transform: translateX(3px) rotate(2deg);
		}
		45% {
			transform: translateX(-2px) rotate(-1.2deg);
		}
		60% {
			transform: translateX(2px) rotate(1.2deg);
		}
		75% {
			transform: translateX(0) rotate(0deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.imagem {
			animation: none !important;
		}
	}
</style>
