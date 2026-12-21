<script lang="ts">
	import { ehFormaExclusiva, type Emblema, type Forma, type FormaGenerica, type Metal } from '$shared/hall/colecao';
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
	const idEnigmaPrata = `${uid}-enigma-prata`;
	const idEnigmaTeal = `${uid}-enigma-teal`;
	const idEnigmaTealBrilho = `${uid}-enigma-teal-brilho`;
	const idEnigmaGrafite = `${uid}-enigma-grafite`;
	const idEnigmaRadial = `${uid}-enigma-radial`;
	const idEnigmaPlatina = `${uid}-enigma-platina`;
	const idEnigmaPedestal = `${uid}-enigma-pedestal`;

	const ehEnigma = $derived(forma === 'enigma');
	const formaGenerica = $derived<FormaGenerica>(ehFormaExclusiva(forma) ? 'medalha' : forma);
	const cores = $derived(CORES_DO_METAL[metal]);
	const partes = $derived(PARTES_DA_FORMA[formaGenerica]);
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
	{#if ehEnigma}
		<!-- Modelo 2D exclusivo do Enigma: medalhão geométrico prateado, esmalte verde-petróleo, grafite e platina -->
		<defs>
			<linearGradient id={idEnigmaPrata} x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#ffffff" />
				<stop offset="0.32" stop-color="#dde2e7" />
				<stop offset="0.68" stop-color="#9aa2ab" />
				<stop offset="1" stop-color="#d4d9df" />
			</linearGradient>
			<linearGradient id={idEnigmaTeal} x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#196b63" />
				<stop offset="0.45" stop-color="#064e48" />
				<stop offset="1" stop-color="#033833" />
			</linearGradient>
			<linearGradient id={idEnigmaTealBrilho} x1="0" y1="0" x2="0.85" y2="0.85">
				<stop offset="0" stop-color="#6cc7be" stop-opacity="0.36" />
				<stop offset="0.48" stop-color="#1f7b72" stop-opacity="0.06" />
				<stop offset="1" stop-color="#000000" stop-opacity="0" />
			</linearGradient>
			<linearGradient id={idEnigmaGrafite} x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#5d6066" />
				<stop offset="0.55" stop-color="#484a50" />
				<stop offset="1" stop-color="#383a3f" />
			</linearGradient>
			<radialGradient id={idEnigmaRadial} cx="0.22" cy="0.54" r="0.82">
				<stop offset="0" stop-color="#767980" />
				<stop offset="0.48" stop-color="#47494f" />
				<stop offset="1" stop-color="#2f3136" />
			</radialGradient>
			<linearGradient id={idEnigmaPlatina} x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#f0f2f5" />
				<stop offset="0.52" stop-color="#d1d5db" />
				<stop offset="1" stop-color="#aeb4bc" />
			</linearGradient>
			<linearGradient id={idEnigmaPedestal} x1="0" y1="0" x2="1" y2="0">
				<stop offset="0" stop-color="#101419" />
				<stop offset="0.45" stop-color="#28303a" />
				<stop offset="0.62" stop-color="#1a2027" />
				<stop offset="1" stop-color="#0e1216" />
			</linearGradient>
			<clipPath id={idCorpo}>
				<circle cx="32" cy="34" r="24.2" />
			</clipPath>
		</defs>

		<!-- Base arquitetônica em obsidiana, cromo e friso verde-petróleo -->
		<path d="M21 57 Q32 63 43 57 L45 68 H19 Z" fill="url(#{idEnigmaPedestal})" />
		<path d="M16 68 H48 L51 78 H13 Z" fill="url(#{idEnigmaPedestal})" stroke="#434b55" stroke-width="0.9" />
		<line x1="17" y1="68.5" x2="47" y2="68.5" stroke="url(#{idEnigmaPrata})" stroke-width="1.5" stroke-linecap="round" />
		<line x1="15.5" y1="73" x2="48.5" y2="73" stroke="#189c8d" stroke-width="1.3" stroke-linecap="round" opacity="0.9" />
		<line x1="13.5" y1="77.5" x2="50.5" y2="77.5" stroke="url(#{idEnigmaPrata})" stroke-width="1.3" stroke-linecap="round" />

		<!-- Aro externo prateado chanfrado -->
		<circle cx="32" cy="34" r="26" fill="url(#{idEnigmaPrata})" stroke="#525861" stroke-width="0.8" />
		<circle cx="32" cy="34" r="24.5" fill="#181c20" />

		<!-- Facetas geométricas internas (esmalte verde-petróleo à esquerda; grafite, titânio e platina à direita) -->
		<g clip-path="url(#{idCorpo})">
			<!-- Metade esquerda: esmalte verde-petróleo brilhante -->
			<rect x="6" y="8" width="26" height="52" fill="url(#{idEnigmaTeal})" />
			<rect x="6" y="8" width="26" height="52" fill="url(#{idEnigmaTealBrilho})" />

			<!-- Metade direita superior (triângulo topo + losango superior): grafite escovado -->
			<polygon points="32,8 58,8 58,20 45.4,32.8 34,21.3 32,23.3" fill="url(#{idEnigmaGrafite})" />
			<!-- Metade direita centro: cunha de titânio escovado radial -->
			<polygon points="32,23.3 34,21.3 45.4,32.8 32,46.2" fill="url(#{idEnigmaRadial})" />
			<!-- Metade direita inferior: platina prateada clara -->
			<polygon points="32,46.2 58,20.2 58,60 32,60" fill="url(#{idEnigmaPlatina})" />

			<!-- Sombra sutil de chanfro sob as nervuras metálicas -->
			<g fill="none" stroke="#11161a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.48">
				<line x1="32" y1="8.5" x2="32" y2="59.5" />
				<line x1="24.4" y1="12.2" x2="32" y2="19.8" />
				<line x1="29.3" y1="17.2" x2="17.5" y2="28.9" />
				<line x1="11.7" y1="23.1" x2="32" y2="43.4" />
				<line x1="22.8" y1="34.2" x2="11.9" y2="45.2" />
				<line x1="32" y1="23.3" x2="42" y2="13.2" />
				<line x1="34" y1="21.3" x2="45.4" y2="32.8" />
				<line x1="32" y1="46.2" x2="53.2" y2="25" />
			</g>

			<!-- Nervuras geométricas oficiais em metal prateado chanfrado -->
			<g fill="none" stroke="url(#{idEnigmaPrata})" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
				<line x1="32" y1="8.5" x2="32" y2="59.5" />
				<line x1="24.4" y1="12.2" x2="32" y2="19.8" />
				<line x1="29.3" y1="17.2" x2="17.5" y2="28.9" />
				<line x1="11.7" y1="23.1" x2="32" y2="43.4" />
				<line x1="22.8" y1="34.2" x2="11.9" y2="45.2" />
				<line x1="32" y1="23.3" x2="42" y2="13.2" />
				<line x1="34" y1="21.3" x2="45.4" y2="32.8" />
				<line x1="32" y1="46.2" x2="53.2" y2="25" />
			</g>

			<!-- Brilho especular suave animado na estante -->
			<rect class="brilho" x="-24" y="-10" width="12" height="100" fill="#ffffff" opacity=".45" />
		</g>

		<!-- Friso interno metálico do aro -->
		<circle cx="32" cy="34" r="24.2" fill="none" stroke="#ffffff" stroke-width="0.6" opacity="0.55" />
	{:else}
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
			transform={DESLOCAMENTO_DA_FORMA[formaGenerica]}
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
	{/if}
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
