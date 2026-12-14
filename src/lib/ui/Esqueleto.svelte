<script lang="ts">
	/**
	 * Esqueleto leve alinhado à geometria real da tela (evita CLS).
	 * Zero animação em loop infinito (sem shimmer/pulse pesado em celular modesto).
	 */
	type Variante = 'inicio' | 'lista' | 'cartoes' | 'perfil' | 'blocos';

	let {
		variante = 'lista',
		linhas = 4,
		rotulo = 'Carregando conteúdo…'
	}: {
		variante?: Variante;
		linhas?: number;
		rotulo?: string;
	} = $props();
</script>

<div class="esqueleto" role="status" aria-busy="true">
	<div class="formas" aria-hidden="true">
		{#if variante === 'inicio'}
			<div class="topo-saudacao">
				<span class="barra curta"></span>
				<span class="barra titulo"></span>
			</div>
			<div class="grade-kpis">
				{#each Array(4) as _, i (i)}
					<div class="caixa kpi">
						<span class="barra curta"></span>
						<span class="barra media grande"></span>
						<span class="barra media"></span>
					</div>
				{/each}
			</div>
			<div class="grade-painel">
				<div class="caixa destaque">
					<span class="barra curta"></span>
					<span class="barra larga grande"></span>
					<span class="barra media"></span>
					<span class="barra botao"></span>
				</div>
				<div class="caixa destaque">
					<span class="barra media"></span>
					<span class="barra larga"></span>
					<span class="barra larga"></span>
				</div>
			</div>
		{:else if variante === 'perfil'}
			<div class="caixa perfil-topo">
				<span class="circulo"></span>
				<div class="col">
					<span class="barra media grande"></span>
					<span class="barra curta"></span>
				</div>
			</div>
			<div class="caixa bloco-alto">
				<span class="barra media"></span>
				<span class="barra larga"></span>
				<span class="barra larga"></span>
			</div>
		{:else if variante === 'cartoes'}
			<div class="grade-cartoes">
				{#each Array(linhas) as _, i (i)}
					<div class="caixa cartao">
						<span class="barra media grande"></span>
						<span class="barra larga"></span>
						<span class="barra curta"></span>
					</div>
				{/each}
			</div>
		{:else if variante === 'blocos'}
			<div class="pilha-esq">
				{#each Array(linhas) as _, i (i)}
					<div class="caixa bloco-alto">
						<span class="barra media"></span>
						<span class="barra larga"></span>
						<span class="barra curta"></span>
					</div>
				{/each}
			</div>
		{:else}
			<div class="pilha-esq">
				{#each Array(linhas) as _, i (i)}
					<div class="caixa linha-item">
						<div class="col">
							<span class="barra media grande"></span>
							<span class="barra larga"></span>
						</div>
						<span class="barra pilula"></span>
					</div>
				{/each}
			</div>
		{/if}
	</div>
	<span class="visualmente-oculto">{rotulo}</span>
</div>

<style>
	.esqueleto,
	.formas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.esqueleto {
		opacity: 1;
		transition: opacity var(--dur-rapida) var(--ease-saida);

		@starting-style {
			opacity: 0;
		}
	}

	.caixa {
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha-sutil);
		border-radius: var(--raio);
		padding: var(--esp-4);
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.barra,
	.circulo {
		display: block;
		background: var(--cor-superficie-2);
		border-radius: var(--raio-sm);
	}

	.barra {
		height: 12px;
	}
	.barra.grande {
		height: 20px;
	}
	.barra.titulo {
		height: 30px;
		width: min(220px, 65%);
	}
	.barra.curta {
		width: 34%;
	}
	.barra.media {
		width: 58%;
	}
	.barra.larga {
		width: 88%;
	}
	.barra.botao {
		height: 44px;
		width: 100%;
		border-radius: var(--raio);
		margin-top: var(--esp-2);
	}
	.barra.pilula {
		width: 74px;
		height: 24px;
		border-radius: var(--raio-cheio);
		flex: none;
	}

	.topo-saudacao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		margin-top: var(--esp-2);
	}

	.grade-kpis {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-2);
	}

	@media (min-width: 720px) {
		.grade-kpis {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: var(--esp-3);
		}
	}

	.kpi {
		min-height: 98px;
		justify-content: space-between;
	}

	.grade-painel {
		display: grid;
		gap: var(--esp-4);
	}

	@media (min-width: 1180px) {
		.grade-painel {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
	}

	.destaque {
		min-height: 168px;
		border-radius: var(--raio-lg);
	}

	.pilha-esq {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.linha-item {
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.col {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		min-width: 0;
	}

	.perfil-topo {
		flex-direction: row;
		align-items: center;
		gap: var(--esp-4);
		border-radius: var(--raio-lg);
	}

	.circulo {
		width: 72px;
		height: 72px;
		border-radius: var(--raio-cheio);
		flex: none;
	}

	.bloco-alto {
		min-height: 120px;
	}

	.grade-cartoes {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: var(--esp-3);
	}

	.cartao {
		min-height: 124px;
	}
</style>
