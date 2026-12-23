<script lang="ts">
	import AvisoInterno from '../AvisoInterno.svelte';
	import CartaEmBranco from '../CartaEmBranco.svelte';
	import type { Ficha } from '../estado';

	/**
	 * O que a pessoa precisa saber antes de começar: quem guarda os dados, o que
	 * vem na ficha e o que é obrigatório. Quem já tinha começado vê isso no lugar
	 * do que é obrigatório, e continua no mesmo botão.
	 */
	let { ficha, comecou, aoRecomecar }: { ficha: Ficha; comecou: boolean; aoRecomecar: () => void } =
		$props();
</script>

<AvisoInterno />
<CartaEmBranco {ficha} />
{#if comecou}
	<div class="guardada">
		<p>
			<strong>Você já tinha começado.</strong> Guardamos o que você preencheu neste aparelho.
		</p>
		<button type="button" onclick={aoRecomecar}>Começar de novo</button>
	</div>
{:else}
	<p class="obrigatorio">
		<strong>Obrigatório:</strong> nome, nascimento, celular, CEP, foto e a autorização no fim. O resto
		dá para pular.
	</p>
{/if}

<style>
	.obrigatorio,
	.guardada p {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	strong {
		color: var(--cor-texto);
	}

	.guardada button {
		min-height: var(--toque-min);
		padding: 0;
		border: 0;
		background: none;
		color: var(--cor-marca);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
</style>
