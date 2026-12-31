<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import FormularioEmblema from '$lib/emblemas/FormularioEmblema.svelte';
	import { pedirSeExistir } from '$lib/pedir';
	import type { EmblemaDaEquipe } from '$shared/emblemas';

	const id = page.params.id;
	let emblema = $state.raw<EmblemaDaEquipe>();

	const tela = carregamento({
		buscar: () => pedirSeExistir<{ emblema: EmblemaDaEquipe }>(api.get(`/api/emblemas/${id}`)),
		mostrar: (aberto) => (emblema = aberto?.emblema),
		formulario: true
	});
	onMount(tela.carregar);
</script>

<svelte:head>
	<title>Editar emblema · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/emblemas/{id}" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>{emblema?.nome ?? 'Emblema'}</span>
		</a>
		<h1>Editar emblema</h1>
		{#if emblema}
			<p class="sub">Quem já tem continua com ele, com o desenho e o nome novos.</p>
			<FormularioEmblema inicial={emblema} />
		{:else if tela.carregou}
			<Vazio
				icone="emblema"
				titulo="Emblema não encontrado"
				descricao="Ele pode ter sido apagado."
			/>
		{:else if tela.erro}
			<FalhaAoCarregar
				icone="emblema"
				oQue="o emblema"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else}
			<Esqueleto variante="blocos" rotulo="Carregando emblema" />
		{/if}
	</div>
</main>

<style>
	.sub {
		color: var(--cor-texto-2);
		text-wrap: pretty;
	}
</style>
