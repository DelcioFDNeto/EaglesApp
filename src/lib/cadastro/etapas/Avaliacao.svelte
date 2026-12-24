<script lang="ts">
	import { ATRIBUTOS } from '$shared/atributos';
	import type { Ficha } from '../estado';
	import NotaEixo from '../NotaEixo.svelte';

	let { ficha = $bindable() }: { ficha: Ficha } = $props();
</script>

<div class="notas">
	{#each ATRIBUTOS as a (a.chave)}
		<NotaEixo
			id="auto-{a.chave}"
			rotulo={a.rotulo}
			descricao={a.descricao}
			bind:valor={ficha.auto[a.chave]}
		/>
	{/each}
</div>
<div class="fortes">
	<label for="fortes">Pontos fortes, como corrida ou estratégia <span>opcional</span></label>
	<textarea id="fortes" rows="2" maxlength="280" bind:value={ficha.pontosFortes}></textarea>
</div>

<style>
	.notas {
		display: flex;
		flex-direction: column;
	}

	.fortes {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	label span {
		font-weight: 400;
		color: var(--cor-texto-3);
	}

	textarea {
		padding: var(--esp-2) var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-size: 1rem;
		resize: vertical;
	}
</style>
