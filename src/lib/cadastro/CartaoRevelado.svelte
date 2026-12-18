<script lang="ts">
	import { onMount } from 'svelte';
	import BrasaoAguia from '$lib/arena/BrasaoAguia.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import CartaoEagles from './CartaoEagles.svelte';
	import type { Ficha } from './estado';

	/**
	 * O momento do fim do cadastro: o cartão chega de costas (verso com o
	 * brasão), vira, um brilho passa uma vez, as barras enchem, penas caem por
	 * trás e a águia pousa no canto com as estrelas. Tudo uma vez só; nada em loop.
	 *
	 * Com mouse, o cartão inclina um pouco seguindo o ponteiro (só `transform`,
	 * escrito direto no elemento a cada quadro, sem estado reativo).
	 * Movimento reduzido: o cartão já aparece de frente e a águia já pousada, sem
	 * feixe, brilho, penas nem inclinação.
	 */
	let { ficha, menor }: { ficha: Ficha; menor: boolean } = $props();

	/** Penas: posição final (x, px), atraso, giro, escala, duração. Fixas: a cena é sempre a mesma. */
	const PENAS = [
		{ x: -210, d: 380, r: -30, s: 0.9, t: 2100, clara: false },
		{ x: -150, d: 520, r: 40, s: 0.7, t: 2300, clara: true },
		{ x: -95, d: 430, r: -70, s: 1, t: 1900, clara: false },
		{ x: -40, d: 650, r: 20, s: 0.6, t: 2400, clara: true },
		{ x: 30, d: 470, r: -15, s: 0.85, t: 2000, clara: false },
		{ x: 85, d: 600, r: 65, s: 0.7, t: 2250, clara: true },
		{ x: 140, d: 400, r: -45, s: 1, t: 2050, clara: false },
		{ x: 200, d: 560, r: 25, s: 0.75, t: 2350, clara: false },
		{ x: -250, d: 700, r: 80, s: 0.6, t: 2500, clara: true },
		{ x: 250, d: 720, r: -60, s: 0.65, t: 2450, clara: true },
		{ x: -120, d: 820, r: 10, s: 0.55, t: 2600, clara: false },
		{ x: 110, d: 860, r: -25, s: 0.55, t: 2650, clara: true }
	];

	let palco: HTMLElement | undefined = $state();
	let inclinacao: HTMLElement | undefined = $state();
	let quadro = 0;

	// A inclinação é enfeite: só com mouse de verdade e sem movimento reduzido.
	onMount(() => {
		const podeInclinar =
			window.matchMedia('(hover: hover) and (pointer: fine)').matches && !movimentoReduzido();
		if (!podeInclinar || !palco) return;
		palco.addEventListener('pointermove', inclinar);
		palco.addEventListener('pointerleave', soltar);
		return () => {
			palco?.removeEventListener('pointermove', inclinar);
			palco?.removeEventListener('pointerleave', soltar);
			cancelAnimationFrame(quadro);
		};
	});

	function inclinar(e: PointerEvent) {
		if (!palco || !inclinacao) return;
		const caixa = palco.getBoundingClientRect();
		const x = (e.clientX - caixa.left) / caixa.width - 0.5;
		const y = (e.clientY - caixa.top) / caixa.height - 0.5;
		cancelAnimationFrame(quadro);
		quadro = requestAnimationFrame(() => {
			inclinacao?.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`);
			inclinacao?.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`);
		});
	}

	function soltar() {
		cancelAnimationFrame(quadro);
		inclinacao?.style.setProperty('--ry', '0deg');
		inclinacao?.style.setProperty('--rx', '0deg');
	}
</script>

