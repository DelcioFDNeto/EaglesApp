<script lang="ts">
	import { ARTE } from '$ui/arte';
	import type { Trilha } from './estado';

	/**
	 * Onde a pessoa está na ficha: um trecho por parte, que enche por `scaleX`, e
	 * a águia que avança por `translateX` (nada que recalcule o layout). No fim da
	 * trilha, a carta. Para o leitor de tela, é uma barra de progresso comum.
	 */
	let { trilha }: { trilha: Trilha } = $props();

	const fracao = $derived(trilha.feitas / trilha.total);
</script>

<div class="trilha">
	<div
		class="pista"
		style="--f: {fracao}"
		role="progressbar"
		aria-label="Progresso da ficha"
		aria-valuemin="0"
		aria-valuemax={trilha.total}
		aria-valuenow={trilha.feitas}
		aria-valuetext={trilha.texto}
	>
		{#each trilha.partes as parte (parte.rotulo)}
			<span class="trecho" style="--p: {parte.fracao}"><span class="cheio"></span></span>
		{/each}
		<span class="voo">
			<img
				src={ARTE.emblema.src}
				alt=""
				width={ARTE.emblema.largura}
				height={ARTE.emblema.altura}
			/>
		</span>
		<span class="chegada" class:pronta={fracao === 1}></span>
	</div>
	<p class="rotulo" aria-hidden="true">{trilha.texto}</p>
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
		display: flex;
		align-items: center;
		gap: 4px;
		height: 30px;
		/* Espaço para a águia e a carta do fim não passarem da borda. */
		margin: 0 26px 0 12px;
	}

	.trecho {
		flex: 1;
		height: 4px;
		border-radius: var(--raio-cheio);
		background: rgb(244 238 238 / 0.14);
		overflow: hidden;
	}

	.cheio {
		display: block;
		height: 100%;
		background: linear-gradient(90deg, #c8202f, #ef5a66);
		transform-origin: left center;
		transform: scaleX(var(--p));
		transition: transform 600ms var(--ease-movimento);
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
		left: -13px;
		top: 1px;
		width: 26px;
		height: auto;
		/* A águia da logo olha para a esquerda; aqui ela voa para a frente. */
		transform: scaleX(-1);
		filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.5));
	}

	/* O destino: a carta da pessoa, vazia até ela chegar. A águia pousa ao lado. */
	.chegada {
		position: absolute;
		right: -25px;
		top: 8px;
		width: 10px;
		height: 14px;
		border: 1.5px solid rgb(244 238 238 / 0.4);
		border-radius: 3px;
		transition:
			background-color 300ms var(--ease-saida),
			border-color 300ms var(--ease-saida);
	}

	.chegada.pronta {
		background: #ef5a66;
		border-color: #ef5a66;
	}

	/* Largura fixa: o texto muda de parte e a pista não muda de tamanho. */
	.rotulo {
		flex: none;
		min-width: 8.1rem;
		font-size: var(--texto-sm);
		font-weight: 600;
		text-align: right;
		color: var(--cor-texto-2);
		font-variant-numeric: tabular-nums;
	}

	@media (prefers-reduced-motion: reduce) {
		.cheio,
		.voo,
		.chegada {
			transition: none;
		}
	}
</style>
