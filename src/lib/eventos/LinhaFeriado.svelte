<script lang="ts">
	import { descreverFeriado, type Feriado } from '$shared/feriados';
	import MarcaFeriado from './MarcaFeriado.svelte';

	let { feriado }: { feriado: Feriado } = $props();
</script>

<span class="linha">
	<span class="ao-meio"><MarcaFeriado {feriado} /></span>
	{descreverFeriado(feriado)}
</span>

<style>
	.linha {
		display: flex;
		align-items: baseline;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	/* À altura do meio da primeira linha. */
	.ao-meio {
		flex: none;
		display: inline-flex;
		transform: translateY(-0.3em);
	}
</style>
