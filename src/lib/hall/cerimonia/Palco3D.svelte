<script lang="ts">
	/**
	 * Camada WebGL 3D em tempo real do Palco do Eagles Awards (1280×720).
	 * Degrada silenciosamente para o palco SVG/CSS/Canvas caso WebGL não esteja disponível
	 * ou o modo selecionado no Estúdio Visual seja `classico`.
	 */
	import { untrack } from 'svelte';
	import type { ConfigVisualHall } from '$shared/hall/visual';
	import { montarCenaPalco3D, type ControladorPalco3D } from '../three/palco-cena';
	import type { DisparoPalco } from './particulas';
	import type { Etapa } from './sequencia';

	let {
		aberta,
		etapa = 'abertura',
		config,
		calmo,
		disparo = null,
		obterNivelAudio = undefined
	}: {
		aberta: boolean;
		etapa?: Etapa['tipo'];
		config: ConfigVisualHall;
		calmo: boolean;
		disparo?: DisparoPalco | null;
		obterNivelAudio?: () => number;
	} = $props();

	let canvas = $state<HTMLCanvasElement | null>(null);
	let ctrl: ControladorPalco3D | null = null;
	let pronto = $state(false);
	let falhou = $state(false);
	let ultimaChaveDisparo = 0;

	const ativo = $derived(config.efeitos3d.modo !== 'classico' && !falhou);

	$effect(() => {
		const a = aberta;
		const e = etapa;
		const c = config;
		const cl = calmo;
		if (!ctrl) return;
		untrack(() => ctrl?.atualizar({ aberta: a, etapa: e, config: c, calmo: cl }));
	});

	$effect(() => {
		const d = disparo;
		const cl = calmo;
		if (!ctrl || !d || cl || d.chave === ultimaChaveDisparo) return;
		untrack(() => {
			ultimaChaveDisparo = d.chave;
			ctrl?.dispararExplosao(d.tipo);
		});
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
		const snap = untrack(() => ({ aberta, etapa, config, calmo }));
		const fnAudio = untrack(() => obterNivelAudio);

		void montarCenaPalco3D(el, snap, fnAudio).then((inst) => {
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
</script>

{#if ativo}
	<canvas
		bind:this={canvas}
		class="palco-3d"
		class:pronto
		width="1280"
		height="720"
		aria-hidden="true"
	></canvas>
{/if}

<style>
	.palco-3d {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 1280px;
		height: 720px;
		display: block;
		pointer-events: none;
		opacity: 0;
		transition: opacity 420ms var(--ease-saida);
	}

	.palco-3d.pronto {
		opacity: 1;
	}
</style>
