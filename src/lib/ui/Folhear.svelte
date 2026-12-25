<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import type { Direcao } from '$lib/hall/gestos';
	import Icone from './Icone.svelte';

	/**
	 * Uma coisa de cada vez, em tela cheia, com o lugar na fila e as setas para passar: a carta do
	 * Draft, o retrato do Hall dos Líderes. É cena: escura nos dois temas. Quem usa desenha o meio
	 * e decide como a troca se move; pelo teclado (`comMovimento` falso), a troca é na hora.
	 */
	let {
		total,
		posicao,
		tituloId,
		fundo = undefined,
		rotuloAnterior = 'Anterior',
		rotuloProximo = 'Próxima',
		calmo = false,
		aoIr,
		aoFechar,
		children
	}: {
		total: number;
		posicao: number;
		/** O id do título, que dá nome ao diálogo. */
		tituloId: string;
		/** O `background` da cena. */
		fundo?: string;
		rotuloAnterior?: string;
		rotuloProximo?: string;
		calmo?: boolean;
		aoIr: (direcao: Direcao, comMovimento: boolean) => void;
		aoFechar: () => void;
		children: Snippet;
	} = $props();

	let dialogo: HTMLDialogElement | undefined = $state();

	function teclar(e: KeyboardEvent) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		aoIr(e.key === 'ArrowRight' ? 'proximo' : 'anterior', false);
	}

	onMount(() => dialogo?.showModal());
</script>

<dialog
	bind:this={dialogo}
	class="folhear tema-escuro"
	class:calmo
	style:background={fundo}
	aria-labelledby={tituloId}
	onclose={aoFechar}
	onkeydown={teclar}
>
	<div class="topo">
		{#if total > 1}
			<button
				type="button"
				class="redondo"
				aria-label={rotuloAnterior}
				disabled={posicao === 0}
				onclick={(e) => aoIr('anterior', e.detail > 0)}
			>
				<Icone nome="chevron_esquerda" tamanho={20} />
			</button>
			<span aria-live="polite">{posicao + 1} de {total}</span>
			<button
				type="button"
				class="redondo"
				aria-label={rotuloProximo}
				disabled={posicao === total - 1}
				onclick={(e) => aoIr('proximo', e.detail > 0)}
			>
				<Icone nome="chevron_direita" tamanho={20} />
			</button>
		{/if}
		<!-- svelte-ignore a11y_autofocus -->
		<button
			type="button"
			class="redondo fechar"
			aria-label="Fechar"
			autofocus
			onclick={() => dialogo?.close()}
		>
			<Icone nome="fechar" tamanho={20} />
		</button>
	</div>
	{@render children()}
</dialog>

<style>
	.folhear {
		position: fixed;
		inset: 0;
		width: 100%;
		max-width: none;
		height: 100%;
		max-height: none;
		margin: 0;
		padding: 0 var(--esp-4) max(var(--esp-5), env(safe-area-inset-bottom));
		border: 0;
		overflow: hidden auto;
		overscroll-behavior: contain;
		background: var(--cor-fundo);
		color: var(--cor-texto);
	}

	.folhear::backdrop {
		background: transparent;
	}

	.folhear[open]:not(.calmo) {
		animation: surgir-opacidade 180ms ease both;
	}

	.topo {
		position: sticky;
		z-index: 2;
		top: 0;
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding-block: max(var(--esp-3), env(safe-area-inset-top)) var(--esp-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-variant-numeric: tabular-nums;
	}

	.redondo {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 1px solid rgb(255 255 255 / 0.14);
		border-radius: 50%;
		background: var(--cor-superficie);
		color: var(--cor-texto);
		cursor: pointer;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.redondo:active {
		transform: scale(0.93);
	}

	.redondo:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.fechar {
		margin-left: auto;
	}
</style>
