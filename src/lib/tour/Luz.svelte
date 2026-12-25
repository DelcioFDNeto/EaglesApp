<script lang="ts">
	import { onMount } from 'svelte';
	import { lugarDoNumero } from './alvo';
	import type { Caixa } from './geometria';
	import { Mira } from './mira';
	import type { BotaoTour } from './roteiro';

	/**
	 * A luz sobre o botão que está sendo explicado e as etiquetas dos outros.
	 * Tocar em um deles leva à explicação dele, e não aperta o botão (TG-04).
	 */
	let {
		mira = $bindable(),
		pinos,
		area,
		aoDesenhar,
		aoTocar
	}: {
		mira: Mira | undefined;
		pinos: { botao: BotaoTour; el: Element }[];
		area: () => Caixa;
		aoDesenhar: (alvo: Caixa | null) => void;
		aoTocar: (botao: BotaoTour, e: MouseEvent) => void;
	} = $props();

	const QUATRO = [0, 1, 2, 3];
	const faixas = $state<HTMLElement[]>([]);
	const quinas = $state<HTMLElement[]>([]);
	const cantos = $state<HTMLElement[]>([]);
	const marcas = $state<Record<string, HTMLElement | null>>({});
	let moldura: HTMLElement;
	let toque: HTMLElement;

	onMount(() => {
		mira = new Mira({ faixas, quinas, cantos, moldura, toque }, { area, aoDesenhar });
		return () => mira?.destruir();
	});

	$effect(() => {
		mira?.marcar(
			pinos.flatMap(({ botao, el }) => {
				const marca = marcas[botao.id];
				return marca ? { el, marca } : [];
			})
		);
	});
</script>

<div class="veu" aria-hidden="true">
	{#each QUATRO as i (i)}<span class="faixa" bind:this={faixas[i]}></span>{/each}
	{#each QUATRO as i (i)}<span class="quina q{i}" bind:this={quinas[i]}></span>{/each}
</div>

<!-- Segura os toques na tela de trás, sem prender a rolagem. -->
<div class="espera" aria-hidden="true"></div>

<div class="pinos">
	{#each pinos as { botao, el } (botao.id)}
		<button
			type="button"
			class="pino {lugarDoNumero(el)}"
			aria-label="Explicar: {botao.nome}"
			bind:this={marcas[botao.id]}
			onclick={(e) => aoTocar(botao, e)}
		>
			<span class="numero" aria-hidden="true">{botao.numero}</span>
		</button>
	{/each}
</div>

<div class="moldura" aria-hidden="true" bind:this={moldura}>
	{#each QUATRO as i (i)}<span class="canto c{i}" bind:this={cantos[i]}></span>{/each}
</div>
<span class="toque" aria-hidden="true" bind:this={toque}></span>

<style>
	.veu,
	.espera,
	.pinos,
	.moldura {
		position: fixed;
		inset: 0;
	}

	/* As peças são opacas e se sobrepõem; a transparência é do grupo, então a
	   emenda entre elas não aparece. */
	.veu {
		opacity: 0.66;
		pointer-events: none;
	}

	.faixa,
	.quina,
	.canto,
	.pino,
	.toque {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
	}

	.faixa {
		width: 1px;
		height: 1px;
		background: #12060a;
		will-change: transform;
	}

	/* Arredondam o recorte por dentro. */
	.quina {
		width: 13px;
		height: 13px;
		will-change: transform;
	}
	.q0 {
		background: radial-gradient(circle at 100% 100%, transparent 12.5px, #12060a 13px);
	}
	.q1 {
		background: radial-gradient(circle at 0 100%, transparent 12.5px, #12060a 13px);
	}
	.q2 {
		background: radial-gradient(circle at 0 0, transparent 12.5px, #12060a 13px);
	}
	.q3 {
		background: radial-gradient(circle at 100% 0, transparent 12.5px, #12060a 13px);
	}

	.espera {
		touch-action: pan-y;
	}

	.pinos {
		pointer-events: none;
	}

	.pino {
		padding: 0;
		border: 0;
		background: transparent;
		border-radius: var(--raio);
		cursor: pointer;
		pointer-events: auto;
		touch-action: pan-y;
		-webkit-tap-highlight-color: transparent;
	}

	.numero {
		position: absolute;
		left: max(-13px, 3px - var(--x, 99px));
		top: max(-11px, 3px - var(--y, 99px));
		display: grid;
		place-items: center;
		min-width: 22px;
		height: 22px;
		padding: 0 5px;
		border: 1.5px solid rgba(255, 255, 255, 0.72);
		border-radius: var(--raio-cheio);
		background: #2a1217;
		color: #fff;
		font-size: 0.6875rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		line-height: 1;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	/* O nome começa no canto: o número sai de cima dele. */
	.ao-lado .numero {
		left: -26px;
		top: -1px;
	}
	.acima .numero {
		left: -6px;
		top: -20px;
	}

	.pino:active .numero {
		transform: scale(0.9);
	}

	.pino:focus-visible {
		outline: 3px solid #fff;
		outline-offset: 2px;
	}

	@media (hover: hover) and (pointer: fine) {
		.pino:hover .numero {
			background: #fff;
			border-color: #fff;
			color: #2a1217;
		}
		.pino:hover {
			background: rgba(255, 255, 255, 0.09);
		}
	}

	.moldura {
		pointer-events: none;
		transition: opacity var(--dur-rapida) var(--ease-saida);
	}

	/* Os cantos ficam na cor do módulo clara, para aparecer sobre o véu nos dois temas. */
	.canto {
		width: 22px;
		height: 22px;
		border: 0 solid color-mix(in srgb, var(--mod, var(--cor-marca)) 62%, #fff);
		will-change: transform;
	}
	.c0 {
		border-width: 3px 0 0 3px;
		border-top-left-radius: 15px;
	}
	.c1 {
		border-width: 3px 3px 0 0;
		border-top-right-radius: 15px;
	}
	.c2 {
		border-width: 0 3px 3px 0;
		border-bottom-right-radius: 15px;
	}
	.c3 {
		border-width: 0 0 3px 3px;
		border-bottom-left-radius: 15px;
	}

	.toque {
		position: fixed;
		width: 64px;
		height: 64px;
		margin: -32px 0 0 -32px;
		transform-origin: center;
		border-radius: var(--raio-cheio);
		background: color-mix(in srgb, var(--mod, var(--cor-marca)) 40%, #fff);
		opacity: 0;
		pointer-events: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.pino:active .numero {
			transform: none;
		}
		.numero,
		.moldura {
			transition: none;
		}
	}
</style>
