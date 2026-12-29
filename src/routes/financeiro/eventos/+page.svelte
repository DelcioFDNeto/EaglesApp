<!--
	O resultado de cada evento (spec do painel, seção 4): os eventos com lançamentos, do
	mais recente para o mais antigo, com o que entrou, o que saiu e o resultado.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import BlocoData from '$ui/BlocoData.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import LancarFlutuante from '$lib/financeiro/LancarFlutuante.svelte';
	import { buscarEventosFinanceiro } from '$lib/financeiro/cliente';
	import { formatarCentavos } from '$shared/financeiro/dinheiro';
	import type { ResultadoEvento } from '$shared/financeiro/tipos';

	let eventos = $state<ResultadoEvento[] | null>(null);

	const dataPorExtenso = new Intl.DateTimeFormat('pt-BR', {
		weekday: 'short',
		day: '2-digit',
		month: 'short',
		year: 'numeric',
		timeZone: 'America/Sao_Paulo'
	});

	const tela = carregamento({
		buscar: buscarEventosFinanceiro,
		mostrar: (lista) => (eventos = [...lista].sort((a, b) => b.inicio.localeCompare(a.inicio)))
	});

	onMount(tela.carregar);
</script>

<svelte:head>
	<title>Eventos · Financeiro · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha tela-eventos">
		<a href="/financeiro" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Financeiro</span>
		</a>

		<header class="cabecalho-tela">
			<h1>Eventos</h1>
			<p class="sub">O que cada evento deu: tudo o que entrou menos tudo o que saiu.</p>
		</header>

		{#if tela.erro && eventos}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if tela.erro && !eventos}
			<FalhaAoCarregar
				icone="financeiro"
				oQue="o resultado dos eventos"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if !eventos}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando os eventos" />
		{:else if eventos.length === 0}
			<Vazio
				aguia="asas"
				titulo="Nenhum evento com lançamentos"
				descricao="Quando uma venda ou um gasto for lançado num evento, o resultado aparece aqui."
			/>
		{:else}
			<ul class="lista-eventos">
				{#each eventos as ev (ev.eventoId)}
					<li>
						<a class="evento-financeiro" href={`/financeiro/eventos/${ev.eventoId}`}>
							<BlocoData iso={ev.inicio} />
							<span class="info">
								<span class="titulo">{ev.titulo}</span>
								<span class="data">{dataPorExtenso.format(new Date(ev.inicio))}</span>
								<span class="totais tabular">
									Entrou {formatarCentavos(ev.entradasCents)} · Saiu {formatarCentavos(
										ev.saidasCents
									)}
								</span>
							</span>
							<span class="resultado tabular" class:negativo={ev.resultadoCents < 0}>
								<span class="visualmente-oculto">Resultado</span>
								{formatarCentavos(ev.resultadoCents)}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>

<LancarFlutuante aoSalvar={tela.carregar} />

<style>
	/* Espaço para o [+] não cobrir o último evento. */
	.tela-eventos {
		padding-bottom: 88px;
	}

	.lista-eventos {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.evento-financeiro {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		color: inherit;
		text-decoration: none;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.evento-financeiro:active {
		transform: scale(0.99);
	}

	@media (hover: hover) and (pointer: fine) {
		.evento-financeiro:hover {
			background: var(--cor-superficie-2);
		}
	}

	.info {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		flex: 1;
	}

	.titulo {
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.data,
	.totais {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.resultado {
		flex: none;
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg);
		font-weight: 700;
		color: var(--cor-sucesso);
	}

	.resultado.negativo {
		color: var(--cor-perigo);
	}
</style>
