<!--
	Um evento no financeiro (spec do painel, seção 4): os totais, os lançamentos do
	evento e os botões que abrem a folha já com ele.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import CardKpi from '$ui/CardKpi.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import LancarFlutuante from '$lib/financeiro/LancarFlutuante.svelte';
	import ListaLancamentos from '$lib/financeiro/ListaLancamentos.svelte';
	import {
		buscarCategorias,
		buscarEventoFinanceiro,
		buscarMovimentacoes,
		type RespostaMovimentacoes
	} from '$lib/financeiro/cliente';
	import { formatarCentavos } from '$shared/financeiro/dinheiro';
	import type { ResultadoEvento } from '$shared/financeiro/tipos';

	const id = $derived(page.params.id ?? '');

	let evento = $state<ResultadoEvento | null>(null);
	let podeLancar = $state(false);
	let lista = $state<RespostaMovimentacoes | null>(null);
	let vendasId = $state<string | null>(null);

	const tela = carregamento({
		buscar: () =>
			Promise.all([
				buscarEventoFinanceiro(id),
				buscarMovimentacoes(new URLSearchParams({ eventoId: id }))
			]),
		mostrar: ([r, movs]) => {
			evento = r.evento;
			podeLancar = r.podeLancar;
			lista = movs;
		}
	});

	const dataPorExtenso = new Intl.DateTimeFormat('pt-BR', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'America/Sao_Paulo'
	});

	$effect(() => {
		void id;
		untrack(() => {
			evento = null;
			lista = null;
			void tela.recomecar();
		});
	});

	$effect(() => {
		// A categoria Vendas, para o "Lançar venda" já chegar com ela.
		buscarCategorias()
			.then(
				(c) => (vendasId = c.find((x) => x.slug === 'vendas' && x.kind === 'entrada')?.id ?? null)
			)
			.catch(() => (vendasId = null));
	});

	let lancador = $state<ReturnType<typeof LancarFlutuante>>();

	function lancarVenda() {
		lancador?.abrir({ tipo: 'entrada', eventoId: id, ...(vendasId && { categoriaId: vendasId }) });
	}

	function lancarGasto() {
		lancador?.abrir({ tipo: 'saida', eventoId: id });
	}
</script>

<svelte:head>
	<title>{evento?.titulo ?? 'Evento'} · Financeiro · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha tela-evento">
		<a href="/financeiro/eventos" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Eventos</span>
		</a>

		{#if tela.erro && evento}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if tela.erro && !evento}
			<FalhaAoCarregar
				icone="financeiro"
				oQue="o evento"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if !evento || !lista}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando o evento" />
		{:else}
			<header class="cabecalho-tela">
				<h1>{evento.titulo}</h1>
				<p class="sub">
					{dataPorExtenso.format(new Date(evento.inicio))} ·
					<a href={`/eventos/${evento.eventoId}`}>Ver o evento</a>
				</p>
			</header>

			<section class="totais" aria-label="Totais do evento">
				<CardKpi rotulo="Entrou" valor={formatarCentavos(evento.entradasCents)} tom="sucesso" />
				<CardKpi rotulo="Saiu" valor={formatarCentavos(evento.saidasCents)} />
				<CardKpi
					rotulo="Resultado"
					valor={formatarCentavos(evento.resultadoCents)}
					tom={evento.resultadoCents < 0 ? 'negativo' : 'padrao'}
					class="resultado"
				/>
			</section>

			{#if podeLancar}
				<div class="acoes">
					<Botao variante="secundario" onclick={lancarVenda}>Lançar venda</Botao>
					<Botao variante="secundario" onclick={lancarGasto}>Lançar gasto</Botao>
				</div>
			{/if}

			{#if lista.movimentacoes.length === 0}
				<Vazio
					aguia="asas"
					titulo="Nada lançado neste evento"
					descricao="Vendas e gastos lançados com este evento aparecem aqui."
				/>
			{:else}
				<ListaLancamentos
					movimentacoes={lista.movimentacoes}
					podeEstornar={lista.permissoesFinanceiro.podeEstornar}
					ocultarEvento
					aoMudar={tela.carregar}
				/>
			{/if}
		{/if}
	</div>
</main>

<LancarFlutuante bind:this={lancador} aoSalvar={tela.carregar} />

<style>
	/* Espaço para o [+] não cobrir o último lançamento. */
	.tela-evento {
		padding-bottom: 88px;
	}

	.totais {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-2);
	}

	.totais :global(.resultado) {
		grid-column: 1 / -1;
	}

	@media (min-width: 720px) {
		.totais {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.totais :global(.resultado) {
			grid-column: auto;
		}
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.sub a {
		color: var(--cor-marca);
		font-weight: 600;
		white-space: nowrap;
	}
</style>
