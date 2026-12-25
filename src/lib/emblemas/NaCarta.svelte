<!-- Os emblemas que a pessoa escolheu, costurados na carta do perfil. -->
<script lang="ts">
	import type { Emblema as Dados } from '$shared/emblemas';
	import Emblema from './Emblema.svelte';

	let { emblemas }: { emblemas: Dados[] } = $props();
</script>

<ul aria-label="Emblemas">
	{#each emblemas as emblema (emblema.id)}
		<li title={emblema.nome}>
			<Emblema {emblema} tamanho={48} />
			<span class="visualmente-oculto">{emblema.nome}</span>
		</li>
	{/each}
</ul>

<style>
	ul {
		/* Acima da marca-d'água da carta. */
		position: relative;
		list-style: none;
		padding: 0;
		display: flex;
		gap: var(--esp-2);
	}
</style>
