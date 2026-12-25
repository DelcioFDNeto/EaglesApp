<script lang="ts">
	import type { Naipe } from '$shared/draft';
	import { CORES_DO_CORINGA, DESENHO, corDoNaipe } from './naipes';

	/** O símbolo do naipe. Decorativo: a palavra vai sempre ao lado. */
	let { naipe, tamanho = '1em' }: { naipe: Naipe; tamanho?: string } = $props();

	const losangos = DESENHO.coringa.match(/M[^Z]+Z/g) ?? [];
</script>

<svg viewBox="0 0 24 24" aria-hidden="true" style="width: {tamanho}; height: {tamanho}">
	{#if naipe === 'coringa'}
		{#each losangos as d, i (i)}<path {d} fill={CORES_DO_CORINGA[i]} />{/each}
	{:else}
		<path d={DESENHO[naipe]} fill={corDoNaipe(naipe)} fill-rule="evenodd" />
	{/if}
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}
</style>
