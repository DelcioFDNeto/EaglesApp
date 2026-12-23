<script module lang="ts">
	// O Início baixa uma coisa só: o cartão, com o que decide se ele aparece.
	export { porVer } from '$lib/eventos/momentos-vistos';
</script>

<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import { urlDaApi } from '$lib/api';
	import { contarMidias, type MomentosNovos } from '$shared/midias';

	/** O que o último encontro deixou para a pessoa: as fotos que ela ainda não viu. */
	let { momentos }: { momentos?: MomentosNovos } = $props();

	const id = $props.id();

	/** Sem internet, ou com o link vencido na cópia guardada: o cartão fica só com o texto. */
	let falharam = $state<string[]>([]);
	const miniaturas = $derived(momentos?.itens.filter((m) => !falharam.includes(m.id)) ?? []);

	const dia = new Intl.DateTimeFormat('pt-BR', {
		weekday: 'short',
		day: '2-digit',
		month: 'short'
	});

	function tituloDasFotos({ fotos, videos }: MomentosNovos): string {
		if (videos === 0) return 'Fotos novas';
		return fotos === 0 ? 'Vídeos novos' : 'Fotos e vídeos novos';
	}
</script>

{#if momentos}
	<section class="bloco" aria-labelledby="{id}-fotos">
		<h2 id="{id}-fotos">{tituloDasFotos(momentos)}</h2>
		<a class="fotos" href="/eventos/{momentos.eventoId}#momentos">
			{#if miniaturas.length > 0}
				<span class="tira" data-total={miniaturas.length}>
					{#each miniaturas as m (m.id)}
						<span class="quadro">
							<img
								src={urlDaApi(m.url)}
								alt=""
								loading="lazy"
								decoding="async"
								onerror={() => falharam.push(m.id)}
							/>
							{#if m.tipo === 'video'}
								<svg class="play" viewBox="0 0 16 16" aria-hidden="true">
									<path d="M5.6 3.6v8.8L12.6 8Z" />
								</svg>
							{/if}
						</span>
					{/each}
				</span>
			{/if}
			<span class="linha">
				<span class="texto">
					<strong>{momentos.titulo}</strong>
					<span>
						{contarMidias(momentos.fotos, momentos.videos)} · {dia.format(
							new Date(momentos.inicio)
						)}
					</span>
				</span>
				<Icone nome="chevron_direita" tamanho={16} class="seta-das-fotos" />
			</span>
		</a>
	</section>
{/if}

<style>
	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-base);
	}

	.fotos {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		text-decoration: none;
		touch-action: manipulation;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			box-shadow var(--transicao),
			transform 160ms var(--ease-saida);
	}

	.fotos:active {
		transform: scale(0.985);
	}

	@media (hover: hover) and (pointer: fine) {
		.fotos:hover {
			border-color: var(--cor-marca-borda);
			background: var(--cor-superficie-elevada);
			box-shadow: var(--sombra-1);
			opacity: 1;
		}
	}

	.tira {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: 2px;
	}

	.quadro {
		position: relative;
		aspect-ratio: 1;
		background: var(--cor-superficie-2);
	}

	/* Uma ou duas ocupam a largura toda sem virar um quadrado gigante. */
	[data-total='1'] .quadro {
		aspect-ratio: 2;
	}

	[data-total='2'] .quadro {
		aspect-ratio: 1.5;
	}

	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.play {
		position: absolute;
		inset: 0;
		width: 2rem;
		height: 2rem;
		margin: auto;
		padding: 0.5rem;
		border-radius: 50%;
		background: rgb(0 0 0 / 0.55);
		box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.85);
		fill: #fff;
	}

	.linha {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		padding: var(--esp-3) var(--esp-4);
	}

	.texto {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.texto strong {
		font-size: var(--texto-sm);
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.fotos :global(.seta-das-fotos) {
		flex: none;
		color: var(--cor-texto-3);
	}

	/* Com espaço, as miniaturas ficam ao lado do texto, no tamanho delas. */
	@media (min-width: 560px) {
		.fotos {
			flex-direction: row;
		}

		.tira {
			flex: none;
			grid-auto-columns: 5.5rem;
		}

		.tira .quadro {
			aspect-ratio: 1;
		}

		.linha {
			flex: 1;
			min-width: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.fotos:active {
			transform: none;
		}
	}
</style>
