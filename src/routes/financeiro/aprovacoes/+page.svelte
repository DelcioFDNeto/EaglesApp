<script lang="ts">
	import { onMount } from 'svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import AprovacoesFila from '$lib/financeiro/AprovacoesFila.svelte';
	import LancarFlutuante from '$lib/financeiro/LancarFlutuante.svelte';
	import { buscarPermissoes } from '$lib/financeiro/cliente';
	import type { PermissoesFinanceiro } from '$shared/financeiro/tipos';

	let permissoes = $state<PermissoesFinanceiro | null>(null);
	let fila = $state<ReturnType<typeof AprovacoesFila>>();

	const veAFila = $derived(
		!!permissoes &&
			(permissoes.podeRevisar || permissoes.podeAprovar || permissoes.podeConfigurarAprovacao)
	);

	const tela = carregamento({
		buscar: buscarPermissoes,
		mostrar: (novas) => (permissoes = novas)
	});
	onMount(tela.carregar);
</script>

<svelte:head>
	<title>Aprovações · Financeiro · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha tela-aprovacoes">
		<a href="/financeiro" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Financeiro</span>
		</a>

		<header class="cabecalho-tela">
			<h1>Aprovações</h1>
		</header>

		{#if tela.erro && !permissoes}
			<FalhaAoCarregar
				icone="financeiro"
				oQue="a fila de aprovações"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if !permissoes}
			<Esqueleto variante="lista" linhas={3} rotulo="Carregando a fila" />
		{:else if veAFila}
			<AprovacoesFila bind:this={fila} />
		{:else}
			<Vazio
				aguia="asas"
				titulo="Nada para você aqui"
				descricao="Só quem revisa ou aprova despesas vê esta fila."
			/>
		{/if}
	</div>
</main>

<!-- A despesa lançada daqui pode cair na fila. -->
<LancarFlutuante aoSalvar={() => fila?.carregar()} />

<style>
	/* Espaço para o [+] não cobrir o fim da fila. */
	.tela-aprovacoes {
		padding-bottom: 88px;
	}
</style>
