<!--
	Aviso de conquista: a águia com a estrela, uma vez, por alguns segundos.
	Montado no layout, como o Toaster. A região fica sempre no DOM para o
	leitor de tela anunciar o que entra nela; vazia, não bloqueia toques.
-->
<script lang="ts">
	import { ARTE } from '$ui/arte';
	import { conquista } from './estado.svelte';
	import { CONQUISTAS } from './regras';

	const DURACAO_MS = 6000;
	let pausado = $state(false);

	$effect(() => {
		if (!conquista.atual || pausado) return;
		const temporizador = setTimeout(() => conquista.fechar(), DURACAO_MS);
		return () => clearTimeout(temporizador);
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && conquista.atual) {
			conquista.fechar();
		}
	}}
/>

<div class="conquistas" role="status" aria-live="polite">
	{#if conquista.atual}
		{@const c = CONQUISTAS[conquista.atual]}
		{#key conquista.atual}
			<div
				class="conquista pop"
				role="group"
				aria-label="Conquista"
				onmouseenter={() => (pausado = true)}
				onmouseleave={() => (pausado = false)}
				onfocusin={() => (pausado = true)}
				onfocusout={() => (pausado = false)}
			>
				<img
					class="aguia"
					src={ARTE.estrela.src}
					alt=""
					width={ARTE.estrela.largura}
					height={ARTE.estrela.altura}
					decoding="async"
				/>
				<div class="texto">
					<span class="rotulo">Conquista</span>
					<strong class="titulo">{c.titulo}</strong>
					<p>{c.texto}</p>
				</div>
				<button
					type="button"
					class="fechar"
					aria-label="Fechar conquista"
					onclick={() => conquista.fechar()}
				>
					<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
						<path
							d="M4.5 4.5l7 7M11.5 4.5l-7 7"
							fill="none"
							stroke="currentColor"
							stroke-width="1.7"
							stroke-linecap="round"
						/>
					</svg>
				</button>
			</div>
		{/key}
	{/if}
</div>

<style>
	/* Abaixo da barra do topo, longe dos toasts (que ficam embaixo). */
	.conquistas {
		position: fixed;
		top: calc(env(safe-area-inset-top, 0px) + 64px);
		left: var(--esp-4);
		right: var(--esp-4);
		z-index: 85;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}

	.conquista {
		pointer-events: auto;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--esp-3);
		width: 100%;
		max-width: 420px;
		padding: var(--esp-3) var(--esp-2) var(--esp-3) var(--esp-3);
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie-elevada);
		box-shadow: var(--realce-cartao), var(--sombra-3);
		color: var(--cor-texto);
	}

	/* A águia pousa no cartão. */
	.aguia {
		display: block;
		animation: pousar 600ms var(--ease-saida) both;
	}

	@keyframes pousar {
		from {
			opacity: 0;
			transform: translateY(-12px) scale(1.06);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	.texto {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.rotulo {
		font-size: var(--texto-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--cor-marca);
	}

	.titulo {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg);
		font-weight: 800;
		line-height: 1.2;
		letter-spacing: -0.02em;
	}

	p {
		font-size: var(--texto-sm);
		line-height: 1.4;
		color: var(--cor-texto-2);
		text-wrap: pretty;
	}

	.fechar {
		align-self: start;
		display: inline-grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: var(--raio-sm);
		background: transparent;
		color: var(--cor-texto-3);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao);
	}

	@media (hover: hover) and (pointer: fine) {
		.fechar:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}

	@media (min-width: 960px) {
		.conquistas {
			left: auto;
			right: var(--esp-5);
			width: 360px;
		}
	}

	/* Movimento reduzido: sem pop e sem pouso; o cartão só esmaece. */
	@media (prefers-reduced-motion: reduce) {
		.conquista {
			transition: opacity 200ms ease;

			@starting-style {
				opacity: 0;
			}
		}

		.aguia {
			animation: none;
		}
	}
</style>
