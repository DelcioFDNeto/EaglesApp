<script lang="ts">
	import AvatarFoto from '$ui/AvatarFoto.svelte';
	import { contagem } from './festa';
	import { festaDe, nomeCurto, semanaDe, MESES } from './mes';
	import type { Aniversariante } from './tipos';

	/** Quem faz aniversário em seguida. Na última semana, uma vela para cada dia que falta. */
	let {
		dias,
		quem,
		ano,
		aoVer
	}: {
		dias: number;
		quem: Aniversariante[];
		/** O ano em que a festa cai. */
		ano: number;
		aoVer: () => void;
	} = $props();

	const CORES = ['#f2c14e', '#ef5a66', '#8ab4ff', '#6ee7b7', '#f9a8d4', '#c4b5fd', '#fb923c'];
	const dia = $derived({ ano, mes: quem[0]!.mes, dia: festaDe(quem[0]!, ano) });
</script>

<button type="button" class="proximo" onclick={aoVer}>
	<span class="fotos">
		{#each quem.slice(0, 2) as a (a.id)}
			<AvatarFoto src={a.fotoUrl} nome={nomeCurto(a)} tamanho={52} />
		{/each}
	</span>
	<span class="texto">
		<strong>{contagem({ dias, quem })}</strong>
		<span>{semanaDe(dia).replace('-feira', '')}, {dia.dia} de {MESES[dia.mes - 1]}</span>
	</span>
	{#if dias <= CORES.length}
		<span class="velas" aria-hidden="true">
			{#each { length: dias } as _, i (i)}
				<span style="--i: {i}; --cor: {CORES[i]}"></span>
			{/each}
		</span>
	{/if}
</button>

<style>
	.proximo {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		width: 100%;
		min-height: 84px;
		padding: var(--esp-4);
		border: 1px solid color-mix(in srgb, var(--mod-calendario) 34%, var(--cor-linha));
		border-radius: var(--raio-lg);
		background: color-mix(in srgb, var(--mod-calendario) 8%, var(--cor-superficie));
		color: var(--cor-texto);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.proximo:active {
		transform: scale(0.985);
	}

	.fotos {
		flex: none;
		display: flex;
	}

	.fotos > :global(* + *) {
		margin-left: -16px;
	}

	.texto {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 2px;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	strong {
		font-size: var(--texto-base);
		line-height: 1.3;
		color: var(--cor-texto);
		text-wrap: balance;
	}

	/* As velas ficam em pé na beira de baixo do cartão. */
	.velas {
		flex: none;
		align-self: flex-end;
		display: flex;
		gap: 5px;
		margin-bottom: calc(-1 * var(--esp-4));
	}

	.velas > span {
		position: relative;
		width: 6px;
		height: 30px;
		border-radius: 2px 2px 0 0;
		background: repeating-linear-gradient(
			152deg,
			var(--cor) 0 5px,
			color-mix(in srgb, var(--cor) 55%, #fff) 5px 8px
		);
		transform-origin: 50% 100%;
		animation: crescer 420ms var(--ease-saida) calc(var(--i) * 60ms + 120ms) both;
	}

	.velas > span::before {
		content: '';
		position: absolute;
		left: 2.5px;
		top: -5px;
		width: 1px;
		height: 5px;
		background: var(--cor-texto-2);
	}

	@keyframes crescer {
		from {
			transform: scaleY(0);
		}
	}

	@media (max-width: 420px) {
		.velas {
			gap: 3px;
		}

		.velas > span {
			width: 5px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.velas > span {
			animation: none;
		}
	}
</style>
