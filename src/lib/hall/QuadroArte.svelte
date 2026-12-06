<script lang="ts">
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
	}

	button.quadro-arte:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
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
		width: 96px;
	}

	.parede.quadrado {
		width: 112px;
	}

	.parede.paisagem {
		width: 128px;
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
