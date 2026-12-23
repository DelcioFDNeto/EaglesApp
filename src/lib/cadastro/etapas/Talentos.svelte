<script lang="ts">
	import { TALENTOS } from '$shared/cadastro';
	import Escolhas from '../Escolhas.svelte';
	import type { Ficha } from '../estado';
	import { ICONES } from '../icones';

	let { ficha = $bindable() }: { ficha: Ficha } = $props();
</script>

<Escolhas
	id="talentos"
	rotulo="Do que você gosta ou sabe fazer? Marque quantos quiser."
	opcoes={TALENTOS}
	formato="linhas"
	icones={ICONES}
	multiplo
	bind:selecionadas={ficha.talentos}
/>
