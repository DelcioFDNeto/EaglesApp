<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import FormularioEmblema from '$lib/emblemas/FormularioEmblema.svelte';
	import { sessao } from '$lib/sessao.svelte';
</script>

<svelte:head>
	<title>Novo emblema · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/emblemas" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Emblemas</span>
		</a>
		<h1>Novo emblema</h1>
		{#if sessao.dados?.permissoes.includes('emblem.manage')}
			<FormularioEmblema />
		{:else if sessao.dados}
			<Vazio icone="cadeado" titulo="Só a liderança cria emblemas." />
		{/if}
	</div>
</main>
