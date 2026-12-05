<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import AprovacoesFila from '$lib/financeiro/AprovacoesFila.svelte';
	import LancarFlutuante from '$lib/financeiro/LancarFlutuante.svelte';
	import { buscarPermissoes } from '$lib/financeiro/cliente';
	import type { PermissoesFinanceiro } from '$shared/financeiro/tipos';

	let permissoes = $state<PermissoesFinanceiro | null>(null);
	let erro = $state<string | null>(null);
	/** Muda a cada lançamento salvo daqui: a fila recarrega (a despesa pode cair nela). */
	let versao = $state(0);

	const veAFila = $derived(
		!!permissoes &&
			(permissoes.podeRevisar || permissoes.podeAprovar || permissoes.podeConfigurarAprovacao)
	);

	onMount(async () => {
		try {
			permissoes = await buscarPermissoes();
		} catch (e) {
			erro = e instanceof Error ? e.message : 'Não foi possível carregar.';
		}
	});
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

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{:else if !permissoes}
			<Esqueleto variante="lista" linhas={3} rotulo="Carregando a fila" />
		{:else if veAFila}
			{#key versao}
				<AprovacoesFila sempreVisivel />
			{/key}
		{:else}
			<Vazio
				aguia="asas"
				titulo="Nada para você aqui"
				descricao="Só quem revisa ou aprova despesas vê esta fila."
			/>
		{/if}
	</div>
</main>

<LancarFlutuante aoSalvar={() => (versao += 1)} />

<style>
	/* Espaço para o [+] não cobrir o fim da fila. */
	.tela-aprovacoes {
		padding-bottom: 88px;
	}
</style>