<div class="palco-carta" bind:this={palco}>
	<div class="feixe" aria-hidden="true"></div>
	<div class="chuva" aria-hidden="true">
		{#each PENAS as p, i (i)}
			<img
				src={p.clara ? '/arte/pena-clara.webp' : '/arte/pena.webp'}
				alt=""
				width="84"
				height={p.clara ? 368 : 371}
				style="--x: {p.x}px; --d: {p.d}ms; --r: {p.r}deg; --s: {p.s}; --t: {p.t}ms"
			/>
		{/each}
	</div>
	<!-- Fica atrás do cartão: a borda de cima dele esconde as pontas inferiores das estrelas. -->
	<img
		class="aguia"
		src="/arte/aguia-com-estrela.webp"
		alt=""
		width="600"
		height="566"
		decoding="async"
	/>
	<div class="inclinacao" bind:this={inclinacao}>
		<div class="carta">
			<div class="carta-frente">
				<CartaoEagles {ficha} revelar semDraft={menor} />
				<span class="brilho" aria-hidden="true"></span>
			</div>
			<div class="carta-verso" aria-hidden="true">
				<BrasaoAguia tamanho={232} />
				<span class="verso-nome">Eagles</span>
			</div>
		</div>
	</div>
</div>

<style>
	.palco-carta {
		position: relative;
		isolation: isolate;
		display: grid;
		place-items: center;
		width: 100%;
		max-width: 340px;
		margin-inline: auto;
		padding-block: var(--esp-4);
	}

	/* Feixe de luz atrás do cartão: abre uma vez e fica parado. */
	.feixe {
		position: absolute;
		inset: -35% -45%;
		z-index: -2;
		background: repeating-conic-gradient(
			from 0deg at 50% 50%,
			rgb(239 90 102 / 0.13) 0deg 6deg,
			transparent 6deg 18deg
		);
		-webkit-mask-image: radial-gradient(circle at 50% 50%, #000 12%, transparent 62%);
		mask-image: radial-gradient(circle at 50% 50%, #000 12%, transparent 62%);
		animation: feixe-abre 1100ms var(--ease-saida) both;
	}

	@keyframes feixe-abre {
		from {
			opacity: 0;
			transform: scale(0.4) rotate(-25deg);
		}
	}

	/* Penas: saem de trás do cartão, sobem um pouco e caem girando, uma vez. */
	.chuva {
		position: absolute;
		left: 50%;
		top: 30%;
		z-index: -1;
		width: 0;
		height: 0;
	}

	.chuva img {
		position: absolute;
		left: -10px;
		top: -30px;
		width: 20px;
		height: auto;
		max-width: none;
		opacity: 0;
		animation: cair var(--t) cubic-bezier(0.25, 0.6, 0.35, 1) var(--d) both;
	}

	@keyframes cair {
		0% {
			opacity: 0;
			transform: translate(0, 0) rotate(var(--r)) scale(calc(var(--s) * 0.5));
		}
		14% {
			opacity: 0.95;
			transform: translate(calc(var(--x) * 0.55), -90px) rotate(var(--r)) scale(var(--s));
		}
		100% {
			opacity: 0;
			transform: translate(var(--x), 420px) rotate(calc(var(--r) + 170deg)) scale(var(--s));
		}
	}

	/* A águia pousa no canto do cartão quando ele termina de virar. Quem usa o
	   cartão deixa livre, acima dele, a altura de --aguia × 0,78. */
	.aguia {
		position: absolute;
		z-index: -1;
		right: -14px;
		bottom: calc(100% - var(--esp-4) - var(--aguia, 160px) * 0.165);
		width: var(--aguia, 160px);
		height: auto;
		max-width: none;
		pointer-events: none;
		animation: pousar 800ms var(--ease-saida) 1150ms both;
	}

	@keyframes pousar {
		from {
			opacity: 0;
			transform: translate(56px, -64px) rotate(7deg) scale(0.82);
		}
	}

	/* Inclinação com o mouse (o giro vem de --rx/--ry, escritos direto no elemento). */
	/* A opacidade fica aqui, fora da carta: opacidade < 1 num elemento com
	   preserve-3d o achata, e o verso deixaria de esconder a frente. */
	.inclinacao {
		width: 100%;
		perspective: 1100px;
		transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
		transition: transform 320ms var(--ease-saida);
		animation: aparecer 350ms var(--ease-saida) 150ms both;
	}

	@keyframes aparecer {
		from {
			opacity: 0;
		}
	}

	/* A carta chega de baixo, de costas, e vira para a frente. */
	.carta {
		position: relative;
		transform-style: preserve-3d;
		animation: carta-vira 1150ms cubic-bezier(0.2, 0.75, 0.2, 1) 150ms both;
	}

	@keyframes carta-vira {
		0% {
			transform: translateY(70px) rotateY(180deg) scale(0.88);
		}
		30% {
			transform: translateY(0) rotateY(180deg) scale(0.94);
		}
		100% {
			transform: translateY(0) rotateY(0deg) scale(1);
		}
	}

	.carta-frente,
	.carta-verso {
		-webkit-backface-visibility: hidden;
		backface-visibility: hidden;
		border-radius: 20px;
	}

	.carta-frente {
		position: relative;
		overflow: hidden;
	}

	.carta-frente :global(.cartao) {
		max-width: none;
	}

	.carta-verso {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2);
		transform: rotateY(180deg);
		border: 1px solid rgb(239 90 102 / 0.45);
		background:
			radial-gradient(circle at 50% 40%, rgb(255 255 255 / 0.12), transparent 60%),
			linear-gradient(160deg, #c8202f, #a91825 45%, #580f20);
	}

	.verso-nome {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xl);
		font-weight: 800;
		letter-spacing: -0.02em;
		color: #ffffff;
	}

	/* Brilho que atravessa a frente uma vez, logo depois de virar. */
	.brilho {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: linear-gradient(
			105deg,
			transparent 30%,
			rgb(255 255 255 / 0.22) 48%,
			rgb(255 255 255 / 0.06) 56%,
			transparent 70%
		);
		transform: translateX(-130%);
		animation: brilho 950ms ease-in-out 1250ms both;
	}

	@keyframes brilho {
		to {
			transform: translateX(130%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.feixe,
		.chuva,
		.brilho {
			display: none;
		}

		.carta,
		.inclinacao,
		.aguia {
			animation: none;
		}

		.inclinacao {
			transition: none;
		}
	}
</style>
