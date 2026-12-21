<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ASSETS_TEMA_STAR_WARS } from '$shared/hall/visual';

	let {
		placa = undefined,
		seloTema = null,
		fundoStarWars = false,
		alto = false,
		interativo = false,
		children
	}: {
		/** O texto da placa de latão (o ano). */
		placa?: string;
		/** Nome do tema próprio do ano (exibido discretamente ao lado da placa quando fixo). */
		seloTema?: string | null;
		/** Ativa fundo galáctico e brasão da Resistência restritos ao nicho deste ano. */
		fundoStarWars?: boolean;
		/** A versão alta, do detalhe (`EstanteDetalhe.dc.html`). */
		alto?: boolean;
		/** Ativa o holofote suave no vidro acompanhando o cursor (desktop). */
		interativo?: boolean;
		children: Snippet;
	} = $props();

	let holofoteEl = $state<HTMLElement | null>(null);

	function rastrearHolofote(no: HTMLElement, ativo: boolean) {
		let ligado = ativo;
		let raf = 0;
		let pendenteX: number | null = null;

		function atualizar() {
			raf = 0;
			if (!ligado || !holofoteEl || pendenteX === null) return;
			const rect = no.getBoundingClientRect();
			const x = Math.max(0, Math.min(rect.width, pendenteX - rect.left));
			holofoteEl.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
			holofoteEl.style.opacity = '1';
		}

		function aoMover(e: PointerEvent) {
			if (!ligado || e.pointerType === 'touch') return;
			pendenteX = e.clientX;
			if (!raf) raf = requestAnimationFrame(atualizar);
		}

		function aoSair() {
			if (raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
			pendenteX = null;
			if (holofoteEl) holofoteEl.style.opacity = '0';
		}

		no.addEventListener('pointermove', aoMover, { passive: true });
		no.addEventListener('pointerleave', aoSair, { passive: true });
		no.addEventListener('pointercancel', aoSair, { passive: true });

		return {
			update(novo: boolean) {
				ligado = novo;
				if (!ligado) aoSair();
			},
			destroy() {
				if (raf) cancelAnimationFrame(raf);
				no.removeEventListener('pointermove', aoMover);
				no.removeEventListener('pointerleave', aoSair);
				no.removeEventListener('pointercancel', aoSair);
			}
		};
	}

	// Quatro partículas suaves de poeira no ar, espalhadas pela largura do nicho.
	const POEIRA = [
		{ x: '18%', y: '64%', duracao: 7.4, atraso: 1.2 },
		{ x: '40%', y: '69%', duracao: 8.4, atraso: 3.1 },
		{ x: '63%', y: '62%', duracao: 7, atraso: 2.2 },
		{ x: '82%', y: '67%', duracao: 7.8, atraso: 4.3 }
	];
</script>

<!-- O nicho em perspectiva: fundo, teto, piso e as duas laterais. As laterais ficam na frente
     do palco, então o que rola para o lado passa por trás delas. `--nicho-atraso`, vindo de
     quem usa, desencontra as luzes de uma prateleira para a outra. -->
<div class="nicho" class:alto class:star-wars={fundoStarWars} use:rastrearHolofote={interativo}>
	<span class="face fundo" aria-hidden="true">
		{#if fundoStarWars}
			<img
				class="fundo-tematico-nicho"
				src={ASSETS_TEMA_STAR_WARS.fundo}
				alt=""
				decoding="async"
			/>
		{/if}
	</span>
	{#if fundoStarWars && !alto}
		<img
			class="selo-galatico-nicho"
			src={ASSETS_TEMA_STAR_WARS.brasao}
			alt=""
			width="28"
			height="28"
			aria-hidden="true"
			decoding="async"
		/>
	{/if}
	<span class="face teto" aria-hidden="true"></span>
	<span class="face piso" aria-hidden="true"></span>
	{#if !alto}
		<span class="clarao" aria-hidden="true"></span>
		<span class="lavagem" aria-hidden="true"></span>
	{/if}
	{#each POEIRA as m, i (i)}
		<span
			class="poeira"
			aria-hidden="true"
			style:left={m.x}
			style:top={m.y}
			style:animation-duration="{m.duracao}s"
			style:animation-delay="{m.atraso}s"
		></span>
	{/each}
	<div class="palco">
		{@render children()}
	</div>
	<span class="face parede-e" aria-hidden="true"></span>
	<span class="face parede-d" aria-hidden="true"></span>
	{#if !alto}
		<span class="led" aria-hidden="true"></span>
	{/if}
	<span class="vidro" aria-hidden="true">
		<span class="faixa-vidro"></span>
		{#if interativo}
			<span bind:this={holofoteEl} class="holofote-cursor"></span>
		{/if}
	</span>
	{#if placa}
		<div class="barra-placa">
			<span class="placa">{placa}</span>
			{#if seloTema}
				<span class="selo-tema-placa">{seloTema}</span>
			{/if}
		</div>
	{/if}
</div>

<style>
	.nicho {
		/* Largura das laterais, altura do teto, onde começa o piso e a altura do desenho. */
		--parede: 28px;
		--teto: 18px;
		--piso: 124px;
		--altura: 164px;
		--atraso: var(--nicho-atraso, 0s);
		position: relative;
		height: calc(var(--altura) + 18px);
		isolation: isolate;
	}

	.nicho.alto {
		--parede: 40px;
		--teto: 24px;
		--piso: 224px;
		--altura: 280px;
	}

	@media (max-width: 440px) {
		.nicho {
			--parede: 20px;
		}

		.nicho.alto {
			--parede: 24px;
		}
	}

	.face,
	.clarao,
	.lavagem,
	.led,
	.poeira,
	.vidro {
		position: absolute;
		pointer-events: none;
	}

	.fundo {
		left: var(--parede);
		right: var(--parede);
		top: var(--teto);
		height: calc(var(--piso) - var(--teto));
		overflow: hidden;
		background: linear-gradient(180deg, var(--hall-fundo-2, #341419), var(--hall-fundo-1, #1d0b0e));
		box-shadow: inset 0 -1px 0 rgba(0, 0, 0, 0.72);
	}

	.fundo-tematico-nicho {
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0.84;
		display: block;
		user-select: none;
	}

	.selo-galatico-nicho {
		position: absolute;
		top: calc(var(--teto) + 6px);
		right: calc(var(--parede) + 8px);
		z-index: 2;
		width: 28px;
		height: 28px;
		object-fit: contain;
		opacity: 0.92;
		pointer-events: none;
		filter: drop-shadow(0 0 8px rgba(255, 46, 76, 0.72))
			drop-shadow(0 0 12px rgba(var(--hall-acento-rgb, 255, 51, 75), 0.35));
	}

	.teto {
		left: 0;
		right: 0;
		top: 0;
		height: var(--teto);
		background: color-mix(in srgb, var(--hall-fundo-1, #0b0405) 84%, #000000);
		clip-path: polygon(0 0, 100% 0, calc(100% - var(--parede)) 100%, var(--parede) 100%);
	}

	.piso {
		left: 0;
		right: 0;
		top: var(--piso);
		height: calc(var(--altura) - var(--piso));
		background: linear-gradient(
			180deg,
			var(--hall-fundo-1, #26100f),
			color-mix(in srgb, var(--hall-fundo-2, #4a2229) 82%, var(--hall-ouro, #f2c14e) 10%)
		);
		clip-path: polygon(var(--parede) 0, calc(100% - var(--parede)) 0, 100% 100%, 0 100%);
	}

	.parede-e,
	.parede-d {
		top: 0;
		width: var(--parede);
		height: var(--altura);
		z-index: 3;
	}

	.parede-e {
		left: 0;
		background: linear-gradient(
			90deg,
			color-mix(in srgb, var(--hall-fundo-1, #0c0405) 85%, #000000),
			var(--hall-fundo-2, #220e12)
		);
		clip-path: polygon(0 0, 100% var(--teto), 100% var(--piso), 0 100%);
	}

	.parede-d {
		right: 0;
		background: linear-gradient(
			270deg,
			color-mix(in srgb, var(--hall-fundo-1, #0c0405) 85%, #000000),
			var(--hall-fundo-2, #220e12)
		);
		clip-path: polygon(0 var(--teto), 100% 0, 100% 100%, 0 var(--piso));
	}

	/* A luz: a fita de LED acende piscando, e o fundo clareia logo depois. */
	.clarao {
		left: var(--parede);
		right: var(--parede);
		top: var(--teto);
		height: calc(var(--piso) - var(--teto));
		background: radial-gradient(
			ellipse 70% 90% at 50% 0%,
			rgba(var(--hall-luz-rgb, 255, 206, 130), calc(0.28 * var(--hall-holofotes, 1))),
			rgba(var(--hall-luz-rgb, 255, 206, 130), 0) 70%
		);
		animation: clarear 0.55s var(--hall-ease, var(--ease-saida)) calc(0.18s + var(--atraso)) both;
	}

	.lavagem {
		left: 0;
		right: 0;
		top: 3px;
		height: calc(var(--altura) - 4px);
		background: linear-gradient(
			to bottom,
			rgba(var(--hall-luz-rgb, 255, 224, 160), calc(0.16 * var(--hall-holofotes, 1))),
			rgba(var(--hall-luz-rgb, 255, 224, 160), 0) 75%
		);
		clip-path: polygon(4% 0, 96% 0, 100% 100%, 0 100%);
		animation: clarear 0.55s var(--hall-ease, var(--ease-saida)) calc(0.18s + var(--atraso)) both;
	}

	.led {
		left: 8px;
		right: 8px;
		top: 1px;
		height: 3px;
		border-radius: 2px;
		background: var(--hall-brilho, #fff1b8);
		box-shadow: 0 0 calc(10px * var(--hall-bloom, 1)) calc(3px * var(--hall-bloom, 1))
			rgba(var(--hall-luz-rgb, 255, 214, 140), 0.72);
		z-index: 4;
		animation: ligar 0.85s linear calc(0.08s + var(--atraso)) both;
	}

	.poeira {
		width: 3px;
		height: 3px;
		border-radius: 50%;
		background: var(--hall-brilho, #fff1b8);
		opacity: 0;
		z-index: 2;
		animation-name: poeira;
		animation-timing-function: linear;
		animation-iteration-count: infinite;
	}

	.palco {
		position: absolute;
		left: 0;
		right: 0;
		top: 0;
		height: var(--altura);
		z-index: 2;
	}

	/* O vidro: um reflexo parado e uma faixa de luz que atravessa de tempos em tempos. */
	.vidro {
		left: 0;
		top: 0;
		width: 100%;
		height: var(--altura);
		overflow: hidden;
		z-index: 4;
		background: linear-gradient(160deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0) 38%);
	}

	.faixa-vidro {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: 22%;
		background: linear-gradient(
			90deg,
			rgba(255, 255, 255, 0),
			rgba(255, 255, 255, 0.09),
			rgba(255, 255, 255, 0)
		);
		transform: translateX(-130%) skewX(-24deg);
		animation: vidro 8s ease-in-out calc(2.5s + var(--atraso) * 6) infinite;
	}

	.holofote-cursor {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: 210px;
		margin-left: -105px;
		opacity: 0;
		background: radial-gradient(
			ellipse 58% 76% at 50% 18%,
			rgba(var(--hall-luz-rgb, 255, 234, 172), calc(0.24 * var(--hall-reflexo, 1))),
			rgba(var(--hall-ouro-rgb, 242, 193, 78), calc(0.08 * var(--hall-reflexo, 1))) 54%,
			transparent 80%
		);
		transition: opacity 200ms var(--ease-saida);
		pointer-events: none;
	}

	.barra-placa {
		position: absolute;
		left: -8px;
		right: -8px;
		bottom: 0;
		height: 18px;
		z-index: 5;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		background: linear-gradient(180deg, var(--hall-fundo-2, #4a2229), var(--hall-fundo-1, #2a1116));
		border-top: 1px solid var(--hall-ouro-escuro, #6b3a1c);
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.5);
	}

	.selo-tema-placa {
		height: 14px;
		padding: 0 7px;
		display: inline-flex;
		align-items: center;
		border-radius: 999px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.38);
		background: rgba(var(--hall-fundo-1-rgb, 14, 5, 7), 0.78);
		color: var(--hall-brilho, #fff1b8);
		font-size: 9.5px;
		font-weight: 700;
		letter-spacing: 0.04em;
		line-height: 1;
		white-space: nowrap;
	}

	.placa {
		height: 15px;
		padding: 0 11px;
		display: flex;
		align-items: center;
		border-radius: 3px;
		background: linear-gradient(
			135deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 40%,
			var(--hall-ouro-medio, #c8902a)
		);
		box-shadow: inset 0 -1px 0 var(--hall-ouro-escuro, #7a4f10);
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: 12px;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		color: #241404;
	}

	@keyframes ligar {
		0%,
		8% {
			opacity: 0;
		}
		10% {
			opacity: 1;
		}
		14% {
			opacity: 0.15;
		}
		19% {
			opacity: 1;
		}
		24% {
			opacity: 0.35;
		}
		30%,
		100% {
			opacity: 1;
		}
	}

	@keyframes clarear {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@keyframes vidro {
		0%,
		70% {
			transform: translateX(-130%) skewX(-24deg);
		}
		100% {
			transform: translateX(420%) skewX(-24deg);
		}
	}

	@keyframes poeira {
		0% {
			opacity: 0;
			transform: translate(0, 0);
		}
		25% {
			opacity: 0.75;
		}
		100% {
			opacity: 0;
			transform: translate(16px, -70px);
		}
	}

	/* Movimento reduzido: tudo parado no estado final (luz acesa, sem poeira nem reflexo). */
	:global(.calmo) .nicho *,
	:global(.calmo) .nicho {
		animation: none !important;
	}

	@media (prefers-reduced-motion: reduce) {
		.nicho * {
			animation: none !important;
		}
	}
</style>
