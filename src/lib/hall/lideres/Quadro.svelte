<script lang="ts">
	import FotoCheia from '$ui/FotoCheia.svelte';
	import { textoDoPeriodo } from '$shared/hall/lideres';
	import type { LiderApi } from '$shared/hall/tipos';
	import { inclinacao3d } from '../efeitos';

	/**
	 * Um retrato na parede: moldura dourada, luminária em cima e placa de latão embaixo. Apagado,
	 * fica na penumbra; `aceso`, a luminária liga, a penumbra sai e um brilho corre pela placa.
	 * Com `aoAbrir` é um botão; sem, é só o quadro, sem placa, para quem escreve o nome ao lado.
	 *
	 * Só opacidade e transform se movem. A inclinação é do mouse.
	 */
	let {
		lider,
		aceso = false,
		grande = false,
		calmo = false,
		atraso = 0,
		comPeriodo = true,
		inclinacao = 9,
		imediata = false,
		aoAbrir = undefined
	}: {
		lider: LiderApi;
		aceso?: boolean;
		grande?: boolean;
		calmo?: boolean;
		/** Quanto esperar para acender, em ms. */
		atraso?: number;
		/** Na linha do tempo, o período já está no marco e a placa leva só o nome. */
		comPeriodo?: boolean;
		inclinacao?: number;
		/** A foto baixa já, sem esperar chegar perto da tela. */
		imediata?: boolean;
		aoAbrir?: (origem: HTMLElement) => void;
	} = $props();
</script>

<!-- Só é clicável quando é um botão. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<svelte:element
	this={aoAbrir ? 'button' : 'div'}
	type={aoAbrir ? 'button' : undefined}
	class="quadro"
	class:aceso
	class:grande
	class:calmo
	style:--atraso="{atraso}ms"
	use:inclinacao3d={{ maxGrausX: inclinacao * 0.7, maxGrausY: inclinacao, desativado: calmo }}
	onclick={aoAbrir && ((e: MouseEvent) => aoAbrir(e.currentTarget as HTMLElement))}
