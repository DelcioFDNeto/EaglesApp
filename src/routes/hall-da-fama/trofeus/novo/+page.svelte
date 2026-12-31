<script lang="ts">
	import { onMount } from 'svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import FormTrofeu from '$lib/hall/FormTrofeu.svelte';
	import { listarTrofeus, sePuder } from '$lib/hall/api';

	let podeCadastrar = $state(false);

	// A lista diz se a pessoa pode cadastrar; o servidor confere de novo ao salvar.
	const tela = carregamento({
		buscar: () => sePuder(listarTrofeus()),
		mostrar: (veio) => (podeCadastrar = veio?.podeGerenciar === true),
		formulario: true
	});
	onMount(tela.carregar);
</script>

<svelte:head>
	<title>Cadastrar troféu · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/hall-da-fama" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Hall da Fama</span>
		</a>

		<header>
			<h1>Cadastrar troféu</h1>
		</header>

		{#if tela.carregando}
			<Esqueleto variante="blocos" linhas={4} rotulo="Carregando formulário" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="trofeu"
				oQue="o formulário"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if podeCadastrar}
			<FormTrofeu inicial={null} />
		{:else}
			<Vazio icone="cadeado" titulo="Só líderes e conselheiros cadastram troféus." />
		{/if}
	</div>
</main>
