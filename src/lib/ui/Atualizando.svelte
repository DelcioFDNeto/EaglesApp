<!--
	A tela abriu com a última cópia guardada no aparelho, e a resposta ainda vem. Só diz isso se ela
	demorar, por cima da borda do que vem depois: aparece e some sem empurrar nada.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { diaEHora } from '$shared/tempo';

	let { de }: { de: number } = $props();

	const DEMOROU_MS = 500;
	let demorou = $state(false);

	onMount(() => {
		const espera = setTimeout(() => (demorou = true), DEMOROU_MS);
		return () => clearTimeout(espera);
	});
</script>

<!-- Sempre na página: o leitor de tela só anuncia o que muda dentro de uma região que já existia. -->
<div class="borda" role="status">
	{#if demorou}<p>Atualizando os dados de {diaEHora(de)}</p>{/if}
</div>

<style>
	.borda {
		position: relative;
		z-index: 1;
		height: 0;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}

	p {
		position: absolute;
		top: 0;
		translate: 0 -50%;
		padding: 5px var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		box-shadow: var(--sombra-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 600;
		line-height: 1.2;
		white-space: nowrap;
		transition: opacity 200ms var(--ease-saida);

		@starting-style {
			opacity: 0;
		}
	}
</style>
