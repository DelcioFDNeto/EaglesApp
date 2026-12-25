<!-- Um patch costurado: a borda, o pano, a linha da costura e o símbolo. Apagado, só o contorno. -->
<script lang="ts">
	import type { Emblema } from '$shared/emblemas';
	import { LINHA, desenhoDe } from './desenhos';

	let {
		emblema,
		tamanho = 48,
		apagado = false
	}: {
		emblema: Pick<Emblema, 'simbolo' | 'forma' | 'cor'>;
		tamanho?: number;
		/** Ainda não é da pessoa. */
		apagado?: boolean;
	} = $props();

	const d = $derived(desenhoDe(emblema));
	/** Pequeno, o símbolo pede um traço mais grosso. */
	const traco = $derived(tamanho <= 40 ? 1.8 : 1.4);
	const escala = $derived(d.escala * (apagado ? 1 : 0.86));

	const noCentro = (e: number) => `translate(24 24) scale(${e}) translate(-24 -24)`;
</script>

<svg viewBox="0 0 48 48" width={tamanho} height={tamanho} fill="none" aria-hidden="true">
	{#if apagado}
		<path d={d.contorno} stroke="currentColor" stroke-width="1.4" stroke-dasharray="3 2.4" />
	{:else}
		<path d={d.contorno} fill={d.cor.borda} />
		<path d={d.contorno} fill={d.cor.fundo} transform={noCentro(0.885)} />
		<path
			d={d.contorno}
			stroke={LINHA}
			stroke-opacity="0.55"
			stroke-width="1.1"
			stroke-dasharray="2.6 2"
			transform={noCentro(0.79)}
		/>
	{/if}
	<path
		d={d.traco}
		stroke={apagado ? 'currentColor' : LINHA}
		stroke-width={traco / escala}
		stroke-linecap="round"
		stroke-linejoin="round"
		transform="translate(24 {d.meio}) scale({escala}) translate(-12 -12)"
	/>
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}
</style>
