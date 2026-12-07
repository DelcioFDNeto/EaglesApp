<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import { deslize, type Direcao } from './gestos';

	let {
		imagens,
		indice = $bindable(0),
		aberta = $bindable(false)
	}: {
		/** `src` vazio enquanto a imagem ainda está chegando. */
		imagens: { src: string; alt: string }[];
		indice: number;
		aberta: boolean;
	} = $props();

	let dialogo: HTMLDialogElement | undefined = $state();

	const total = $derived(imagens.length);
	const posicao = $derived(Math.min(Math.max(indice, 0), Math.max(total - 1, 0)));
	const atual = $derived(imagens[posicao]);

	// O <dialog> nativo prende o foco dentro, fecha com Esc e devolve o foco a quem abriu.
	$effect(() => {
		if (!dialogo) return;
		if (aberta && !dialogo.open) dialogo.showModal();
		else if (!aberta && dialogo.open) dialogo.close();
	});

	function ir(direcao: Direcao) {
		if (direcao === 'anterior' && posicao > 0) indice = posicao - 1;
		else if (direcao === 'proximo' && posicao < total - 1) indice = posicao + 1;
	}

	function teclar(e: KeyboardEvent) {
		if (e.key === 'ArrowLeft') {
			e.preventDefault();
			ir('anterior');
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			ir('proximo');
		} else if (e.key === 'Home' && total > 1) {
			e.preventDefault();
			indice = 0;
		} else if (e.key === 'End' && total > 1) {
			e.preventDefault();
			indice = total - 1;
		}
	}

	function clicarNoFundo(e: MouseEvent) {
		if (e.target === e.currentTarget) aberta = false;
	}
</script>

<dialog
	bind:this={dialogo}
	class="galeria"
	aria-label="Imagem em tela cheia"
	onclose={() => (aberta = false)}
	onkeydown={teclar}
>
	{#if aberta && atual}
		<div class="topo">
			{#if total > 1}
				<span class="contador" aria-live="polite">Foto {posicao + 1} de {total}</span>
			{:else}
				<span></span>
			{/if}
			<button type="button" class="fechar" onclick={() => (aberta = false)}>
				<Icone nome="fechar" tamanho={18} />
				Fechar
			</button>
		</div>
		<div class="palco" role="presentation" use:deslize={ir} onclick={clicarNoFundo}>
			{#if atual.src}
				{#key posicao}
					<img class="imagem" src={atual.src} alt={atual.alt} draggable="false" />
				{/key}
			{:else}
				<p class="carregando">Carregando a imagem…</p>
			{/if}
		</div>
		{#if total > 1}
			<button
				type="button"
				class="seta anterior"
				aria-label="Foto anterior"
				disabled={posicao === 0}
				onclick={() => ir('anterior')}
			>
				<Icone nome="chevron_esquerda" tamanho={22} />
			</button>
			<button
				type="button"
				class="seta proxima"
				aria-label="Próxima foto"
				disabled={posicao === total - 1}
				onclick={() => ir('proximo')}
			>
				<Icone nome="chevron_direita" tamanho={22} />
			</button>
		{/if}
	{/if}
</dialog>

<style>
	/* Tela cheia, fundo preto: a imagem inteira, sem moldura nem distração. */
	.galeria {
		position: fixed;
		inset: 0;
		width: 100vw;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: #000;
		color: #f4eeee;
		overflow: hidden;
		overscroll-behavior: contain;
	}

	.galeria[open] {
		display: flex;
		flex-direction: column;
		animation: abrir-galeria 180ms var(--ease-saida) both;
	}

	.galeria::backdrop {
		background: #000;
	}

	.topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: max(var(--esp-3), env(safe-area-inset-top)) var(--esp-4) var(--esp-3);
	}

	.contador {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: #cbb5b8;
		font-variant-numeric: tabular-nums;
	}

	.fechar {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 0 var(--esp-4);
		border: 1px solid rgba(255, 255, 255, 0.25);
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.08);
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida);
	}

	@media (hover: hover) {
		.fechar:hover {
			background: rgba(255, 255, 255, 0.16);
			border-color: rgba(255, 255, 255, 0.42);
		}
	}

	.fechar:active {
		transform: scale(0.96);
	}

	.palco {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0 var(--esp-2) max(var(--esp-4), env(safe-area-inset-bottom));
		touch-action: pan-y pinch-zoom;
	}

	.imagem {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		user-select: none;
		animation: surgir-imagem 160ms var(--ease-saida) both;
	}

	.carregando {
		color: #cbb5b8;
	}

	.seta {
		position: absolute;
		top: 50%;
		translate: 0 -50%;
		width: 44px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		border: 1px solid #5c3a0c;
		border-radius: 50%;
		background: rgba(20, 8, 11, 0.78);
		color: #f2c14e;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida),
			color 150ms var(--ease-saida);
	}

	@media (hover: hover) {
		.seta:not(:disabled):hover {
			background: rgba(48, 18, 24, 0.92);
			border-color: #f2c14e;
			color: #fff1b8;
			transform: scale(1.06);
		}
	}

	.seta:not(:disabled):active {
		transform: scale(0.94);
	}

	.seta:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.anterior {
		left: var(--esp-2);
	}

	.proxima {
		right: var(--esp-2);
	}

	.fechar:focus-visible,
	.seta:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	@keyframes abrir-galeria {
		from {
			opacity: 0;
			transform: scale(0.98);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes surgir-imagem {
		from {
			opacity: 0;
			transform: scale(0.985);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.galeria[open],
		.imagem {
			animation: none;
		}
	}
</style>
