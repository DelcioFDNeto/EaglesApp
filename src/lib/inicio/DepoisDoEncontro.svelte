<script module lang="ts">
	// O Início baixa uma coisa só: os cartões, com o que decide se eles aparecem.
	export { porVer } from '$lib/eventos/momentos-vistos';
	export { porAgradecer } from './obrigado';
</script>

<script lang="ts">
	import { ARTE } from '$ui/arte';
	import Icone from '$ui/Icone.svelte';
	import { urlDaApi } from '$lib/api';
	import type { Servico } from '$shared/escala';
	import { contarMidias, type MomentosNovos } from '$shared/midias';

	/** O que o último encontro deixou para a pessoa: um obrigado, se ela serviu, e as fotos por ver. */
	let {
		nome,
		obrigado,
		momentos,
		esperando = false
	}: {
		nome: string;
		obrigado?: Servico;
		momentos?: MomentosNovos;
		/** Veio da cópia do aparelho, e a resposta está chegando: as fotos esperam o link novo. */
		esperando?: boolean;
	} = $props();

	const id = $props.id();

	/** Sem internet, ou com o link vencido na cópia guardada: o cartão fica só com o texto. */
	let falharam = $state<string[]>([]);
	const miniaturas = $derived(momentos?.itens.filter((m) => !falharam.includes(m.url)) ?? []);

	const dia = new Intl.DateTimeFormat('pt-BR', {
		weekday: 'short',
		day: '2-digit',
		month: 'short'
	});

	const dataDe = ({ inicio }: { inicio: string }) => dia.format(new Date(inicio));
	const juntar = new Intl.ListFormat('pt-BR');

	function tituloDasFotos({ fotos, videos }: MomentosNovos): string {
		if (videos === 0) return 'Fotos novas';
		return fotos === 0 ? 'Vídeos novos' : 'Fotos e vídeos novos';
	}
</script>

{#if obrigado}
	<section class="obrigado" aria-labelledby="{id}-obrigado">
		<div class="mensagem">
			<img
				src={ARTE.estrela.src}
				alt=""
				width={ARTE.estrela.largura}
				height={ARTE.estrela.altura}
				decoding="async"
			/>
			<div class="texto">
				<h2 id="{id}-obrigado">Obrigado por servir, {nome}!</h2>
				<strong>{juntar.format(obrigado.funcoes)}</strong>
				<span>{obrigado.titulo} · {dataDe(obrigado)}</span>
			</div>
		</div>
		<a class="linha" href="/perfil#onde-voce-serviu">
			Ver onde você já serviu
			<Icone nome="chevron_direita" tamanho={16} class="seta" />
		</a>
	</section>
{/if}

{#if momentos}
	<section class="bloco" aria-labelledby="{id}-fotos">
		<h2 id="{id}-fotos">{tituloDasFotos(momentos)}</h2>
		<a class="fotos" href="/eventos/{momentos.eventoId}#momentos">
			{#if miniaturas.length > 0}
				<span class="tira" data-total={miniaturas.length}>
					{#each miniaturas as m (m.id)}
						<span class="quadro">
							{#if !esperando}
								<img
									src={urlDaApi(m.url)}
									alt=""
									loading="lazy"
									decoding="async"
									onerror={() => falharam.push(m.url)}
								/>
							{/if}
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
					<span>{contarMidias(momentos.fotos, momentos.videos)} · {dataDe(momentos)}</span>
				</span>
				<Icone nome="chevron_direita" tamanho={16} class="seta" />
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

	.obrigado {
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.mensagem {
		display: flex;
		align-items: center;
		gap: var(--esp-4);
		padding: var(--esp-4);
	}

	.mensagem img {
		flex: none;
	}

	.mensagem h2 {
		margin-bottom: var(--esp-1);
		font-size: var(--texto-lg);
		text-wrap: balance;
	}

	.obrigado .linha {
		border-top: 1px solid var(--cor-linha-sutil);
		color: var(--cor-marca);
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: none;
		touch-action: manipulation;
		transition: background-color var(--transicao);
	}

	.obrigado .linha:active {
		background: var(--cor-superficie-2);
	}

	.obrigado .linha:focus-visible {
		outline-offset: -2px;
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
		.obrigado .linha:hover {
			background: var(--cor-superficie-2);
			opacity: 1;
		}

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

	.quadro img {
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
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}

	.texto strong {
		font-size: var(--texto-sm);
		font-weight: 700;
	}

	.texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.linha :global(.seta) {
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

		.fotos .linha {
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
