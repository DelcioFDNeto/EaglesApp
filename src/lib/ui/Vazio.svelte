<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icone, { type NomeIcone } from './Icone.svelte';
	import { ARTE } from './arte';

	let {
		icone = 'eventos',
		aguia = undefined,
		titulo,
		descricao = undefined,
		texto = undefined,
		role = 'status',
		acao = undefined,
		children = undefined
	}: {
		icone?: NomeIcone;
		/** Águia no lugar do ícone: `mergulho` para "comece agora", `asas` para "nada por aqui". */
		aguia?: 'asas' | 'mergulho';
		titulo: string;
		descricao?: string;
		texto?: string;
		role?: 'status' | 'alert';
		acao?: Snippet;
		children?: Snippet;
	} = $props();

	const corpo = $derived(texto ?? descricao);
</script>

<div class="vazio-ui" {role}>
	{#if aguia}
		<img
			class="aguia"
			src={ARTE[aguia].src}
			alt=""
			width={ARTE[aguia].largura}
			height={ARTE[aguia].altura}
			loading="lazy"
			decoding="async"
		/>
	{:else}
		<span class="selo-icone" aria-hidden="true">
			<Icone nome={icone} tamanho={24} />
		</span>
	{/if}
	<h2>{titulo}</h2>
	{#if corpo}
		<p>{corpo}</p>
	{/if}
	{#if acao}
		<div class="acao">{@render acao()}</div>
	{:else if children}
		<div class="acao">{@render children()}</div>
	{/if}
</div>

<style>
	.vazio-ui {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: var(--esp-2);
		padding: var(--esp-6) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px dashed var(--cor-linha);
		border-radius: var(--raio-lg);
	}

	.selo-icone {
		display: inline-grid;
		place-items: center;
		width: 48px;
		height: 48px;
		margin-bottom: var(--esp-1);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.aguia {
		display: block;
		margin-bottom: var(--esp-1);
	}

	h2 {
		font-size: var(--texto-lg);
		font-weight: 700;
		color: var(--cor-texto);
	}

	p {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		max-width: 38ch;
		text-wrap: pretty;
	}

	.acao {
		margin-top: var(--esp-2);
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--esp-2);
	}
</style>
