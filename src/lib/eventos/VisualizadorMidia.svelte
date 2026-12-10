<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import { urlDaApi } from '$lib/api';
	import { deslize, type Direcao } from '$lib/hall/gestos';
	import type { MidiaApi } from '$shared/midias';

	let {
		itens,
		abertoId = $bindable(null),
		aoRemover,
		aoFalhar
	}: {
		/** Só as mídias prontas, na ordem da grade. */
		itens: MidiaApi[];
		/** A mídia aberta em tela cheia; `null` fecha. */
		abertoId: string | null;
		aoRemover: (midia: MidiaApi) => void;
		/** A foto ou o vídeo não carregou: o link pode ter vencido. */
		aoFalhar: () => void;
	} = $props();

	let dialogo: HTMLDialogElement | undefined = $state();

	const total = $derived(itens.length);
	const posicao = $derived(abertoId === null ? -1 : itens.findIndex((m) => m.id === abertoId));
	// Se a mídia aberta sai da lista (removida em outro aparelho), a tela cheia fecha.
	const atual = $derived(posicao >= 0 ? itens[posicao] : undefined);
	const enderecoPrincipal = $derived(
		atual ? (atual.tipo === 'video' ? atual.urls.video : atual.urls.grande) : undefined
	);

	// O <dialog> nativo prende o foco dentro, fecha com Esc e devolve o foco a quem abriu.
	$effect(() => {
		if (!dialogo) return;
		if (atual && !dialogo.open) dialogo.showModal();
		else if (!atual && dialogo.open) dialogo.close();
	});

	function abrirNa(i: number) {
		const m = itens[i];
		if (m) abertoId = m.id;
	}

	function ir(direcao: Direcao) {
		if (direcao === 'anterior' && posicao > 0) abrirNa(posicao - 1);
		else if (direcao === 'proximo' && posicao >= 0 && posicao < total - 1) abrirNa(posicao + 1);
	}

	function teclar(e: KeyboardEvent) {
		// Com o vídeo em foco, as setas avançam e voltam o próprio vídeo.
		if (e.target instanceof HTMLVideoElement) return;
		if (e.key === 'ArrowLeft') {
			e.preventDefault();
			ir('anterior');
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			ir('proximo');
		} else if (e.key === 'Home' && total > 1) {
			e.preventDefault();
			abrirNa(0);
		} else if (e.key === 'End' && total > 1) {
			e.preventDefault();
			abrirNa(total - 1);
		}
	}

	function clicarNoFundo(e: MouseEvent) {
		if (e.target === e.currentTarget) abertoId = null;
	}

	function descricao(m: MidiaApi): string {
		if (m.tipo === 'video')
			return m.enviadoPorNome ? `Vídeo enviado por ${m.enviadoPorNome}` : 'Vídeo do evento';
		return m.enviadoPorNome ? `Foto enviada por ${m.enviadoPorNome}` : 'Foto do evento';
	}
</script>

<dialog
	bind:this={dialogo}
	class="visualizador"
	aria-label={atual?.tipo === 'video' ? 'Vídeo em tela cheia' : 'Foto em tela cheia'}
	onclose={() => (abertoId = null)}
	onkeydown={teclar}
