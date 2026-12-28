<!-- Os emblemas da equipe, para quem cuida deles. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import Emblema from '$lib/emblemas/Emblema.svelte';
	import { emGrupos, quantasPessoas } from '$lib/emblemas/gestao';
	import { pedir } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import type { EmblemaDaEquipe } from '$shared/emblemas';

	type Lista = { emblemas: EmblemaDaEquipe[]; podeEditar: boolean };

	let lista = $state.raw<Lista>({ emblemas: [], podeEditar: false });
	const cuida = $derived(!sessao.dados || sessao.dados.permissoes.includes('emblem.manage'));

	const tela = carregamento({
		buscar: () => pedir<Lista>(api.get('/api/emblemas')),
		mostrar: (veio) => (lista = veio)
	});
	onMount(tela.carregar);
</script>

<svelte:head>
	<title>Emblemas · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Emblemas</h1>
			<p class="sub">
				Reconhecem o que cada um faz, no app e fora dele. Cada pessoa vê os seus no perfil.
			</p>
			{#if lista.podeEditar}
				<div class="acoes">
					<Botao href="/emblemas/novo">
						<Icone nome="plus" tamanho={16} /> Novo emblema
					</Botao>
				</div>
			{/if}
		</header>

		{#if !cuida}
			<Vazio
				icone="cadeado"
				titulo="Só a liderança cuida dos emblemas."
				descricao="Os que você ganhou ficam no seu perfil."
			/>
		{:else if tela.carregando}
			<Esqueleto variante="lista" rotulo="Carregando emblemas" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="emblema"
				oQue="os emblemas"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else}
			{#each emGrupos(lista.emblemas) as { titulo, emblemas }, i (titulo)}
				<section aria-labelledby="grupo-{i}">
					<h2 id="grupo-{i}">{titulo}</h2>
					<ul>
						{#each emblemas as emblema (emblema.id)}
							<li>
								<a href="/emblemas/{emblema.id}">
									<Emblema {emblema} apagado={!emblema.ativo} />
									<span class="texto">
										<strong>{emblema.nome}</strong>
										<span>{emblema.descricao}</span>
									</span>
									{#if emblema.pessoas > 0}
										<span class="quantas tabular">{quantasPessoas(emblema.pessoas)}</span>
									{/if}
									<Icone nome="chevron_direita" tamanho={16} />
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{:else}
				<Vazio aguia="mergulho" titulo="Nenhum emblema ainda" />
			{/each}
		{/if}
	</div>
</main>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	h2 {
		font-size: var(--texto-lg);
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
		gap: var(--esp-3);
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

	a > :global(.icone:last-child) {
		flex: none;
	}

	.texto {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.texto strong {
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.texto span,
	.quantas {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.texto span {
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}

	.quantas {
		flex: none;
	}

	/* No celular, quantos têm vai para baixo da frase. */
	@media (max-width: 34rem) {
		a {
			display: grid;
			grid-template-columns: auto 1fr auto;
			row-gap: 2px;
		}

		a > :global(svg:first-child) {
			grid-row: span 2;
		}

		.quantas {
			grid-column: 2;
			grid-row: 2;
			font-size: var(--texto-xs);
		}

		a > :global(svg:last-child) {
			grid-column: 3;
			grid-row: 1 / span 2;
		}
	}
</style>
