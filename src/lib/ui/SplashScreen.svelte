<script lang="ts">
	/**
	 * Splash Screen de abertura do Eagles App (mobile e desktop).
	 *
	 * Segue a estética Arena (`#14080B`, vermelho da marca e detalhes em ouro):
	 * feixe vertical de ignição, abertura real das asas do `<BrasaoAguia>`, revelação
	 * mascarada do letreiro "Eagles" com brilho metálico único e saída suave para
	 * a tela inicial já carregada por baixo.
	 *
	 * - Roda uma vez por sessão (`sessionStorage`), ~1,2 s.
	 * - Toque, clique ou tecla (Esc/Espaço/Enter) dispensa imediatamente.
	 * - Em `prefers-reduced-motion`, `webdriver` ou rotas de cerimônia/cadastro, não bloqueia.
	 */
	import { onDestroy, onMount } from 'svelte';
	import { page } from '$app/state';
	import BrasaoAguia from '$lib/arena/BrasaoAguia.svelte';
	import {
		DURACAO_SPLASH_MS,
		deveMostrarSplash,
		lerSplashVisto,
		marcarSplashVisto
	} from '$lib/splash';
	import { movimentoReduzido } from '$lib/transicoes';

	const DURACAO_SAIDA_MS = 380;

	/** Seis faíscas finitas (uma única subida, sem loop infinito). */
	const FAISCAS = [
		{ x: '26%', y: '62%', tam: 4, atraso: 180, dur: 980 },
		{ x: '38%', y: '56%', tam: 3, atraso: 260, dur: 920 },
		{ x: '50%', y: '66%', tam: 5, atraso: 140, dur: 1020 },
		{ x: '62%', y: '58%', tam: 3, atraso: 300, dur: 940 },
		{ x: '74%', y: '63%', tam: 4, atraso: 220, dur: 960 },
		{ x: '45%', y: '52%', tam: 3, atraso: 340, dur: 860 }
	];

	let visivel = $state(false);
	let saindo = $state(false);
	let desktop = $state(false);
	let timerSaida: ReturnType<typeof setTimeout> | undefined;
	let timerFim: ReturnType<typeof setTimeout> | undefined;

	function dispensar() {
		if (!visivel || saindo) return;
		clearTimeout(timerSaida);
		saindo = true;
		timerFim = setTimeout(() => {
			visivel = false;
			saindo = false;
		}, DURACAO_SAIDA_MS);
	}

	function aoTeclar(e: KeyboardEvent) {
		if (!visivel || saindo) return;
		if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			e.stopPropagation();
			dispensar();
		}
	}

	function aoTocar() {
		if (visivel && !saindo) dispensar();
	}

	onMount(() => {
		const mostrar = deveMostrarSplash({
			pathname: page.url.pathname,
			jaViuNaSessao: lerSplashVisto(),
			movimentoReduzido: movimentoReduzido(),
			webdriver: typeof navigator !== 'undefined' && navigator.webdriver === true
		});
		if (!mostrar) return;

		desktop = window.matchMedia('(min-width: 960px)').matches;
		marcarSplashVisto();
		visivel = true;

		timerSaida = setTimeout(dispensar, DURACAO_SPLASH_MS);
	});

	onDestroy(() => {
		clearTimeout(timerSaida);
		clearTimeout(timerFim);
	});
</script>

<svelte:window onkeydown={aoTeclar} onpointerdown={aoTocar} />

