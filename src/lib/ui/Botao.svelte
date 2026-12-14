<script lang="ts">
	import type { Snippet } from 'svelte';

	type Variante = 'primario' | 'secundario' | 'texto' | 'destrutivo';
	type Tamanho = 'padrao' | 'compacto';

	let {
		variante = 'primario',
		tamanho = 'padrao',
		tipo = 'button',
		carregando = false,
		desabilitado = false,
		largura = 'auto',
		href = undefined,
		onclick = undefined,
		class: classeExtra = '',
		children,
		...resto
	}: {
		variante?: Variante;
		tamanho?: Tamanho;
		tipo?: 'button' | 'submit' | 'reset';
		carregando?: boolean;
		desabilitado?: boolean;
		largura?: 'auto' | 'cheia';
		href?: string;
		onclick?: (e: MouseEvent) => void;
		class?: string;
		children: Snippet;
		[key: string]: unknown;
	} = $props();

	const inativo = $derived(desabilitado || carregando);

	function handleClick(e: MouseEvent) {
		if (inativo) {
			e.preventDefault();
			e.stopPropagation();
			return;
		}
		onclick?.(e);
	}
</script>

{#if href && !inativo}
	<a
		{href}
		class="botao {variante} {tamanho} {classeExtra}"
		class:cheia={largura === 'cheia'}
		{...resto}
	>
		<span class="rotulo">{@render children()}</span>
	</a>
{:else}
	<button
		type={tipo}
		class="botao {variante} {tamanho} {classeExtra}"
		class:cheia={largura === 'cheia'}
		class:ocupado={carregando}
		disabled={desabilitado}
		aria-disabled={inativo || undefined}
		aria-busy={carregando || undefined}
		onclick={handleClick}
		{...resto}
	>
		<!-- Grid 1×1 mantém a largura exata do rótulo durante o carregamento (zero layout shift). -->
		<span class="rotulo" class:oculto={carregando}>{@render children()}</span>
		{#if carregando}
			<span class="estado-giro" aria-hidden="true">
				<span class="giro"></span>
			</span>
		{/if}
	</button>
{/if}

<style>
	.botao {
		position: relative;
		display: inline-grid;
		place-items: center;
		min-height: var(--toque-min);
		padding: 0 var(--esp-5);

		border: 1px solid transparent;
		border-radius: var(--raio);

		font-size: var(--texto-base);
		font-weight: 600;
		line-height: 1.2;
		text-decoration: none;
		overflow-wrap: break-word;

		cursor: pointer;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao),
			opacity var(--transicao);
	}

	.compacto {
		padding: 0 var(--esp-4);
		font-size: var(--texto-sm);
	}

	.cheia {
		width: 100%;
	}

	.rotulo {
		grid-area: 1 / 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2);
		transition: opacity var(--dur-rapida) var(--ease-saida);
	}

	.rotulo.oculto {
		opacity: 0;
	}

	.estado-giro {
		grid-area: 1 / 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		opacity: 1;
		transition: opacity var(--dur-rapida) var(--ease-saida);

		@starting-style {
			opacity: 0;
		}
	}

	.botao:disabled,
	.botao.ocupado {
		opacity: 0.7;
		cursor: not-allowed;
	}

	/* Compressão tátil no toque e no clique (sempre ativa, não presa em hover). */
	.botao:active:not(:disabled):not(.ocupado) {
		transform: scale(0.97);
	}

	.botao:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	/* --- Primário: a ação que a tela quer que você faça --------------------- */
	.primario {
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
	}

	/* --- Secundário --------------------------------------------------------- */
	.secundario {
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border-color: var(--cor-linha-forte);
	}

	/* --- Texto -------------------------------------------------------------- */
	.texto {
		background: transparent;
		color: var(--cor-marca);
		padding-inline: var(--esp-3);
	}

	/* --- Destrutivo (nunca preenchido de vermelho: contorno + perigo) ------- */
	.destrutivo {
		background: transparent;
		color: var(--cor-perigo);
		border-color: var(--cor-perigo);
	}

	@media (hover: hover) and (pointer: fine) {
		.primario:hover:not(:disabled):not(.ocupado) {
			background: var(--cor-marca-hover);
		}
		.secundario:hover:not(:disabled):not(.ocupado) {
			background: var(--cor-superficie-2);
			border-color: var(--cor-marca);
			color: var(--cor-marca);
		}
		.texto:hover:not(:disabled):not(.ocupado) {
			background: var(--cor-marca-suave);
		}
		.destrutivo:hover:not(:disabled):not(.ocupado) {
			background: var(--cor-perigo-suave);
		}
	}

	.giro {
		width: 1.05em;
		height: 1.05em;
		border: 2px solid currentColor;
		border-top-color: transparent;
		border-radius: 50%;
		animation: girar 650ms linear infinite;
	}

	@keyframes girar {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.botao:active:not(:disabled):not(.ocupado) {
			transform: none;
		}
		.giro {
			animation: none;
		}
	}
</style>
