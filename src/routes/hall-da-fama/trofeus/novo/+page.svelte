<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import FormTrofeu from '$lib/hall/FormTrofeu.svelte';
	import { ErroHall, listarTrofeus } from '$lib/hall/api';

	let estado = $state<'carregando' | 'pronto' | 'sem-permissao' | 'erro'>('carregando');
	let erro = $state('');

	// A lista diz se a pessoa pode cadastrar; o servidor confere de novo ao salvar.
	async function carregar() {
		estado = 'carregando';
		try {
			const { podeGerenciar } = await listarTrofeus();
			estado = podeGerenciar ? 'pronto' : 'sem-permissao';
		} catch (e) {
			if (e instanceof ErroHall && e.status === 403) {
				estado = 'sem-permissao';
				return;
			}
			erro = e instanceof ErroHall ? e.message : 'Não foi possível abrir o formulário.';
			estado = 'erro';
		}
	}

	onMount(carregar);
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

		{#if estado === 'carregando'}
			<Esqueleto variante="blocos" linhas={4} rotulo="Carregando formulário" />
		{:else if estado === 'sem-permissao'}
			<Vazio icone="cadeado" titulo="Só líderes e conselheiros cadastram troféus." />
		{:else if estado === 'erro'}
			<Aviso tom="erro">{erro}</Aviso>
			<div>
				<Botao variante="secundario" onclick={carregar}>Tentar de novo</Botao>
			</div>
		{:else}
			<FormTrofeu inicial={null} />
		{/if}
	</div>
</main>
