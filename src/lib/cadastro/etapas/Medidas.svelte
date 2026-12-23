<script lang="ts">
	import { LATERALIDADES, ROTULO_LATERALIDADE, TAMANHOS_CAMISETA } from '$shared/atributos';
	import CampoFicha from '../CampoFicha.svelte';
	import { mascararAltura, mascararPeso } from '../digitacao';
	import Escolhas from '../Escolhas.svelte';
	import { validarEtapa, type Erros, type Ficha } from '../estado';

	let {
		ficha = $bindable(),
		erros,
		aoSair
	}: { ficha: Ficha; erros: Erros; aoSair: (campo: string) => void } = $props();

	const atuais = $derived(validarEtapa('medidas', ficha));
	const lados = LATERALIDADES.map((l) => ({ chave: l, rotulo: ROTULO_LATERALIDADE[l] }));
	const camisetas = TAMANHOS_CAMISETA.map((t) => ({ chave: t, rotulo: t }));
</script>

<div class="dois">
	<CampoFicha
		id="altura"
		rotulo="Altura"
		unidade="m"
		bind:valor={ficha.alturaCm}
		mascara={mascararAltura}
		erro={erros.alturaCm}
		certo={ficha.alturaCm.length === 4 && !atuais.alturaCm}
		ajuda="Como 1,75."
		aoSair={() => aoSair('alturaCm')}
		inputmode="numeric"
		autocomplete="off"
		enterkeyhint="next"
	/>
	<CampoFicha
		id="peso"
		rotulo="Peso"
		unidade="kg"
		bind:valor={ficha.pesoKg}
		mascara={mascararPeso}
		erro={erros.pesoKg}
		certo={Boolean(ficha.pesoKg) && !atuais.pesoKg}
		ajuda="Como 72,5."
		aoSair={() => aoSair('pesoKg')}
		inputmode="decimal"
		autocomplete="off"
		enterkeyhint="done"
	/>
</div>
<Escolhas id="lado" rotulo="Lado dominante" opcoes={lados} bind:selecionada={ficha.lateralidade} />
<Escolhas
	id="camiseta"
	rotulo="Tamanho de camiseta"
	opcoes={camisetas}
	bind:selecionada={ficha.tamanhoCamiseta}
/>

<style>
	/* minmax(0, …): sem isso o campo não encolhe e estoura a tela de 360 px. */
	.dois {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-3);
	}
</style>
