<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import FormularioEmblema from '$lib/emblemas/FormularioEmblema.svelte';
	import { pedir } from '$lib/pedir';
	import type { EmblemaDaEquipe } from '$shared/emblemas';

	const id = page.params.id;
	let emblema = $state.raw<EmblemaDaEquipe | null>(null);
	let erro = $state('');

	onMount(async () => {
		try {
			const aberto = await pedir<{ emblema: EmblemaDaEquipe }>(
				api.get(`/api/emblemas/${id}`),
				'Não foi possível carregar o emblema.'
			);
			emblema = aberto.emblema;
		} catch (e) {
			erro = (e as Error).message;
		}
	});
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
		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{:else if emblema}
			<p class="sub">Quem já tem continua com ele, com o desenho e o nome novos.</p>
			<FormularioEmblema inicial={emblema} />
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
