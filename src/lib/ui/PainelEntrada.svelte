<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="entrada">
	<aside class="painel-marca" aria-hidden="true">
		<div class="marca-grande">
			<img src="/icone-512.png" alt="" width="280" height="280" decoding="async" />
			<p class="nome">Eagles</p>
			<p class="frase">Encontros, PGs e escalas dos Eagles num só lugar.</p>
		</div>
	</aside>
	<div class="lado-formulario">
		{@render children()}
	</div>
</div>

<style>
	.painel-marca {
		display: none;
	}

	.lado-formulario {
		background: var(--cor-fundo);
	}

	@media (min-width: 960px) {
		.entrada {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			min-height: 100dvh;
		}

		.painel-marca {
			position: relative;
			display: grid;
			place-items: center;
			padding: var(--esp-7);
			background: #a91825;
			color: #ffffff;
			border-right: 1px solid rgba(88, 15, 32, 0.25);
		}

		.marca-grande {
			display: flex;
			flex-direction: column;
			align-items: center;
			text-align: center;
			gap: var(--esp-2);
			max-width: 24rem;
		}

		img {
			width: min(280px, 66%);
			height: auto;
		}

		.nome {
			font-family: var(--fonte-titulo);
			font-size: 3.25rem;
			font-weight: 800;
			letter-spacing: -0.04em;
			line-height: 1;
		}

		.lado-formulario :global(header .marca) {
			display: none;
		}

		.frase {
			font-size: var(--texto-base);
			color: #fbedee;
			text-wrap: balance;
			max-width: 30ch;
		}
	}
</style>
