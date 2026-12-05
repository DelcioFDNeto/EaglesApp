<!--
	Visto que se desenha ao aparecer, como nas escolhas do cadastro. Para
	confirmações (presença salva). É decorativo: o texto ao lado diz o que houve.
-->
<script lang="ts">
	let { tamanho = 22 }: { tamanho?: number } = $props();
</script>

<span class="visto-desenhado" aria-hidden="true">
	<svg viewBox="0 0 20 20" width={tamanho} height={tamanho}>
		<circle cx="10" cy="10" r="10" />
		<path d="M6 10.5l2.6 2.6L14 7.8" />
	</svg>
</span>

<style>
	.visto-desenhado {
		display: inline-flex;
		flex: none;
	}

	circle {
		fill: var(--cor-sucesso);
	}

	/* Cor da superfície: branco no tema claro, quase preto no escuro (o verde do
	   escuro é claro e não segura um visto branco). */
	path {
		fill: none;
		stroke: var(--cor-superficie);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-dasharray: 14;
		animation: desenhar-visto 280ms var(--ease-saida) 80ms both;
	}

	@media (prefers-reduced-motion: reduce) {
		.visto-desenhado {
			animation: surgir-opacidade 140ms ease both;
		}

		path {
			animation: none;
		}
	}
</style>
