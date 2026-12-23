<!-- Os encontros em que a pessoa serviu. Só ela vê, e sem total: não é placar. -->
<script lang="ts">
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { chegarPeloLink } from '$lib/ir-para-secao';
	import type { Servico } from '$shared/escala';

	let { servicos }: { servicos: Servico[] } = $props();

	const A_VISTA = 5;
	let todos = $state(false);
	const visiveis = $derived(todos ? servicos : servicos.slice(0, A_VISTA));

	const juntar = new Intl.ListFormat('pt-BR');
	const dia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
</script>

<section id="onde-voce-serviu" aria-labelledby="titulo-onde-voce-serviu" {@attach chegarPeloLink}>
	<div class="cabecalho">
		<h2 id="titulo-onde-voce-serviu" tabindex="-1">Onde você serviu</h2>
		<p class="sub">Só você vê esta lista.</p>
	</div>
	<ul>
		{#each visiveis as s (s.eventoId)}
			<li>
				<a href="/eventos/{s.eventoId}">
					<span class="texto">
						<strong>{juntar.format(s.funcoes)}</strong>
						<span>{s.titulo} · {dia.format(new Date(s.inicio))}</span>
					</span>
					<Icone nome="chevron_direita" tamanho={16} />
				</a>
			</li>
		{/each}
	</ul>
	{#if servicos.length > A_VISTA}
		<div>
			<Botao variante="texto" onclick={() => (todos = !todos)} aria-expanded={todos}>
				{todos ? 'Ver menos' : 'Ver mais'}
			</Botao>
		</div>
	{/if}
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		/* Abaixo da barra do topo, no celular. */
		scroll-margin-top: calc(56px + var(--esp-2));
	}

	.cabecalho {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	h2:focus {
		outline: none;
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	ul {
		list-style: none;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		padding: var(--esp-3) var(--esp-4);
		color: var(--cor-texto-3);
		text-decoration: none;
		touch-action: manipulation;
		transition: background-color var(--transicao);
	}

	a:active {
		background: var(--cor-superficie-2);
	}

	@media (hover: hover) and (pointer: fine) {
		a:hover {
			background: var(--cor-superficie-2);
			opacity: 1;
		}
	}

	a:focus-visible {
		outline-offset: -2px;
	}

	a :global(svg) {
		flex: none;
	}

	.texto {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.texto strong {
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 700;
	}

	.texto span {
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}
</style>
