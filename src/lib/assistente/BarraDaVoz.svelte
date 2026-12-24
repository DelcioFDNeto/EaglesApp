<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { MAX_SEGUNDOS } from '$shared/audio-ia';
	import type { Voz } from './estado-voz.svelte';
	import { naSuaFrente } from './historico';

	/**
	 * No lugar do campo enquanto a pessoa fala com o Asa: a voz correndo na tela, o tempo e as duas
	 * saídas.
	 */
	let { voz }: { voz: Voz } = $props();

	let barra: HTMLElement | undefined = $state();

	/** A altura da voz nos últimos instantes. A de agora entra pela direita. */
	let onda = $state.raw<number[]>(Array(48).fill(0));
	$effect(() => {
		if (voz.situacao !== 'gravando') return;
		const relogio = setInterval(() => (onda = [...onda.slice(1), voz.altura]), 80);
		return () => clearInterval(relogio);
	});

	const faltam = $derived(MAX_SEGUNDOS - voz.segundos);
	const tempo = $derived(
		faltam <= 5 ? `Faltam ${faltam} s` : `0:${String(voz.segundos).padStart(2, '0')}`
	);

	// Com a licença já dada, o microfone abre antes disto.
	let pedindoLicenca = $state(false);

	onMount(() => {
		const relogio = setTimeout(() => (pedindoLicenca = true), 700);
		// O botão tocado saiu da tela: o foco não pode ir junto.
		barra?.focus({ preventScroll: true });
		return () => clearTimeout(relogio);
	});

	function aoTeclar(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		// No painel, o Esc fecharia a conversa inteira.
		e.preventDefault();
		voz.cancelar();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="barra"
	bind:this={barra}
	role="group"
	aria-label="Gravação de voz"
	tabindex="-1"
	onkeydown={aoTeclar}
>
	<button type="button" class="sair" aria-label="Cancelar" onclick={() => voz.cancelar()}>
		<Icone nome="fechar" tamanho={18} />
	</button>

	{#if voz.situacao === 'gravando'}
		<div class="onda" aria-hidden="true">
			{#each onda as altura, i (i)}
				<span style:transform="scaleY({0.1 + altura * 0.9})"></span>
			{/each}
		</div>
		<span class="gravando" role="status">Gravando</span>
		<span class="tempo" class:acabando={faltam <= 5}>{tempo}</span>
		<Botao onclick={() => void voz.terminar()}>Pronto</Botao>
	{:else}
		<p class="espera" role="status">
			<span class="pontos" aria-hidden="true"></span>
			{#if voz.situacao === 'ouvindo'}
				{voz.naFrente > 0 ? naSuaFrente(voz.naFrente) : 'Passando para texto…'}
			{:else}
				{pedindoLicenca ? 'Libere o microfone no aviso do navegador' : 'Abrindo o microfone…'}
			{/if}
		</p>
	{/if}
</div>

<style>
	.barra {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		outline: none;
	}
	.sair {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao);
	}
	.sair:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
	/* Na tela estreita cabem menos barras: somem as mais antigas. */
	.onda {
		flex: 1;
		min-width: 0;
		height: 28px;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 2px;
		overflow: hidden;
		color: var(--mod-assistente);
		mask-image: linear-gradient(to right, transparent, #000 var(--esp-5));
	}
	.onda span {
		flex: none;
		width: 3px;
		height: 100%;
		border-radius: 2px;
		background: currentColor;
	}
	.gravando {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.tempo {
		flex: none;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-variant-numeric: tabular-nums;
	}
	.acabando {
		color: var(--cor-aviso);
		font-weight: 600;
	}
	.espera {
		flex: 1;
		min-width: 0;
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.pontos {
		flex: none;
		width: 1.5rem;
		height: 0.5rem;
		background: radial-gradient(circle, var(--mod-assistente) 2px, transparent 3px) 0 50% / 0.5rem
			0.5rem repeat-x;
		animation: pulsar 1.2s ease-in-out infinite;
	}
	@keyframes pulsar {
		50% {
			opacity: 0.35;
		}
	}
	@media (hover: hover) and (pointer: fine) {
		.sair:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}
	/* Sem a voz correndo: a palavra e o tempo bastam. */
	@media (prefers-reduced-motion: reduce) {
		.onda {
			display: none;
		}
		.gravando {
			position: static;
			flex: 1;
			width: auto;
			height: auto;
			clip-path: none;
			color: var(--cor-texto-2);
			font-size: var(--texto-sm);
		}
		.pontos {
			animation: none;
		}
	}
</style>
