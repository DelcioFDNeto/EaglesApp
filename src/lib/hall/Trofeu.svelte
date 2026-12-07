<script lang="ts">
	import type { Emblema, Forma, Metal } from '$shared/hall/colecao';
	import {
		CAMINHO_DO_EMBLEMA,
		CORES_DO_METAL,
		CORES_DO_PEDESTAL,
		COR_VERMELHA,
		DESLOCAMENTO_DA_FORMA,
		PARTES_DA_FORMA,
		type Parte
	} from './desenho';

	let {
		forma,
		emblema,
		metal,
		largura = 64,
		rotulo = undefined
	}: {
		forma: Forma;
		emblema: Emblema;
		metal: Metal;
		largura?: number;
		/** Sem rótulo, o desenho é decorativo (quem o envolve dá o nome). */
		rotulo?: string;
	} = $props();

	// Um id por troféu: o gradiente e o recorte de um não podem vazar para outro na mesma tela.
	const uid = $props.id();
	const idMetal = `${uid}-metal`;
	const idCorpo = `${uid}-corpo`;

	const cores = $derived(CORES_DO_METAL[metal]);
	const partes = $derived(PARTES_DA_FORMA[forma]);
	const corpo = $derived(partes.find((p) => p.preenchimento === 'metal')?.d ?? '');

	function preenchimento(p: Parte): string {
		switch (p.preenchimento) {
			case 'metal':
				return `url(#${idMetal})`;
			case 'acento':
				return cores.acento;
			case 'vermelho':
				return COR_VERMELHA;
			case 'pedestal':
				return CORES_DO_PEDESTAL.preenchimento;
			default:
				return 'none';
		}
	}

	function traco(p: Parte): string {
		switch (p.traco) {
			case 'acento':
				return cores.acento;
			case 'sombra':
				return cores.sombra;
			case 'pedestal':
				return CORES_DO_PEDESTAL.traco;
			default:
				return 'none';
		}
	}

	// As alças da taça são grossas e arredondadas; o friso interno, médio; a borda da base, fina.
	const ESPESSURA: Record<Parte['traco'], number | undefined> = {
		acento: 3,
		sombra: 1.5,
		pedestal: 1,
		nenhum: undefined
	};
</script>

<svg
	class="trofeu"
	viewBox="0 0 64 80"
	width={largura}
	height={largura * 1.25}
	aria-hidden={rotulo ? undefined : 'true'}
	role={rotulo ? 'img' : undefined}
	aria-label={rotulo}
>
	<defs>
		<linearGradient id={idMetal} x1="0" y1="0" x2="1" y2="1">
			{#each cores.paradas as [posicao, cor] (posicao)}
				<stop offset={posicao} stop-color={cor} />
			{/each}
		</linearGradient>
		<clipPath id={idCorpo}><path d={corpo} /></clipPath>
	</defs>
	{#each partes as p (p.d)}
		<path
			d={p.d}
			fill={preenchimento(p)}
			stroke={traco(p)}
			stroke-width={ESPESSURA[p.traco]}
			stroke-linecap={p.traco === 'acento' ? 'round' : undefined}
		/>
	{/each}
	<path
		d={CAMINHO_DO_EMBLEMA[emblema]}
		transform={DESLOCAMENTO_DA_FORMA[forma]}
		fill="none"
		stroke={cores.gravura}
		stroke-width="2.2"
		stroke-linejoin="round"
		stroke-linecap="round"
	/>
	<!-- O brilho que passa pelo corpo. Fica parado (fora do corpo, invisível) até quem
	     envolve o troféu ligar `--brilho: running`; `--brilho-atraso` desencontra os troféus. -->
	<g clip-path="url(#{idCorpo})">
		<rect class="brilho" x="-24" y="-10" width="12" height="100" fill="#ffffff" opacity=".5" />
	</g>
</svg>

<style>
	.trofeu {
		display: block;
		overflow: visible;
	}

	.brilho {
		animation: brilho 5s ease-in-out var(--brilho-atraso, 0s) infinite;
		animation-play-state: var(--brilho, paused);
	}

	@keyframes brilho {
		0% {
			transform: translateX(0) skewX(-20deg);
		}
		30%,
		100% {
			transform: translateX(96px) skewX(-20deg);
		}
	}

	:global(.calmo) .brilho {
		animation: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.brilho {
			animation: none;
		}
	}
</style>
