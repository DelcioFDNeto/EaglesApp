<script lang="ts">
	/**
	 * Camada `<canvas>` de partículas do palco (1280×720):
	 *  - Poeira dourada contínua no ar quando a cortina está aberta;
	 *  - Explosões físicas com gravidade e brilho metálico na revelação do vencedor,
	 *    na entrada da águia da categoria e nas reações da mesa ao vivo.
	 *
	 * Pausa automaticamente em modo calmo, quando a aba está oculta ou quando a cortina está
	 * fechada sem explosões ativas.
	 */
	import { onMount, untrack } from 'svelte';
	import { CONFIG_VISUAL_PADRAO, type ConfigVisualHall } from '$shared/hall/visual';
	import {
		ALTURA_PALCO,
		LARGURA_PALCO,
		avancarExplosoes,
		avancarPoeira,
		criarExplosao,
		criarPoeiraInicial,
		type DisparoPalco,
		type ParticulaExplosao
	} from './particulas';

	let {
		aberta,
		calmo,
		disparo = null,
		config = CONFIG_VISUAL_PADRAO,
		acimaDaCortina = false
	}: {
		aberta: boolean;
		calmo: boolean;
		disparo?: DisparoPalco | null;
		config?: ConfigVisualHall;
		/** No encerramento e nos créditos, a cortina está fechada: os fogos passam na frente dela. */
		acimaDaCortina?: boolean;
	} = $props();

	let canvas = $state<HTMLCanvasElement | null>(null);
	const poeira = criarPoeiraInicial(32);
	let explosoes: ParticulaExplosao[] = [];
	let raf = 0;
	let ultimoTempo = 0;
	let ultimaChave = 0;

	function desenharEstrela(ctx: CanvasRenderingContext2D, r: number) {
		ctx.beginPath();
		ctx.moveTo(0, -r);
		ctx.quadraticCurveTo(0, 0, r, 0);
		ctx.quadraticCurveTo(0, 0, 0, r);
		ctx.quadraticCurveTo(0, 0, -r, 0);
		ctx.quadraticCurveTo(0, 0, 0, -r);
		ctx.closePath();
		ctx.fill();
	}

	function desenhar(ctx: CanvasRenderingContext2D, tempoSeg: number) {
		ctx.clearRect(0, 0, LARGURA_PALCO, ALTURA_PALCO);

		// No modo 3D completo, a poeira ambiente já é renderizada em 3D na GPU;
		// no modo clássico ou híbrido, mantemos a poeira suave 2D aqui.
		const desenharPoeira2D =
			aberta && config.efeitos3d.modo === 'classico' && config.particulas.densidade > 0.05;
		if (desenharPoeira2D) {
			for (const p of poeira) {
				const pulsar = 0.55 + 0.45 * Math.sin(tempoSeg * 1.6 + p.fase);
				const alfa = p.opacidade * pulsar * Math.min(1.4, config.particulas.densidade);
				// Rastro suave curto atrás de cada partícula dourada.
				ctx.globalAlpha = alfa * 0.32;
				ctx.strokeStyle = config.cores.destaque;
				ctx.lineWidth = p.raio * 0.9;
				ctx.beginPath();
				ctx.moveTo(p.x, p.y);
				ctx.lineTo(p.x - p.vx * 0.28, p.y - p.vy * 0.32);
				ctx.stroke();

				ctx.globalAlpha = alfa;
				ctx.fillStyle = config.cores.brilho;
				ctx.beginPath();
				ctx.arc(p.x, p.y, p.raio, 0, Math.PI * 2);
				ctx.fill();
			}
		}

		for (const p of explosoes) {
			const progresso = p.vida / p.vidaMax;
			const alfa = progresso < 0.12 ? progresso / 0.12 : Math.max(0, 1 - (progresso - 0.12) / 0.88);
			ctx.save();
			ctx.translate(p.x, p.y);
			ctx.rotate(p.rotacao);
			ctx.globalAlpha = alfa;
			ctx.fillStyle = p.cor;

			if (p.forma === 'papel') {
				const giro3d = Math.cos(p.vida * 9 + p.rotacao);
				ctx.scale(1, Math.max(0.24, Math.abs(giro3d)));
				ctx.fillRect(-p.largura / 2, -p.altura / 2, p.largura, p.altura);
			} else if (p.forma === 'estrela') {
				desenharEstrela(ctx, p.largura * 1.15);
			} else {
				ctx.beginPath();
				ctx.arc(0, 0, p.largura * 0.45, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.restore();
		}

		ctx.globalAlpha = 1;
	}

	function pararLoop() {
		if (raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
		ultimoTempo = 0;
	}

	function garantirLoop() {
		if (raf || calmo || typeof document === 'undefined' || document.hidden) return;
		if (!aberta && explosoes.length === 0) return;
		raf = requestAnimationFrame(quadro);
	}

	function quadro(agora: number) {
		raf = 0;
		const el = canvas;
		if (!el || calmo || document.hidden) return;
		const ctx = el.getContext('2d');
		if (!ctx) return;

		const dt = ultimoTempo ? Math.min(0.05, Math.max(0.004, (agora - ultimoTempo) / 1000)) : 0.016;
		ultimoTempo = agora;

		if (aberta) avancarPoeira(poeira, dt, agora / 1000);
		if (explosoes.length > 0) explosoes = avancarExplosoes(explosoes, dt);

		desenhar(ctx, agora / 1000);

		if (aberta || explosoes.length > 0) {
			raf = requestAnimationFrame(quadro);
		} else {
			ultimoTempo = 0;
		}
	}

	$effect(() => {
		const d = disparo;
		const c = calmo;
		untrack(() => {
			if (!d || c || d.chave === ultimaChave || config.particulas.explosao <= 0.05) return;
			ultimaChave = d.chave;
			const paleta = [
				config.cores.brilho,
				config.cores.destaque,
				config.cores.acento,
				config.luzes.corLuz
			];
			const novas = criarExplosao(d.tipo, d.x, d.y).map((p, idx) => ({
				...p,
				cor: paleta[idx % paleta.length]!
			}));
			// Limite protetivo caso o apresentador dispare muitas reações em sequência.
			explosoes = [...explosoes.slice(-140), ...novas];
			garantirLoop();
		});
	});

	$effect(() => {
		const ativo = aberta;
		const modoCalmo = calmo;
		untrack(() => {
			if (modoCalmo) {
				explosoes = [];
				pararLoop();
				canvas?.getContext('2d')?.clearRect(0, 0, LARGURA_PALCO, ALTURA_PALCO);
				return;
			}
			if (ativo || explosoes.length > 0) {
				garantirLoop();
			} else {
				pararLoop();
				canvas?.getContext('2d')?.clearRect(0, 0, LARGURA_PALCO, ALTURA_PALCO);
			}
		});
	});

	onMount(() => {
		const aoVisibilidade = () => {
			if (document.hidden) {
				pararLoop();
			} else {
				garantirLoop();
			}
		};
		document.addEventListener('visibilitychange', aoVisibilidade);
		garantirLoop();
		return () => {
			document.removeEventListener('visibilitychange', aoVisibilidade);
			pararLoop();
		};
	});
</script>

{#if !calmo}
	<canvas
		bind:this={canvas}
		class="particulas-palco"
		class:acima-da-cortina={acimaDaCortina}
		width={LARGURA_PALCO}
		height={ALTURA_PALCO}
		aria-hidden="true"
	></canvas>
{/if}

<style>
	.particulas-palco {
		position: absolute;
		inset: 0;
		z-index: 5;
		width: 1280px;
		height: 720px;
		pointer-events: none;
	}

	/* Na frente da cortina (6) e ainda atrás do bandô (8). */
	.particulas-palco.acima-da-cortina {
		z-index: 7;
	}
</style>
