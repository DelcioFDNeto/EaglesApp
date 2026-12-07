<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import FormTrofeu from '$lib/hall/FormTrofeu.svelte';
	import { ErroHall, listarTrofeus } from '$lib/hall/api';
	import type { TrofeuApi } from '$shared/hall/tipos';

	const id = $derived(page.params.id ?? '');

	let estado = $state<'carregando' | 'pronto' | 'sem-permissao' | 'nao-encontrado' | 'erro'>(
		'carregando'
	);
	let trofeu = $state<TrofeuApi | null>(null);
	let erro = $state('');

	async function carregar(alvo: string) {
		estado = 'carregando';
		try {
			const { trofeus, podeGerenciar } = await listarTrofeus();
			if (alvo !== id) return;
			if (!podeGerenciar) {
				estado = 'sem-permissao';
				return;
			}
			trofeu = trofeus.find((t) => t.id === alvo) ?? null;
			estado = trofeu ? 'pronto' : 'nao-encontrado';
		} catch (e) {
			if (alvo !== id) return;
			if (e instanceof ErroHall && e.status === 403) {
				estado = 'sem-permissao';
				return;
			}
			erro = e instanceof ErroHall ? e.message : 'Não foi possível abrir o troféu.';
			estado = 'erro';
		}
	}

	// A mesma página serve a outro troféu quando só o endereço muda.
	$effect(() => {
		const alvo = id;
		untrack(() => carregar(alvo));
	});

	const voltarHref = $derived(
		estado === 'pronto' ? `/hall-da-fama?visao=detalhe&t=${id}` : '/hall-da-fama'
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

		{#if estado === 'carregando'}
			<Esqueleto variante="blocos" linhas={4} rotulo="Carregando troféu" />
		{:else if estado === 'sem-permissao'}
			<Vazio icone="cadeado" titulo="Só líderes e conselheiros cadastram troféus." />
		{:else if estado === 'nao-encontrado'}
			<Vazio icone="trofeu" titulo="Troféu não encontrado" descricao="Ele pode ter sido apagado.">
				{#snippet acao()}
					<Botao variante="secundario" href="/hall-da-fama">Ver o Hall da Fama</Botao>
				{/snippet}
			</Vazio>
		{:else if estado === 'erro'}
			<Aviso tom="erro">{erro}</Aviso>
			<div>
				<Botao variante="secundario" onclick={() => carregar(id)}>Tentar de novo</Botao>
			</div>
		{:else if trofeu}
			{#key trofeu.id}
				<FormTrofeu inicial={trofeu} />
			{/key}
		{/if}
	</div>
</main>
