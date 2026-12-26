<!--
	A tela mostra a última cópia guardada no aparelho, porque a API não respondeu. Diz de quando ela é
	e busca de novo assim que a internet volta. O que vier dentro completa a frase: o que a tela não
	deixa fazer enquanto isso.
-->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { aoMudarConexao, estaOnline } from '$lib/cache/sync';
	import { diaEHora } from '$shared/tempo';
	import Aviso from './Aviso.svelte';

	let {
		de,
		aoTentar,
		children
	}: { de: number; aoTentar: () => Promise<void>; children?: Snippet } = $props();

	let online = $state(estaOnline());
	let tentando = $state(false);

	async function tentar() {
		tentando = true;
		await aoTentar();
		tentando = false;
	}

	onMount(() =>
		aoMudarConexao((agora) => {
			online = agora;
			if (agora) void tentar();
		})
	);
</script>

<Aviso tom="aviso" aoVivo>
	{#if online}
		Não foi possível atualizar. Estes dados são de {diaEHora(de)}.
	{:else}
		Estes dados são de {diaEHora(de)}, e se atualizam quando a internet voltar.
	{/if}
	{@render children?.()}
	{#if online}
		<button type="button" disabled={tentando} onclick={tentar}>
			{tentando ? 'Atualizando…' : 'Tentar de novo'}
		</button>
	{/if}
</Aviso>

<style>
	button {
		position: relative;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 700;
		text-decoration: underline;
		white-space: nowrap;
		cursor: pointer;
	}

	/* O toque alcança além das letras, sem abrir a linha do texto. */
	button::after {
		content: '';
		position: absolute;
		inset: calc((1lh - var(--toque-min)) / 2) calc(var(--esp-2) * -1);
	}

	button:disabled {
		text-decoration: none;
		cursor: default;
	}
</style>