>
	<span class="luminaria" aria-hidden="true"></span>
	<span class="moldura" data-moldura>
		<span class="tela"><FotoCheia src={lider.fotoUrl} nome={lider.nome} {imediata} /></span>
		<span class="vidro" aria-hidden="true"></span>
		<span class="penumbra" aria-hidden="true"></span>
		<span class="facho" aria-hidden="true"></span>
	</span>
	{#if aoAbrir}
		<span class="placa">
			<span class="nome">{lider.nome}</span>
			{#if comPeriodo}
				{#each lider.periodos as p, i (i)}
					<span class="periodo">{textoDoPeriodo(p)}</span>
				{/each}
			{/if}
		</span>
	{/if}
</svelte:element>

<style>
	.quadro {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 100%;
		max-width: 148px;
		margin: 0;
		padding: 18px 0 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
	}

	button.quadro {
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}

	.quadro.grande {
		max-width: 216px;
		padding-top: 24px;
	}

	.quadro:focus-visible {
		outline: 3px solid var(--hall-ouro, #f2c14e);
		outline-offset: 6px;
		border-radius: 6px;
	}

	/* --- A luminária ---------------------------------------------------------- */

	.luminaria {
		position: absolute;
		z-index: 3;
		top: 4px;
		width: 46%;
		height: 7px;
		border-radius: 5px 5px 2px 2px;
		background: linear-gradient(
			180deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 38%,
			var(--hall-ouro-escuro, #7a4f10)
		);
	}

	/* A haste que prende a luminária à moldura. */
	.luminaria::before {
		content: '';
		position: absolute;
		left: calc(50% - 2px);
		top: 6px;
		width: 4px;
		height: 9px;
		background: var(--hall-ouro-escuro, #7a4f10);
	}

	/* A lâmpada. */
	.luminaria::after {
		content: '';
		position: absolute;
		left: 6%;
		right: 6%;
		bottom: -2px;
		height: 3px;
		border-radius: 2px;
		background: var(--hall-luz, #fff3cf);
		opacity: 0;
	}

	.facho {
		position: absolute;
		inset: 0 0 16%;
		background: radial-gradient(
			ellipse 64% 100% at 50% 0,
			rgba(var(--hall-luz-rgb, 255, 233, 184), 0.62),
			rgba(var(--hall-luz-rgb, 255, 233, 184), 0.2) 36%,
			rgba(var(--hall-luz-rgb, 255, 233, 184), 0) 72%
		);
		opacity: 0;
		pointer-events: none;
	}

	/* --- A moldura ------------------------------------------------------------ */

	.moldura {
		position: relative;
		display: block;
		width: 100%;
		padding: 7px;
		border-radius: 3px;
		background: linear-gradient(
			145deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 18%,
			var(--hall-ouro-escuro, #7a4f10) 46%,
			var(--hall-ouro, #f2c14e) 74%,
			var(--hall-ouro-medio, #c8902a)
		);
		box-shadow:
			inset 0 0 0 1px rgb(255 255 255 / 0.22),
			0 14px 22px rgb(0 0 0 / 0.55);
		transform: perspective(var(--hall-perspectiva, 900px)) rotateX(var(--tilt-rx, 0deg))
			rotateY(var(--tilt-ry, 0deg)) scale(var(--tilt-escala, 1));
		transition: transform var(--tilt-dur, 200ms) var(--ease-saida);
	}

	.grande .moldura {
		padding: 10px;
	}

	.tela {
		position: relative;
		display: block;
		aspect-ratio: 4 / 5;
		border-radius: 1px;
		background: radial-gradient(
			circle at 50% 32%,
			var(--hall-cortina, #7d1824),
			var(--hall-cortina-escura, #3a0b11) 78%
		);
		box-shadow:
			0 0 0 2px var(--hall-fundo-1, #14070a),
			0 0 0 3px var(--hall-ouro-medio, #c8902a);
		color: var(--hall-ouro, #f2c14e);
	}

	.vidro,
	.penumbra {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
	}

	.vidro {
		background:
			radial-gradient(
				circle at var(--brilho-x, 24%) var(--brilho-y, 6%),
				rgb(255 255 255 / 0.3),
				transparent 44%
			),
			linear-gradient(116deg, rgb(255 255 255 / 0.08) 26%, transparent 26.6%);
		opacity: 0;
	}

	.penumbra {
		background: color-mix(in srgb, var(--hall-fundo-1, #14070a) 60%, #000);
		opacity: 0.8;
	}

	/* --- A placa --------------------------------------------------------------- */

	.placa {
		position: relative;
		z-index: 3;
		display: grid;
		gap: 1px;
		min-width: 78%;
		max-width: 100%;
		margin-top: 9px;
		padding: 5px 15px 6px;
		overflow: hidden;
		border-radius: 3px;
		background:
			radial-gradient(circle at 6px 50%, #241404 1.4px, transparent 1.9px),
			radial-gradient(circle at calc(100% - 6px) 50%, #241404 1.4px, transparent 1.9px),
			linear-gradient(
				135deg,
				var(--hall-brilho, #fff1b8),
				var(--hall-ouro, #f2c14e) 44%,
				var(--hall-ouro-medio, #c8902a)
			);
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.5),
			0 4px 8px rgb(0 0 0 / 0.42);
		color: #241404;
		text-align: center;
		opacity: 0.34;
	}

	/* O brilho que corre pelo latão quando a luz acende. */
	.placa::after {
		content: '';
		position: absolute;
		inset: 0 auto 0 0;
		width: 46%;
		background: linear-gradient(100deg, transparent, rgb(255 255 255 / 0.75), transparent);
		transform: translateX(-130%);
	}

	.nome {
		font-family: var(--fonte-titulo);
		font-size: 0.8125rem;
		font-weight: 700;
		letter-spacing: -0.01em;
		line-height: 1.18;
		overflow-wrap: anywhere;
	}

	.grande .nome {
		font-size: 1rem;
	}

	.periodo {
		font-size: 0.6875rem;
		font-weight: 600;
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
	}

	.grande .periodo {
		font-size: 0.75rem;
	}

	/* --- Acender ---------------------------------------------------------------- */

	.aceso .luminaria::after {
		animation: ligar 620ms linear var(--atraso) both;
	}

	.aceso .facho {
		--ate: calc(0.55 + var(--hall-holofotes, 0.85) * 0.4);
		animation: ligar 620ms linear var(--atraso) both;
	}

	.aceso .penumbra {
		opacity: 0;
		transition: opacity 640ms var(--ease-saida) calc(var(--atraso) + 120ms);
	}

	.aceso .vidro {
		opacity: 1;
		transition: opacity 400ms ease calc(var(--atraso) + 420ms);
	}

	.aceso .placa {
		opacity: 1;
		transition: opacity 420ms ease calc(var(--atraso) + 200ms);
	}

	.aceso .placa::after {
		animation: correr 900ms var(--ease-movimento) calc(var(--atraso) + 640ms) both;
	}

	/* Uma lâmpada antiga: pisca uma vez antes de firmar. */
	@keyframes ligar {
		0% {
			opacity: 0;
		}
		14% {
			opacity: calc(var(--ate, 1) * 0.8);
		}
		26% {
			opacity: calc(var(--ate, 1) * 0.2);
		}
		44%,
		100% {
			opacity: var(--ate, 1);
		}
	}

	@keyframes correr {
		to {
			transform: translateX(330%);
		}
	}

	@media (hover: hover) and (pointer: fine) {
		.quadro:hover .nome {
			text-decoration: underline;
			text-underline-offset: 3px;
			text-decoration-thickness: 1.5px;
		}
	}

	button.quadro:active .moldura {
		transform: scale(0.98);
		transition-duration: var(--dur-toque);
	}

	.calmo .placa::after {
		animation: none;
	}

	.calmo .luminaria::after,
	.calmo .facho {
		animation: none;
		opacity: var(--ate, 1);
	}

	.calmo :is(.penumbra, .vidro, .placa, .moldura) {
		transition: none;
	}
</style>
