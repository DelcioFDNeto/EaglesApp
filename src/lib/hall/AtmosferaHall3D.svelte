<script lang="ts">
	/**
	 * Fundo WebGL atmosférico compartilhado para a Estante e os Cards do Hall da Fama.
	 * Fica atrás do conteúdo (`pointer-events: none`) e pausa quando sai da viewport.
	 */
	import { onMount, untrack } from 'svelte';
	import type { ConfigVisualHall } from '$shared/hall/visual';
	import { montarAtmosferaHall3D, type ControladorAtmosfera3D } from './three/atmosfera-hall';

	let {
		config,
		calmo = false
	}: {
		config: ConfigVisualHall;
		calmo?: boolean;
	} = $props();

	let caixa = $state<HTMLDivElement | null>(null);
	let canvas = $state<HTMLCanvasElement | null>(null);
	let ctrl: ControladorAtmosfera3D | null = null;
	let pronto = $state(false);
	let falhou = $state(false);

	const ativo = $derived(config.efeitos3d.modo !== 'classico' && !falhou);

	$effect(() => {
		const c = config;
		const cl = calmo;
		if (!ctrl) return;
		untrack(() => ctrl?.atualizar(c, cl));
	});

	$effect(() => {
		if (!ativo || !canvas) {
			if (ctrl) {
				ctrl.destruir();
				ctrl = null;
				pronto = false;
			}
			return;
		}
		const el = canvas;
		let cancelado = false;
		const snapCfg = untrack(() => config);
		const snapCalmo = untrack(() => calmo);

		void montarAtmosferaHall3D(el, snapCfg, snapCalmo).then((inst) => {
			if (cancelado) {
				inst?.destruir();
				return;
			}
			if (!inst) {
				falhou = true;
				return;
			}
			ctrl = inst;
			pronto = true;
		});

		return () => {
			cancelado = true;
			if (ctrl) {
				ctrl.destruir();
				ctrl = null;
				pronto = false;
			}
		};
	});

	onMount(() => {
		const el = caixa;
		if (!el) return;
		const ro =
			typeof ResizeObserver !== 'undefined'
				? new ResizeObserver((entries) => {
						const r = entries[0]?.contentRect;
						if (r) ctrl?.redimensionar(r.width, r.height);
					})
				: null;
		ro?.observe(el);

		const io =
			typeof IntersectionObserver !== 'undefined'
				? new IntersectionObserver(
						(entries) => {
							ctrl?.definirVisivel(Boolean(entries[0]?.isIntersecting));
						},
						{ threshold: 0.02 }
					)
				: null;
		io?.observe(el);

		return () => {
			ro?.disconnect();
			io?.disconnect();
		};
	});
</script>

{#if ativo}
	<div bind:this={caixa} class="atmosfera-hall" class:pronto aria-hidden="true">
		<canvas bind:this={canvas}></canvas>
	</div>
{/if}

<style>
	.atmosfera-hall {
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		border-radius: inherit;
		pointer-events: none;
		opacity: 0;
		transition: opacity 420ms var(--ease-saida);
	}

	.atmosfera-hall.pronto {
		opacity: 1;
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