>
	{#if atual}
		<div class="topo">
			{#if total > 1}
				<span class="contador" aria-live="polite">{posicao + 1} de {total}</span>
			{:else}
				<span></span>
			{/if}
			<button type="button" class="pilula" onclick={() => (abertoId = null)}>
				<Icone nome="fechar" tamanho={18} />
				Fechar
			</button>
		</div>

		{#key atual.id}
			{#if atual.tipo === 'foto'}
				<div class="palco foto" role="presentation" use:deslize={ir} onclick={clicarNoFundo}>
					{#if atual.urls.grande}
						<img
							class="midia"
							src={urlDaApi(atual.urls.grande)}
							alt={descricao(atual)}
							draggable="false"
							onerror={aoFalhar}
						/>
					{/if}
				</div>
			{:else}
				<div class="palco" role="presentation" onclick={clicarNoFundo}>
					{#if atual.urls.video}
						<!-- Vídeo do grupo, gravado no celular: não há legenda para oferecer. -->
						<!-- svelte-ignore a11y_media_has_caption -->
						<video
							class="midia video"
							src={urlDaApi(atual.urls.video)}
							poster={atual.urls.capa ? urlDaApi(atual.urls.capa) : undefined}
							controls
							playsinline
							preload="metadata"
							aria-label={descricao(atual)}
							onerror={aoFalhar}
						></video>
					{/if}
				</div>
			{/if}
		{/key}

		{#if total > 1}
			<button
				type="button"
				class="seta anterior"
				aria-label="Anterior"
				disabled={posicao === 0}
				onclick={() => ir('anterior')}
			>
				<Icone nome="chevron_esquerda" tamanho={22} />
			</button>
			<button
				type="button"
				class="seta proxima"
				aria-label="Próxima"
				disabled={posicao === total - 1}
				onclick={() => ir('proximo')}
			>
				<Icone nome="chevron_direita" tamanho={22} />
			</button>
		{/if}

		<div class="rodape">
			<span class="autor">
				{#if atual.enviadoPorNome}Enviado por {atual.enviadoPorNome}{/if}
			</span>
			<div class="acoes">
				{#if enderecoPrincipal}
					<!-- A API responde como anexo: o navegador baixa e a tela continua aqui. Sem o
					     roteador do app, que tentaria abrir o link como página quando a API está na
					     mesma origem (desenvolvimento). -->
					<a class="pilula" href={urlDaApi(`${enderecoPrincipal}&baixar=1`)} data-sveltekit-reload>
						<Icone nome="baixar" tamanho={18} />
						Baixar
					</a>
				{/if}
				{#if atual.podeRemover}
					<button type="button" class="pilula perigo" onclick={() => atual && aoRemover(atual)}>
						<Icone nome="lixeira" tamanho={18} />
						Remover
					</button>
				{/if}
			</div>
		</div>
	{/if}
</dialog>

<style>
	/* Tela cheia, fundo preto, como a galeria do Hall: a foto ou o vídeo inteiro, sem moldura. */
	.visualizador {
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

	.visualizador[open] {
		display: flex;
		flex-direction: column;
		animation: abrir-visualizador 180ms var(--ease-saida) both;
	}

	.visualizador::backdrop {
		background: #000;
	}

	.topo,
	.rodape {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
	}

	.topo {
		padding-top: max(var(--esp-3), env(safe-area-inset-top));
	}

	.rodape {
		flex-wrap: wrap;
		padding-bottom: max(var(--esp-3), env(safe-area-inset-bottom));
	}

	.contador,
	.autor {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: #cbb5b8;
		font-variant-numeric: tabular-nums;
	}

	.autor {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
		margin-left: auto;
	}

	.pilula {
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
		text-decoration: none;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida);
	}

	.pilula.perigo {
		border-color: rgba(239, 90, 102, 0.55);
		color: #ffc2c7;
	}

	@media (hover: hover) {
		.pilula:hover {
			background: rgba(255, 255, 255, 0.16);
			border-color: rgba(255, 255, 255, 0.42);
		}

		.pilula.perigo:hover {
			background: rgba(239, 90, 102, 0.18);
			border-color: rgba(239, 90, 102, 0.85);
		}
	}

	.pilula:active {
		transform: scale(0.96);
	}

	.palco {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0 var(--esp-2);
	}

	.palco.foto {
		touch-action: pan-y pinch-zoom;
	}

	.midia {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		user-select: none;
		animation: surgir-midia 160ms var(--ease-saida) both;
	}

	.video {
		width: 100%;
		height: 100%;
		background: #000;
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
		border: 1px solid rgba(255, 255, 255, 0.25);
		border-radius: 50%;
		background: rgba(20, 8, 11, 0.72);
		color: #f4eeee;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida);
	}

	@media (hover: hover) {
		.seta:not(:disabled):hover {
			background: rgba(48, 18, 24, 0.92);
			border-color: rgba(255, 255, 255, 0.5);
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

	.pilula:focus-visible,
	.seta:focus-visible,
	.video:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	@keyframes abrir-visualizador {
		from {
			opacity: 0;
			transform: scale(0.98);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes surgir-midia {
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
		.visualizador[open],
		.midia {
			animation: none;
		}
	}
</style>
