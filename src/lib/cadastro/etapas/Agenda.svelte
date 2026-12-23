<script lang="ts">
	import { DIAS, TURNOS } from '$shared/cadastro';
	import Escolhas from '../Escolhas.svelte';
	import type { Ficha } from '../estado';
	import { ICONES } from '../icones';
	import { trazerParaVista } from '../transicoes';

	let { ficha = $bindable() }: { ficha: Ficha } = $props();

	const simNao = [
		{ chave: 'sim', rotulo: 'Sim' },
		{ chave: 'nao', rotulo: 'Não' }
	];
	const ICONES_CONDUCAO = { sim: ICONES.carro!, nao: ICONES.a_pe! };
	const ICONES_CARONA = { sim: ICONES.joinha!, nao: ICONES.nao! };

	// As escolhas trabalham com texto; a ficha guarda sim ou não.
	const comoTexto = (v: boolean | null) => (v === null ? null : v ? 'sim' : 'nao');
	const comoBooleano = (v: string | null) => (v === null ? null : v === 'sim');
</script>

<Escolhas
	id="dias"
	rotulo="Em que dias você consegue ir ao PG?"
	opcoes={DIAS}
	formato="redondos"
	multiplo
	bind:selecionadas={ficha.dias}
/>
<Escolhas
	id="turnos"
	rotulo="Em que horários?"
	opcoes={TURNOS}
	formato="cartoes"
	icones={ICONES}
	minimo={96}
	multiplo
	bind:selecionadas={ficha.turnos}
/>
<div class="grupo">
	<Escolhas
		id="conducao"
		rotulo="Você tem condução própria?"
		opcoes={simNao}
		formato="linhas"
		icones={ICONES_CONDUCAO}
		bind:selecionada={
			() => comoTexto(ficha.temConducao), (v) => (ficha.temConducao = comoBooleano(v))
		}
	/>
	{#if ficha.temConducao}
		<div class="surgir" use:trazerParaVista>
			<Escolhas
				id="carona"
				rotulo="Pode dar carona de vez em quando?"
				opcoes={simNao}
				formato="linhas"
				icones={ICONES_CARONA}
				bind:selecionada={
					() => comoTexto(ficha.podeDarCarona), (v) => (ficha.podeDarCarona = comoBooleano(v))
				}
			/>
		</div>
	{/if}
</div>

<style>
	.grupo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}
</style>
