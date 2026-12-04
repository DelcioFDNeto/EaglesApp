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
	 * mudam de composição no final. Nada em loop. A águia planando atravessa o
	 * fundo uma vez, na abertura do cadastro.
	 */
	type Cena = 'abertura' | 'etapas' | 'final' | 'entrada';

	let {
		cena = 'etapas',
		passo = 0,
		children
	}: { cena?: Cena; passo?: number; children: Snippet } = $props();

	onMount(() => ativarArena());
</script>

<div class="arena tema-escuro" data-cena={cena} style="--passo: {passo}">
	<div class="cenario" aria-hidden="true">
		<div class="luz"></div>
		<img
			class="silhueta"
			src="/arte/aguia-silhueta.svg"
			alt=""
			width="742"
			height="802"
			decoding="async"
		/>
		<img class="pena p1" src="/arte/pena.svg" alt="" width="40" height="120" decoding="async" />
		<img
			class="pena p2"
			src="/arte/pena-clara.svg"
			alt=""
			width="40"
			height="120"
			decoding="async"
		/>
		<img class="pena p3" src="/arte/pena.svg" alt="" width="40" height="120" decoding="async" />
		{#if cena === 'abertura'}
			<img
				class="voo"
				src="/arte/aguia-planando.svg"
				alt=""
				width="400"
				height="200"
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
		transform: translate3d(calc(var(--passo) * 12px), 0, 0);
		transition: transform 900ms var(--ease-movimento);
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
		opacity: 0.045;
		transform: translate3d(calc(var(--passo) * -10px), calc(var(--passo) * 5px), 0)
			rotate(calc(var(--passo) * -0.7deg));
		transition:
			transform 900ms var(--ease-movimento),
			opacity 900ms var(--ease-saida);
	}

	.pena {
		width: 22px;
		opacity: 0.4;
		transition: transform 900ms var(--ease-movimento);
	}

	.p1 {
		left: 6vw;
		top: 18vh;
		transform: translate3d(calc(var(--passo) * 6px), calc(var(--passo) * -4px), 0) rotate(-28deg);
	}

	.p2 {
		right: 10vw;
		top: 62vh;
		width: 16px;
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
			width: min(64vw, 900px);
			right: -10vw;
			top: auto;
			bottom: -22vh;
			opacity: 0.05;
		}

		.pena {
			width: 30px;
		}

		.p2 {
			width: 22px;
		}

		.p3 {
			width: 20px;
		}
	}

	/* Abertura do cadastro: a águia planando atravessa o fundo uma vez. */
	.voo {
		left: 0;
		top: 14vh;
		width: min(70vw, 520px);
		opacity: 0;
		animation: voo 2400ms cubic-bezier(0.33, 0.05, 0.3, 1) 250ms both;
	}

	@keyframes voo {
		0% {
			opacity: 0;
			transform: translate3d(-75%, 16vh, 0) scale(0.55) rotate(-9deg);
		}
		25% {
			opacity: 0.2;
		}
		70% {
			opacity: 0.16;
		}
		100% {
			opacity: 0;
			transform: translate3d(120vw, -12vh, 0) scale(0.95) rotate(5deg);
		}
	}

	/* Final: a silhueta sobe e recua, e a luz se concentra no centro. */
	[data-cena='final'] .silhueta {
		opacity: 0.06;
		transform: translate3d(-22vw, -12vh, 0) scale(1.2);
	}

	[data-cena='final'] .luz {
		background:
			radial-gradient(ellipse 50% 45% at 50% 30%, rgb(200 32 47 / 0.34), transparent 70%),
			radial-gradient(ellipse 90% 70% at 50% 20%, rgb(88 15 32 / 0.6), transparent 75%);
		transform: none;
	}

	@media (min-width: 960px) {
		[data-cena='final'] .silhueta {
			transform: translate3d(-38vw, -40vh, 0) scale(1.05);
		}
	}

	/* Entrada (login/convite): a cabeça fica parada atrás do formulário. */
	[data-cena='entrada'] .silhueta {
		opacity: 0.04;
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
