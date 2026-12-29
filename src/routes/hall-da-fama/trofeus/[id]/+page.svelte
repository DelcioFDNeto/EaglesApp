<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import FormTrofeu from '$lib/hall/FormTrofeu.svelte';
	import { listarTrofeus, sePuder } from '$lib/hall/api';
	import type { TrofeuApi } from '$shared/hall/tipos';

	const id = page.params.id;

	let podeCadastrar = $state(false);
	let trofeu = $state.raw<TrofeuApi>();

	const tela = carregamento({
		buscar: () => sePuder(listarTrofeus()),
		mostrar: (veio) => {
			podeCadastrar = veio?.podeGerenciar === true;
			trofeu = veio?.trofeus.find((t) => t.id === id);
		},
		formulario: true
	});
	onMount(tela.carregar);

	const voltarHref = $derived(
		podeCadastrar && trofeu ? `/hall-da-fama?visao=detalhe&t=${id}` : '/hall-da-fama'
	);
</script>

<svelte:head>
	<title>Editar troféu · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href={voltarHref} class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Hall da Fama</span>
		</a>

		<header>
			<h1>Editar troféu</h1>
		</header>

		{#if tela.carregando}
			<Esqueleto variante="blocos" linhas={4} rotulo="Carregando troféu" />
		{:else if !tela.carregou}
			<FalhaAoCarregar icone="trofeu" oQue="o troféu" motivo={tela.erro} aoTentar={tela.carregar} />
		{:else if !podeCadastrar}
			<Vazio icone="cadeado" titulo="Só líderes e conselheiros cadastram troféus." />
		{:else if trofeu}
			<FormTrofeu inicial={trofeu} />
		{:else}
			<Vazio icone="trofeu" titulo="Troféu não encontrado" descricao="Ele pode ter sido apagado.">
				{#snippet acao()}
					<Botao variante="secundario" href="/hall-da-fama">Ver o Hall da Fama</Botao>
				{/snippet}
			</Vazio>
		{/if}
	</div>
</main>
