<script lang="ts">
	import { onMount } from 'svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { DURACAO_DA_FESTA, criarPedacos, ondeEsta, type ModoDaFesta } from './pedacos';

	/**
	 * Confete ou penas da águia, uma vez, sobre o espaço de quem usa (que precisa de
	 * `position: relative`). Um canvas só, que para de desenhar e avisa (`aoFim`) quando acaba.
	 * Com movimento reduzido, não aparece.
	 */
	let {
		tipo = 'confete',
		modo = 'jorro',
		origem = { x: 0.5, y: 0.55 },
		quantidade = 70,
		aoFim = undefined
	}: {
		tipo?: 'confete' | 'penas';
		modo?: ModoDaFesta;
		/** De onde sai o jorro, em fração da largura e da altura. */
		origem?: { x: number; y: number };
		quantidade?: number;
		aoFim?: () => void;
	} = $props();

	const CORES = ['#ef5a66', '#f2c14e', '#f9a8d4', '#8ab4ff', '#6ee7b7', '#fff6ea'];
	const PENAS = ['/arte/pena.webp', '/arte/pena-clara.webp'];

	let tela: HTMLCanvasElement | undefined = $state();

	async function baixarPenas(): Promise<HTMLImageElement[]> {
		const imagens = PENAS.map((src) => Object.assign(new Image(), { src }));
		await Promise.all(imagens.map((i) => i.decode()));
		return imagens;
	}

	onMount(() => {
		const pincel = tela?.getContext('2d');
		if (!tela || !pincel || movimentoReduzido()) {
			aoFim?.();
			return;
		}
		let quadro = 0;
		let acabou = false;

		async function comecar(tela: HTMLCanvasElement, pincel: CanvasRenderingContext2D) {
			const penas = tipo === 'penas' ? await baixarPenas().catch(() => null) : null;
			if (acabou) return;
			const largura = tela.clientWidth;
			const altura = tela.clientHeight;
			// Além de 2x ninguém nota a diferença, e o celular pinta muito mais.
			const escala = Math.min(2, window.devicePixelRatio || 1);
			tela.width = Math.round(largura * escala);
			tela.height = Math.round(altura * escala);
			const pedacos = criarPedacos(modo, quantidade, { largura, altura }, origem);
			let inicio = 0;

			function desenhar(agora: number) {
				inicio ||= agora;
				const ms = agora - inicio;
				pincel.setTransform(1, 0, 0, 1, 0, 0);
				pincel.clearRect(0, 0, tela.width, tela.height);
				if (ms >= DURACAO_DA_FESTA) {
					aoFim?.();
					return;
				}
				for (const p of pedacos) {
					const { x, y, angulo, tombo, opacidade } = ondeEsta(p, ms);
					if (y > altura + 40) continue;
					const cos = Math.cos(angulo) * escala;
					const sen = Math.sin(angulo) * escala;
					pincel.globalAlpha = opacidade;
					if (penas) {
						pincel.setTransform(cos, sen, -sen, cos, x * escala, y * escala);
						const alto = 58 * p.tamanho;
						const pena = penas[p.sorte < 0.6 ? 0 : 1]!;
						const largo = (alto * pena.naturalWidth) / pena.naturalHeight;
						pincel.drawImage(pena, -largo / 2, -alto / 2, largo, alto);
					} else {
						// O papel mostra a frente e o verso enquanto cai.
						pincel.setTransform(cos * tombo, sen * tombo, -sen, cos, x * escala, y * escala);
						pincel.fillStyle = CORES[Math.floor(p.sorte * CORES.length)]!;
						pincel.fillRect(-4.5 * p.tamanho, -6.5 * p.tamanho, 9 * p.tamanho, 13 * p.tamanho);
					}
				}
				quadro = requestAnimationFrame(desenhar);
			}
			quadro = requestAnimationFrame(desenhar);
		}

		void comecar(tela, pincel);
		return () => {
			acabou = true;
			cancelAnimationFrame(quadro);
		};
	});
</script>

<canvas bind:this={tela} aria-hidden="true"></canvas>

<style>
	canvas {
		position: absolute;
		inset: 0;
		z-index: 3;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
