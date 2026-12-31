<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ilhaNotificacao, META_TIPO_ILHA } from '$lib/alertas/ilha.svelte';
	import { ambienteIos } from '$lib/ios/ambiente.svelte';
	import { telaCheia } from '$lib/navegacao';
	import { tour } from '$lib/tour/estado.svelte';
	import Icone from './Icone.svelte';
	import { velocidadeDoGesto } from './velocidade';

	/**
	 * Cápsula de notificação integrada ao Dynamic Island no iPhone PWA.
	 * Em modelos com Dynamic Island, expande diretamente ao redor da pílula física
	 * mantendo todo o conteúdo abaixo de `env(safe-area-inset-top)`.
	 * Nos demais aparelhos, desliza como pílula limpa no topo seguro.
	 */

	let regiao: HTMLElement;
	let comMouse = false;
	let arrastando = false;
	let inicioY = 0;
	let deltaY = 0;
	const gesto = velocidadeDoGesto();

	const aviso = $derived(ilhaNotificacao.atual);
	const oculto = $derived(tour.ativo || telaCheia(page.url.pathname));
	const meta = $derived(aviso ? META_TIPO_ILHA[aviso.tipo] : null);
	const naIlha = $derived(ambienteIos.temDynamicIsland);

	function conferirPausa() {
		if (comMouse || arrastando || document.hidden || regiao?.matches(':focus-within')) {
			ilhaNotificacao.pausar();
		} else {
			ilhaNotificacao.retomar();
		}
	}

	function passarMouse(e: PointerEvent, emCima: boolean) {
		if (e.pointerType === 'touch') return;
		comMouse = emCima;
		conferirPausa();
	}

	$effect(() => {
		void aviso;
		conferirPausa();
	});

	onMount(() => {
		document.addEventListener('visibilitychange', conferirPausa);
		return () => document.removeEventListener('visibilitychange', conferirPausa);
	});

	function abrir() {
		const destino = aviso?.href || '/notificacoes';
		ilhaNotificacao.dispensar();
		void goto(destino);
	}

	function iniciarArraste(e: PointerEvent) {
		if (arrastando) return;
		if ((e.target as HTMLElement).closest('button.fechar')) return;
		const el = e.currentTarget as HTMLElement;
		arrastando = true;
		inicioY = e.clientY;
		deltaY = 0;
		gesto.marcar(e.clientY, performance.now());
		el.setPointerCapture(e.pointerId);
		el.style.transition = 'none';
		conferirPausa();
	}

	function moverArraste(e: PointerEvent) {
		if (!arrastando) return;
		const el = e.currentTarget as HTMLElement;
		gesto.marcar(e.clientY, performance.now());
		const bruto = e.clientY - inicioY;
		// Deslizar para cima recolhe na ilha (1:1); puxar para baixo tem resistência elástica.
		deltaY = bruto > 0 ? bruto * 0.16 : bruto;
		el.style.transform = `translateY(${deltaY}px)`;
		if (deltaY < 0) {
			el.style.opacity = String(Math.max(0.25, 1 + deltaY / 96));
		}
	}

	function finalizarArraste(e: PointerEvent) {
		if (!arrastando) return;
		const el = e.currentTarget as HTMLElement;
		arrastando = false;
		el.style.transition = '';
		const velocidade = gesto.aoSoltar(performance.now());
		const puxouParaCima = deltaY <= -32 || (deltaY < -8 && velocidade < -0.25);

		if (puxouParaCima) {
			el.style.transform = '';
			el.style.opacity = '';
			ilhaNotificacao.dispensar();
		} else {
			el.style.transform = '';
			el.style.opacity = '';
		}
		deltaY = 0;
		conferirPausa();
	}
</script>

<div
	class="ilha-camada"
	class:na-ilha={naIlha}
	role="region"
	aria-label="Notificação em destaque"
	bind:this={regiao}
	onpointerenter={(e) => passarMouse(e, true)}
	onpointerleave={(e) => passarMouse(e, false)}
	onfocusin={conferirPausa}
	onfocusout={conferirPausa}
