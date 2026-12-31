<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { ativarArena } from './arena';

	/**
	 * Cenário "Arena": vinho escuro com a águia, igual em qualquer tema do
	 * aparelho (força os tokens escuros com `.tema-escuro`).
	 *
	 * As camadas do fundo são decorativas e ficam paradas: só se deslocam um
	 * pouco quando a pessoa anda uma etapa (`passo`, a "câmera" anda e para) e
	 * mudam de composição no final. Nada em loop. A águia em mergulho atravessa o
	 * fundo uma vez, na abertura do cadastro. `luz` (0 a 1) abre a luz do alto a
	 * cada parte pronta da ficha.
	 */
	type Cena = 'abertura' | 'etapas' | 'final' | 'entrada';

	let {
		cena = 'etapas',
		passo = 0,
		luz = 1,
		children
	}: { cena?: Cena; passo?: number; luz?: number; children: Snippet } = $props();

	onMount(() => ativarArena());
</script>

<div class="arena tema-escuro" data-cena={cena} style="--passo: {passo}; --luz: {luz}">
	<div class="cenario" aria-hidden="true">
		<div class="luz"></div>
		<img
			class="silhueta"
			src="/arte/aguia-marca-dagua.svg"
			alt=""
			width="742"
			height="779"
			decoding="async"
		/>
		{#if cena !== 'entrada'}
			<img class="pena p1" src="/arte/pena.webp" alt="" width="84" height="371" decoding="async" />
			<img
				class="pena p2"
				src="/arte/pena-clara.webp"
				alt=""
				width="84"
				height="368"
				decoding="async"
			/>
			<img class="pena p3" src="/arte/pena.webp" alt="" width="84" height="371" decoding="async" />
		{/if}
		{#if cena === 'abertura'}
			<img
				class="voo"
				src="/arte/aguia-mergulho.webp"
				alt=""
				width="560"
				height="586"
				decoding="async"
			/>
		{/if}
	</div>
	{@render children()}
</div>

<style>
	.arena {
		position: relative;
		isolation: isolate;
		min-height: 100dvh;
		padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px)
			env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
		/* Nada do cenário (nem a etapa que desliza) cria rolagem lateral. */
		overflow-x: clip;
		background: #14080b;
		color: var(--cor-texto);
		color-scheme: dark;
	}

	.cenario {
		position: fixed;
		inset: 0;
		z-index: -1;
		overflow: hidden;
		pointer-events: none;
	}

	/* Uma luz só, vinda do alto: o resto do cenário é chapado. */
	.luz {
		position: absolute;
		inset: -30vh -20vw auto;
		height: 110vh;
		background:
			radial-gradient(ellipse 60% 55% at 50% 0%, rgb(200 32 47 / 0.3), transparent 70%),
			radial-gradient(ellipse 90% 70% at 50% 10%, rgb(88 15 32 / 0.55), transparent 75%);
		opacity: calc(0.5 + var(--luz) * 0.5);
		transform: translate3d(calc(var(--passo) * 12px), 0, 0);
		transition:
			transform 900ms var(--ease-movimento),
			opacity 600ms var(--ease-saida);
	}

	.silhueta,
	.pena,
	.voo {
		position: absolute;
		height: auto;
		max-width: none;
	}

	/* A cabeça da águia, enorme e quase apagada, parcialmente fora da tela. */
	.silhueta {
		width: min(118vw, 560px);
		right: -26vw;
		top: 8vh;
		opacity: 0.055;
		transform: translate3d(calc(var(--passo) * -10px), calc(var(--passo) * 5px), 0)
			rotate(calc(var(--passo) * -0.7deg));
		transition:
			transform 900ms var(--ease-movimento),
			opacity 900ms var(--ease-saida);
	}

	/* No celular o texto ocupa a largura toda: só a pena do pé da tela aparece. */
	.pena {
		width: 22px;
		opacity: 0.4;
		transition: transform 900ms var(--ease-movimento);
	}

	.p1,
	.p2 {
		display: none;
	}

	.p1 {
		left: 6vw;
		top: 18vh;
		transform: translate3d(calc(var(--passo) * 6px), calc(var(--passo) * -4px), 0) rotate(-28deg);
	}

	.p2 {
		right: 10vw;
		top: 62vh;
		opacity: 0.28;
		transform: translate3d(calc(var(--passo) * -9px), calc(var(--passo) * 3px), 0) rotate(22deg);
	}

	.p3 {
		left: 18vw;
		bottom: 6vh;
		width: 14px;
		opacity: 0.3;
		transform: translate3d(calc(var(--passo) * 4px), calc(var(--passo) * -6px), 0) rotate(64deg);
	}

	@media (min-width: 960px) {
		.silhueta {
			width: min(46vw, 660px);
			right: -6vw;
			top: auto;
			bottom: -16vh;
			opacity: 0.06;
		}

		.pena {
			width: 30px;
		}

		.p1,
		.p2 {
			display: block;
		}

		.p2 {
			width: 22px;
		}

		.p3 {
			width: 20px;
		}
	}

	/* Abertura do cadastro: a águia mergulha do alto à direita para baixo à
	   esquerda (para onde ela olha), uma vez, por trás do conteúdo. */
	.voo {
		right: 0;
		top: 0;
		width: min(84vw, 560px);
		opacity: 0;
		animation: mergulho 1700ms cubic-bezier(0.4, 0.1, 0.5, 1) 300ms both;
	}

	@keyframes mergulho {
		0% {
			opacity: 0;
			transform: translate3d(60%, -70%, 0) scale(0.6) rotate(8deg);
		}
		22% {
			opacity: 0.42;
		}
		/* Atrás do texto, quase some. */
		45%,
		66% {
			opacity: 0.2;
		}
		100% {
			opacity: 0;
			transform: translate3d(-105vw, 62vh, 0) scale(1.1) rotate(-6deg);
		}
	}

	/* Final: a silhueta sobe e cresce, e a luz se concentra no centro. */
	[data-cena='final'] .silhueta {
		transform: translate3d(-12vw, 10vh, 0) scale(1.2);
	}

	/* No celular, aqui só caem as penas do cartão. */
	[data-cena='final'] .pena {
		opacity: 0;
	}

	[data-cena='final'] .luz {
		background:
			radial-gradient(ellipse 50% 45% at 50% 30%, rgb(200 32 47 / 0.34), transparent 70%),
			radial-gradient(ellipse 90% 70% at 50% 20%, rgb(88 15 32 / 0.6), transparent 75%);
		transform: none;
	}

	@media (min-width: 960px) {
		[data-cena='final'] .silhueta {
			transform: translate3d(-3vw, -14vh, 0) scale(1.12);
		}

		[data-cena='final'] .pena {
			opacity: 0.35;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.luz,
		.silhueta,
		.pena {
			transition: none;
		}

		.voo {
			display: none;
		}
	}
</style>