{#if visivel}
	<div class="splash tema-escuro" class:saindo aria-hidden="true">
		<div class="fundo" aria-hidden="true">
			<span class="aurora"></span>
			<span class="arco-horizonte"></span>
			<img
				class="marca-dagua"
				src="/arte/aguia-marca-dagua.svg"
				alt=""
				width="742"
				height="779"
				decoding="async"
			/>
			<span class="grao"></span>
			{#each FAISCAS as f, i (i)}
				<span
					class="faisca"
					style="left: {f.x}; top: {f.y}; width: {f.tam}px; height: {f.tam}px; animation-delay: {f.atraso}ms; animation-duration: {f.dur}ms"
				></span>
			{/each}
		</div>

		<div class="centro">
			<div class="palco-brasao">
				<span class="feixe" aria-hidden="true"></span>
				<span class="halo" aria-hidden="true"></span>
				<span class="anel" aria-hidden="true"></span>
				<BrasaoAguia tamanho={desktop ? 186 : 144} abrir atraso={140} imediato />
			</div>

			<div class="letreiro">
				<div class="mascara-nome">
					<span class="nome">EAGLES</span>
				</div>
				<p class="sub">Encontros · PGs · Escalas</p>
			</div>

			<div class="trilha" aria-hidden="true">
				<span class="progresso"></span>
			</div>
		</div>
	</div>
{/if}

<style>
	.splash {
		position: fixed;
		inset: 0;
		z-index: 120;
		display: grid;
		place-items: center;
		padding: max(var(--esp-6), env(safe-area-inset-top)) var(--esp-5)
			max(var(--esp-6), env(safe-area-inset-bottom));
		background: #14080b;
		color: #f4eeee;
		color-scheme: dark;
		overflow: hidden;
		user-select: none;
		transition:
			opacity 360ms cubic-bezier(0.22, 1, 0.36, 1),
			transform 380ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.splash.saindo {
		opacity: 0;
		transform: scale(1.035);
		pointer-events: none;
	}

	.fundo {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.aurora {
		position: absolute;
		inset: -20% -15% auto;
		height: 92%;
		background:
			radial-gradient(ellipse 58% 52% at 50% 18%, rgb(200 32 47 / 0.36), transparent 68%),
			radial-gradient(ellipse 46% 36% at 50% 42%, rgb(242 193 78 / 0.14), transparent 70%),
			radial-gradient(ellipse 95% 75% at 50% 12%, rgb(88 15 32 / 0.65), transparent 76%);
		animation: aurora-acende 720ms var(--ease-saida) both;
	}

	.arco-horizonte {
		position: absolute;
		left: 50%;
		bottom: -240px;
		width: min(140vw, 960px);
		height: 320px;
		transform: translateX(-50%);
		border-radius: 50%;
		border-top: 1px solid rgb(242 193 78 / 0.24);
		background: radial-gradient(ellipse 65% 50% at 50% 0%, rgb(242 193 78 / 0.12), transparent 72%);
		animation: arco-sobe 820ms var(--ease-saida) 120ms both;
	}

	.marca-dagua {
		position: absolute;
		left: 50%;
		top: 50%;
		width: min(92vw, 520px);
		height: auto;
		transform: translate(-50%, -48%);
		opacity: 0;
		animation: silhueta-entra 900ms var(--ease-saida) 80ms both;
	}

	.grao {
		position: absolute;
		inset: 0;
		opacity: 0.04;
		mix-blend-mode: overlay;
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E");
		background-size: 120px 120px;
	}

	.faisca {
		position: absolute;
		border-radius: 50%;
		background: radial-gradient(circle, #fff4c4 0%, #f2c14e 58%, transparent 100%);
		opacity: 0;
		animation-name: faisca-subir;
		animation-timing-function: var(--ease-saida);
		animation-fill-mode: both;
	}

	.centro {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-4);
		text-align: center;
	}

	.palco-brasao {
		position: relative;
		display: grid;
		place-items: center;
		padding: var(--esp-3);
	}

	.feixe {
		position: absolute;
		bottom: 46%;
		left: 50%;
		width: 3px;
		height: 170px;
		margin-left: -1.5px;
		border-radius: 999px;
		background: linear-gradient(
			to top,
			#fff8d6 0%,
			rgb(242 193 78 / 0.78) 38%,
			rgb(200 32 47 / 0) 100%
		);
		box-shadow: 0 0 18px 3px rgb(242 193 78 / 0.45);
		opacity: 0;
		animation: feixe-subir 520ms cubic-bezier(0.19, 1, 0.22, 1) 40ms both;
	}

	.halo {
		position: absolute;
		width: 240px;
		height: 240px;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			rgb(242 193 78 / 0.28) 0%,
			rgb(200 32 47 / 0.16) 44%,
			transparent 72%
		);
		animation: halo-abrir 760ms var(--ease-saida) 80ms both;
	}

	.anel {
		position: absolute;
		width: 172px;
		height: 172px;
		border-radius: 50%;
		border: 1.5px solid rgb(242 193 78 / 0.45);
		opacity: 0;
		animation: anel-expandir 760ms var(--ease-saida) 180ms both;
	}

	.letreiro {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
	}

	.mascara-nome {
		overflow: hidden;
		padding: 2px 4px;
	}

	.nome {
		display: inline-block;
		font-family: var(--fonte-titulo);
		font-size: clamp(2rem, 7vw, 3.1rem);
		font-weight: 800;
		letter-spacing: 0.14em;
		line-height: 1.05;
		text-indent: 0.14em;
		background: linear-gradient(
			115deg,
			#f4eeee 0%,
			#f4eeee 38%,
			#fff1b8 50%,
			#f2c14e 56%,
			#f4eeee 68%,
			#f4eeee 100%
		);
		background-size: 240% 100%;
		background-position: 100% 0;
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		animation:
			nome-subir 460ms var(--ease-saida) 240ms both,
			brilho-nome 780ms var(--ease-saida) 420ms forwards;
	}

	.sub {
		font-size: var(--texto-sm);
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: #cbb5b8;
		animation: sub-entrar 420ms var(--ease-saida) 400ms both;
	}

	.trilha {
		width: min(168px, 46vw);
		height: 3px;
		margin-top: var(--esp-2);
		border-radius: var(--raio-cheio);
		background: rgb(244 238 238 / 0.12);
		overflow: hidden;
	}

	.progresso {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, #c8202f, #f2c14e, #fff1b8);
		transform-origin: left center;
		animation: carregar-linha 1080ms cubic-bezier(0.22, 1, 0.36, 1) 100ms both;
	}

	@media (min-width: 960px) {
		.halo {
			width: 300px;
			height: 300px;
		}

		.anel {
			width: 218px;
			height: 218px;
		}

		.trilha {
			width: 210px;
		}
	}

	@keyframes aurora-acende {
		from {
			opacity: 0;
			transform: scale(0.92);
		}
	}

	@keyframes arco-sobe {
		from {
			opacity: 0;
			transform: translateX(-50%) translateY(42px);
		}
	}

	@keyframes silhueta-entra {
		from {
			opacity: 0;
			transform: translate(-50%, -44%) scale(0.9);
		}
		to {
			opacity: 0.055;
			transform: translate(-50%, -48%) scale(1);
		}
	}

	@keyframes feixe-subir {
		0% {
			opacity: 0;
			transform: translateY(110px) scaleY(0.25);
		}
		35% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translateY(-28px) scaleY(1.1);
		}
	}

	@keyframes halo-abrir {
		from {
			opacity: 0;
			transform: scale(0.55);
		}
	}

	@keyframes anel-expandir {
		0% {
			opacity: 0.85;
			transform: scale(0.65);
		}
		100% {
			opacity: 0;
			transform: scale(1.75);
		}
	}

	@keyframes faisca-subir {
		0% {
			opacity: 0;
			transform: translateY(0) scale(0.5);
		}
		28% {
			opacity: 0.9;
		}
		100% {
			opacity: 0;
			transform: translateY(-110px) scale(1.15);
		}
	}

	@keyframes nome-subir {
		from {
			opacity: 0;
			transform: translateY(110%);
		}
	}

	@keyframes brilho-nome {
		from {
			background-position: 100% 0;
		}
		to {
			background-position: 0% 0;
		}
	}

	@keyframes sub-entrar {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}

	@keyframes carregar-linha {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.splash {
			transition: opacity 140ms ease;
			transform: none;
		}

		.splash * {
			animation: none !important;
		}
	}
</style>