>
	<div role="status" aria-live="polite" aria-atomic="true" class="ilha-slot">
		{#if aviso && meta && !oculto}
			{#key aviso.id}
				<div
					class="ilha-capsula"
					class:saindo={aviso.saindo}
					role="group"
					aria-label="{meta.rotulo}: {aviso.titulo}"
					style:--cor-ilha={meta.cor}
					style:--dur-barra="{aviso.duracao}ms"
					onpointerdown={iniciarArraste}
					onpointermove={moverArraste}
					onpointerup={finalizarArraste}
					onpointercancel={finalizarArraste}
				>
					<button
						type="button"
						class="ilha-corpo"
						onclick={abrir}
						aria-label="{meta.rotulo}: {aviso.titulo}{aviso.texto ? `. ${aviso.texto}` : ''}. Abrir."
					>
						<span class="ilha-icone" aria-hidden="true">
							<Icone nome={meta.icone} tamanho={18} />
							<span class="pulso"></span>
						</span>
						<span class="ilha-textos">
							<span class="ilha-meta">
								<img src="/marca-96.png" alt="" width="13" height="13" class="mini-aguia" />
								<span>Eagles · {meta.rotulo}</span>
							</span>
							<strong class="ilha-titulo">{aviso.titulo}</strong>
							{#if aviso.texto}
								<span class="ilha-desc">{aviso.texto}</span>
							{/if}
						</span>
						<span class="ilha-seta" aria-hidden="true">
							<Icone nome="chevron_direita" tamanho={16} />
						</span>
					</button>
					<button
						type="button"
						class="fechar"
						aria-label="Fechar notificação"
						onclick={() => ilhaNotificacao.dispensar()}
					>
						<Icone nome="fechar" tamanho={15} />
					</button>
					<span class="ilha-barra" aria-hidden="true"></span>
				</div>
			{/key}
		{/if}
	</div>
</div>

<style>
	.ilha-camada {
		position: fixed;
		top: calc(env(safe-area-inset-top, 0px) + 10px);
		left: calc(var(--esp-3) + env(safe-area-inset-left, 0px));
		right: calc(var(--esp-3) + env(safe-area-inset-right, 0px));
		z-index: 95;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}

	/* Em iPhones com Dynamic Island em PWA: a cápsula abraça a pílula física e expande para baixo. */
	.ilha-camada.na-ilha {
		top: max(10px, calc(env(safe-area-inset-top, 59px) - 49px));
	}

	.ilha-slot {
		width: 100%;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}

	.ilha-capsula {
		position: relative;
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: var(--esp-1);
		width: min(100%, 392px);
		padding: 10px 8px 12px 12px;
		border-radius: 26px;
		border: 1px solid rgba(255, 255, 255, 0.14);
		background: #070608;
		color: #f8f3f4;
		box-shadow:
			0 18px 44px rgba(0, 0, 0, 0.52),
			0 2px 10px rgba(0, 0, 0, 0.32),
			inset 0 1px 0 rgba(255, 255, 255, 0.12);
		overflow: hidden;
		touch-action: pan-x;
		transform-origin: 50% 18px;
		opacity: 1;
		transform: translateY(0) scale(1);
		transition:
			opacity 240ms var(--ease-saida),
			transform 380ms cubic-bezier(0.22, 1.12, 0.36, 1);

		@starting-style {
			opacity: 0;
			transform: translateY(-10px) scale(0.86);
		}
	}

	/* Na Dynamic Island física: todo o conteúdo fica abaixo da câmera (y >= 59px). */
	.na-ilha .ilha-capsula {
		padding-top: calc(env(safe-area-inset-top, 59px) - 6px);
		border-radius: 30px;

		@starting-style {
			opacity: 0.25;
			transform: translateY(0) scale(0.46, 0.34);
		}
	}

	.ilha-capsula.saindo {
		opacity: 0;
		transform: translateY(-14px) scale(0.88);
		transition:
			opacity 200ms var(--ease-saida),
			transform 240ms var(--ease-saida);
	}

	.na-ilha .ilha-capsula.saindo {
		opacity: 0;
		transform: translateY(0) scale(0.42, 0.32);
	}

	.ilha-corpo {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		padding: 2px 4px;
		border: 0;
		border-radius: 18px;
		background: transparent;
		color: inherit;
		text-align: left;
		cursor: pointer;
	}

	.ilha-corpo:active {
		transform: scale(0.985);
	}

	.ilha-icone {
		position: relative;
		flex: none;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: color-mix(in srgb, var(--cor-ilha, #ef5a66) 22%, #1a0f12);
		border: 1px solid color-mix(in srgb, var(--cor-ilha, #ef5a66) 45%, transparent);
		color: var(--cor-ilha, #ef5a66);
	}

	.pulso {
		position: absolute;
		top: 2px;
		right: 2px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--cor-ilha, #ef5a66);
		box-shadow: 0 0 0 2px #070608;
	}

	.ilha-textos {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}

	.ilha-meta {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.02em;
		color: #cbb5b8;
	}

	.mini-aguia {
		width: 13px;
		height: 13px;
		border-radius: 3px;
		object-fit: cover;
		flex: none;
	}

	.ilha-titulo {
		font-family: var(--fonte-titulo);
		font-size: 0.9375rem;
		font-weight: 700;
		line-height: 1.2;
		color: #ffffff;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.ilha-desc {
		font-size: 0.8125rem;
		line-height: 1.3;
		color: #d7c7ca;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.ilha-seta {
		flex: none;
		color: #9e878b;
		display: grid;
		place-items: center;
	}

	.fechar {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border: 0;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.07);
		color: #cbb5b8;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.fechar:active {
		transform: scale(0.92);
	}

	@media (hover: hover) and (pointer: fine) {
		.fechar:hover {
			background: rgba(255, 255, 255, 0.16);
			color: #ffffff;
		}
	}

	.ilha-barra {
		position: absolute;
		left: 20px;
		right: 20px;
		bottom: 4px;
		height: 2px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--cor-ilha, #ef5a66) 72%, #ffffff);
		opacity: 0.65;
		transform-origin: left center;
		animation: esgotar-ilha var(--dur-barra, 5400ms) linear both;
	}

	.ilha-capsula:hover .ilha-barra,
	.ilha-capsula:focus-within .ilha-barra {
		animation-play-state: paused;
	}

	@keyframes esgotar-ilha {
		from {
			transform: scaleX(1);
		}
		to {
			transform: scaleX(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ilha-capsula,
		.na-ilha .ilha-capsula,
		.ilha-capsula.saindo,
		.na-ilha .ilha-capsula.saindo {
			transform: none;
			transition: opacity 150ms ease;

			@starting-style {
				opacity: 0;
				transform: none;
			}
		}

		.ilha-barra {
			animation: none;
		}
	}
</style>
