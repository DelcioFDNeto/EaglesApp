<script lang="ts">
	/**
	 * Visualizador 3D interativo de troféu (Three.js PBR + HDRI de estúdio + 360° tátil).
	 *
	 * - Se o dispositivo não suportar WebGL ou o usuário escolher modo `classico`, exibe
	 *   automaticamente o troféu vetorial aprimorado (`Trofeu.svelte`) sem nenhum erro.
	 * - Enquanto o modelo de um troféu exclusivo não chega (ou se ele não vier), fica esse mesmo
	 *   desenho; na próxima vez que o troféu aparece, o modelo é pedido de novo.
	 * - Pausa automaticamente quando sai da tela (`IntersectionObserver`).
	 */
	import { onMount, untrack } from 'svelte';
	import {
		modeloExclusivoDaForma,
		type Emblema,
		type Forma,
		type Metal
	} from '$shared/hall/colecao';
	import type { ConfigVisualHall } from '$shared/hall/visual';
	import Trofeu from './Trofeu.svelte';
	import { montarCenaTrofeu3D, type ControladorTrofeu3D } from './three/trofeu-cena';

	let {
		forma,
		emblema,
		metal,
		config,
		calmo = false,
		direcaoEntrada = 0,
		larguraFallback = 112
	}: {
		forma: Forma;
		emblema: Emblema;
		metal: Metal;
		config: ConfigVisualHall;
		calmo?: boolean;
		direcaoEntrada?: -1 | 0 | 1;
		larguraFallback?: number;
	} = $props();

	let caixaEl = $state<HTMLDivElement | null>(null);
	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let controlador: ControladorTrofeu3D | null = null;
	let pronto3D = $state(false);

	/** O modelo `.glb` da peça; `null` nas comuns. Cada modelo tem a sua cena. */
	const modelo = $derived(modeloExclusivoDaForma(forma)?.glbUrl ?? null);
	/** O modelo cuja cena não pôde ser montada: fica o desenho até a peça mudar de modelo. */
	let semCena = $state<string | null | undefined>(undefined);
	const usar3D = $derived(config.efeitos3d.modo !== 'classico' && semCena !== modelo);

	let ultimaAssinaturaPeca = '';

	$effect(() => {
		const f = forma;
		const e = emblema;
		const m = metal;
		const c = config;
		const cl = calmo;
		const dir = direcaoEntrada;
		if (!controlador) return;
		untrack(() => {
			controlador?.atualizar({ forma: f, emblema: e, metal: m, config: c, calmo: cl });
			const ass = `${f}|${e}|${m}`;
			if (ultimaAssinaturaPeca && ultimaAssinaturaPeca !== ass) {
				controlador?.aplicarImpulsoEntrada(dir);
			}
			ultimaAssinaturaPeca = ass;
		});
	});

	$effect(() => {
		if (!usar3D || !canvasEl) {
			if (controlador) {
				controlador.destruir();
				controlador = null;
				pronto3D = false;
			}
			return;
		}
		const canvas = canvasEl;
		let cancelado = false;
		const snap = untrack(() => ({ forma, emblema, metal, config, calmo }));
		const modeloDaCena = untrack(() => modelo);
		ultimaAssinaturaPeca = `${snap.forma}|${snap.emblema}|${snap.metal}`;

		void montarCenaTrofeu3D(canvas, snap).then((ctrl) => {
			if (cancelado) {
				ctrl?.destruir();
				return;
			}
			if (!ctrl) {
				semCena = modeloDaCena;
				return;
			}
			semCena = undefined;
			controlador = ctrl;
			pronto3D = true;
			ctrl.aplicarImpulsoEntrada(untrack(() => direcaoEntrada));
		});

		return () => {
			cancelado = true;
			if (controlador) {
				controlador.destruir();
				controlador = null;
				pronto3D = false;
			}
		};
	});

	onMount(() => {
		const el = caixaEl;
		if (!el) return;
		const ro =
			typeof ResizeObserver !== 'undefined'
				? new ResizeObserver((entries) => {
						const rect = entries[0]?.contentRect;
						if (rect) controlador?.redimensionar(rect.width, rect.height);
					})
				: null;
		ro?.observe(el);

		const io =
			typeof IntersectionObserver !== 'undefined'
				? new IntersectionObserver(
						(entries) => {
							controlador?.definirVisivel(Boolean(entries[0]?.isIntersecting));
						},
						{ threshold: 0.05 }
					)
				: null;
		io?.observe(el);

		return () => {
			ro?.disconnect();
			io?.disconnect();
		};
	});
</script>

<div
	bind:this={caixaEl}
	class="trofeu-3d-wrap"
	class:orbitavel={usar3D && pronto3D && config.efeitos3d.orbitarTrofeu && !calmo}
	ondblclick={() => controlador?.resetarAngulo()}
	role="presentation"
>
	{#if usar3D}
		{#key modelo}
			<canvas bind:this={canvasEl} class="trofeu-canvas" class:visivel={pronto3D} aria-hidden="true"
			></canvas>
		{/key}
	{/if}
	{#if !pronto3D || !usar3D}
		<div class="fallback-svg">
			<Trofeu {forma} {emblema} {metal} largura={larguraFallback} />
		</div>
	{/if}
</div>

<style>
	.trofeu-3d-wrap {
		position: relative;
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		user-select: none;
	}

	.trofeu-3d-wrap.orbitavel {
		cursor: grab;
		touch-action: none;
	}

	.trofeu-3d-wrap.orbitavel:active {
		cursor: grabbing;
	}

	.trofeu-canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		opacity: 0;
		transition: opacity 320ms var(--ease-saida);
	}

	.trofeu-canvas.visivel {
		opacity: 1;
	}

	.fallback-svg {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
	}
</style>
