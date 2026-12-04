<script lang="ts">
	/**
	 * Progresso do cadastro como trilha de voo: um ponto por etapa, a linha
	 * enche por `scaleX` e a águia avança por `translateX` (nada que recalcule o
	 * layout). Para o leitor de tela, é uma barra de progresso comum.
	 */
	let { posicao, total }: { posicao: number; total: number } = $props();

	const fracao = $derived(total > 0 ? Math.min(1, Math.max(0, posicao / total)) : 0);
	/** Onde fica cada ponto na pista (0–1), um por etapa. */
	const pontos = $derived(Array.from({ length: total }, (_, i) => (i + 1) / total));
</script>

<div class="trilha">
	<div
		class="pista"
		style="--f: {fracao}"
		role="progressbar"
		aria-label="Progresso da ficha"
		aria-valuemin="0"
		aria-valuemax={total}
		aria-valuenow={posicao}
		aria-valuetext="Etapa {posicao} de {total}"
	>
		<span class="linha"></span>
		<span class="linha cheia"></span>
		{#each pontos as p, i (i)}
			<span class="ponto" class:feito={i < posicao} style="--p: {p}"></span>
		{/each}
		<span class="voo"
			><img src="/arte/aguia-cabeca.webp" alt="" width="28" height="30" decoding="async" /></span
		>
	</div>
	<p class="rotulo" aria-hidden="true">Etapa {posicao} de {total}</p>
</div>

<style>
	.trilha {
		display: flex;
		align-items: center;
		gap: var(--esp-4);
	}

	.pista {
		position: relative;
		flex: 1;
		height: 30px;
		/* Espaço para a águia e o último ponto não passarem da borda. */
		margin-inline: 14px;
	}

	.linha {
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 4px;
		margin-top: -2px;
		border-radius: var(--raio-cheio);
		background: rgb(244 238 238 / 0.1);
	}

	.cheia {
		background: linear-gradient(90deg, #a91825, #ef5a66);
		transform-origin: left center;
		transform: scaleX(var(--f));
		transition: transform 600ms var(--ease-movimento);
	}

	.ponto {
		position: absolute;
		top: 50%;
		left: calc(var(--p) * 100%);
		width: 8px;
		height: 8px;
		margin: -4px 0 0 -4px;
		border-radius: var(--raio-cheio);
		background: #3b1e25;
		transition: background-color 300ms var(--ease-saida);
	}

	.ponto.feito {
		background: #ef5a66;
	}

	/* A caixa da águia tem a largura da pista: translateX(f × 100%) a leva ao ponto. */
	.voo {
		position: absolute;
		inset: 0;
		pointer-events: none;
		transform: translateX(calc(var(--f) * 100%));
		transition: transform 600ms var(--ease-movimento);
	}

	.voo img {
		position: absolute;
		left: -14px;
		top: 0;
		width: 28px;
		height: auto;
		/* A águia da logo olha para a esquerda; aqui ela voa para a frente. */
		transform: scaleX(-1);
		filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.5));
	}

	.rotulo {
		flex: none;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		font-variant-numeric: tabular-nums;
	}

	@media (prefers-reduced-motion: reduce) {
		.cheia,
		.voo,
		.ponto {
			transition: none;
		}
	}
</style>
