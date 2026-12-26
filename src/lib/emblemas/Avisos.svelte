<!--
	Onde aparece o emblema novo. Fica no layout, como o Toaster, e sempre no DOM: o leitor de tela só
	anuncia o que entra numa região que já existia. Vazia, não bloqueia toques.
-->
<script lang="ts">
	import { sessao } from '$lib/sessao.svelte';
	import { tour } from '$lib/tour/estado.svelte';
	import { emblemas } from './estado.svelte';

	const pessoaId = $derived(sessao.dados?.pessoaId);
	$effect(() => {
		if (pessoaId) emblemas.abriu();
	});
</script>

<div class="avisos" role="status" aria-live="polite">
	<!-- No tour ele espera: por cima da tela, taparia o que está sendo explicado. -->
	{#if emblemas.novidade && emblemas.Cartao && !tour.ativo}
		{#key emblemas.novidade}
			<emblemas.Cartao novidade={emblemas.novidade} aoFechar={() => emblemas.fechar()} />
		{/key}
	{/if}
</div>

<style>
	/* Abaixo da barra do topo, longe dos toasts (que ficam embaixo). */
	.avisos {
		position: fixed;
		top: calc(env(safe-area-inset-top, 0px) + 64px);
		left: var(--esp-4);
		right: var(--esp-4);
		z-index: 85;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}

	@media (min-width: 960px) {
		.avisos {
			left: auto;
			right: var(--esp-5);
			width: 360px;
		}
	}
</style>
