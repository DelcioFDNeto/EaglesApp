<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import type { FormatoArte } from '$shared/hall/colecao';

	let {
		src,
		formato,
		tamanho,
		alt,
		aoAbrir = undefined
	}: {
		/** A URL local da imagem; `null` enquanto carrega (só o passe-partout aparece). */
		src: string | null;
		formato: FormatoArte;
		/** `nicho`: pequeno, ao lado do troféu na estante; `parede`: pendurado no detalhe. */
		tamanho: 'nicho' | 'parede';
		/** O nome de quem a arte acompanha (o troféu). */
		alt: string;
		aoAbrir?: () => void;
	} = $props();
</script>

{#snippet miolo()}
	<span class="passe-partout">
		{#if src}
			<!-- No botão, o nome vem do aria-label; a imagem não repete. -->
			<img {src} alt={aoAbrir ? '' : `Arte de ${alt}`} decoding="async" draggable="false" />
		{/if}
	</span>
	<span class="reflexo" aria-hidden="true"></span>
{/snippet}

{#if aoAbrir}
	<button
		type="button"
		class="quadro-arte {tamanho} {formato}"
		aria-label="Abrir a arte de {alt}"
		onclick={aoAbrir}
	>
		{@render miolo()}
		<span class="selo-expandir" aria-hidden="true">
			<Icone nome="expandir" tamanho={12} />
		</span>
	</button>
{:else}
	<span class="quadro-arte {tamanho} {formato}">
		{@render miolo()}
	</span>
{/if}

<style>
	/* A moldura dourada da forma 2 de `ArteDoEvento.dc.html`: o ouro por fora, o passe-partout
	   escuro por dentro e a arte inteira, sem corte, sobre ele. */
	.quadro-arte {
		--espessura: 3px;
		--folga: 1px;
		position: relative;
		display: block;
		flex: none;
		box-sizing: border-box;
		padding: var(--espessura);
		border: 0;
		border-radius: 1.5px;
		background: linear-gradient(
			to bottom right,
			#fff1b8 0%,
			#f2c14e 35%,
			#c8902a 72%,
			#7a4f10 100%
		);
		color: inherit;
		font: inherit;
	}

	button.quadro-arte {
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			box-shadow 180ms var(--ease-saida),
			filter 180ms var(--ease-saida);
	}

	@media (hover: hover) {
		button.quadro-arte:hover {
			transform: translateY(-2px);
			box-shadow:
				4px 8px 16px rgba(0, 0, 0, 0.58),
				0 0 0 1px rgba(255, 241, 184, 0.38);
			filter: brightness(1.06);
		}
	}

	button.quadro-arte:active {
		transform: scale(0.97);
	}

	button.quadro-arte:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	.selo-expandir {
		position: absolute;
		right: calc(var(--espessura) + 4px);
		bottom: calc(var(--espessura) + 4px);
		width: 22px;
		height: 22px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		background: rgba(17, 6, 8, 0.78);
		border: 1px solid rgba(242, 193, 78, 0.45);
		color: #fff1b8;
		opacity: 0.72;
		pointer-events: none;
		transition:
			opacity 160ms var(--ease-saida),
			transform 160ms var(--ease-saida);
	}

	@media (hover: hover) {
		button.quadro-arte:hover .selo-expandir,
		button.quadro-arte:focus-visible .selo-expandir {
			opacity: 1;
			transform: scale(1.06);
		}
	}

	.retrato {
		aspect-ratio: 3 / 4;
	}

	.quadrado {
		aspect-ratio: 1 / 1;
	}

	.paisagem {
		aspect-ratio: 4 / 3;
	}

	/* Larguras com área parecida nos três formatos, para nenhum quadro pesar mais que outro. */
	.nicho.retrato {
		width: 40px;
	}

	.nicho.quadrado {
		width: 46px;
	}

	.nicho.paisagem {
		width: 53px;
	}

	.parede {
		--espessura: 6px;
		--folga: 2px;
		border-radius: 2px;
		box-shadow: 3px 3px 0 rgba(0, 0, 0, 0.45);
	}

	.parede.retrato {
		width: calc(96px * var(--escala-parede, 1));
	}

	.parede.quadrado {
		width: calc(112px * var(--escala-parede, 1));
	}

	.parede.paisagem {
		width: calc(128px * var(--escala-parede, 1));
	}

	.passe-partout {
		display: block;
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		padding: var(--folga);
		background: #0b0405;
	}

	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.reflexo {
		position: absolute;
		inset: var(--espessura);
		background: rgba(255, 255, 255, 0.12);
		clip-path: polygon(0 0, 42% 0, 0 34%);
		pointer-events: none;
	}

	.parede .reflexo {
		background: rgba(255, 255, 255, 0.08);
	}
</style>
