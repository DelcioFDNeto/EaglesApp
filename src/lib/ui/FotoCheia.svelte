<script lang="ts">
	import { buscarFotoUrl } from '$lib/api';
	import { iniciais } from '$shared/nome';
	import { aoChegarPerto } from './ao-chegar';

	/**
	 * A foto que preenche o espaço de quem a usa (carta, retrato, dia do calendário), ou as
	 * iniciais. Só baixa perto de aparecer na tela; `imediata` é para a que precisa estar pronta
	 * antes. Decorativa: o nome fica escrito ao lado.
	 */
	let {
		src = null,
		nome,
		imediata = false
	}: { src?: string | null; nome: string; imediata?: boolean } = $props();

	let perto = $state(false);
	let url = $state<string | null>(null);

	$effect(() => {
		url = null;
		if (!src || !(perto || imediata)) return;
		let cancelado = false;
		void buscarFotoUrl(src).then((resposta) => {
			if (!cancelado) url = resposta;
		});
		return () => {
			cancelado = true;
		};
	});
</script>

<span class="foto-cheia" aria-hidden="true" use:aoChegarPerto={() => (perto = true)}>
	{#if url}
		<img src={url} alt="" draggable="false" decoding="async" onerror={() => (url = null)} />
	{:else}
		<span class="letras">{iniciais(nome)}</span>
	{/if}
</span>

<style>
	.foto-cheia {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		container-type: inline-size;
		overflow: hidden;
		border-radius: inherit;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 30%;
		animation: surgir-opacidade var(--dur-etapa) ease both;
	}

	.letras {
		font-family: var(--fonte-titulo);
		font-size: 38cqi;
		font-weight: 800;
		letter-spacing: -0.04em;
		line-height: 1;
	}
</style>
