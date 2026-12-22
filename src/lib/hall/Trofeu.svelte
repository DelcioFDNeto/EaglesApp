<script lang="ts">
	import {
		ehFormaExclusiva,
		type Emblema,
		type Forma,
		type FormaGenerica,
		type Metal
	} from '$shared/hall/colecao';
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
	const idEnigmaEsq = `${uid}-enigma-esq`;
	const idEnigmaDir = `${uid}-enigma-dir`;
	const idEnigmaPrata = `${uid}-enigma-prata`;
	const idEnigmaTeal = `${uid}-enigma-teal`;
	const idEnigmaTealBrilho = `${uid}-enigma-teal-brilho`;
	const idEnigmaGrafite = `${uid}-enigma-grafite`;
	const idEnigmaRadial = `${uid}-enigma-radial`;
	const idEnigmaPlatina = `${uid}-enigma-platina`;
	const idEnigmaPedestal = `${uid}-enigma-pedestal`;
	const idBgPrata = `${uid}-bg-prata`;
	const idBgTurquesa = `${uid}-bg-turquesa`;
	const idBgBrilho = `${uid}-bg-brilho`;
	const idBgPedestal = `${uid}-bg-pedestal`;

	const ehEnigma = $derived(forma === 'enigma');
	const ehBibleGames = $derived(forma === 'bible_games');
	const formaGenerica = $derived<FormaGenerica>(ehFormaExclusiva(forma) ? 'medalha' : forma);

	// 9 raios de luz em gota ao redor da cruz do medalhão Bible Games (ângulos simétricos)
	const RAIOS_BIBLE_GAMES = [
		{ ang: 0, r0: 8.2, r1: 17.2, w: 1.32 },
		{ ang: 21, r0: 7.9, r1: 16.4, w: 1.28 },
		{ ang: -21, r0: 7.9, r1: 16.4, w: 1.28 },
		{ ang: 42, r0: 7.6, r1: 15.8, w: 1.22 },
		{ ang: -42, r0: 7.6, r1: 15.8, w: 1.22 },
		{ ang: 63, r0: 7.6, r1: 14.9, w: 1.15 },
		{ ang: -63, r0: 7.6, r1: 14.9, w: 1.15 },
		{ ang: 85, r0: 7.9, r1: 14.3, w: 1.06 },
		{ ang: -85, r0: 7.9, r1: 14.3, w: 1.06 }
	] as const;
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
			<linearGradient
				id={idEnigmaPrata}
				gradientUnits="userSpaceOnUse"
				x1="8"
				y1="10"
				x2="56"
				y2="58"
			>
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
			<clipPath id={idEnigmaEsq}>
				<rect x="6" y="8" width="26" height="52" />
			</clipPath>
			<clipPath id={idEnigmaDir}>
				<rect x="32" y="8" width="26" height="52" />
			</clipPath>
		</defs>

		<!-- Base arquitetônica em obsidiana, cromo e friso verde-petróleo -->
		<path d="M21 57 Q32 63 43 57 L45 68 H19 Z" fill="url(#{idEnigmaPedestal})" />
		<path
			d="M16 68 H48 L51 78 H13 Z"
			fill="url(#{idEnigmaPedestal})"
			stroke="#434b55"
			stroke-width="0.9"
		/>
		<line
			x1="17"
			y1="68.5"
			x2="47"
			y2="68.5"
			stroke="url(#{idEnigmaPrata})"
			stroke-width="1.5"
			stroke-linecap="round"
		/>
		<line
			x1="15.5"
			y1="73"
			x2="48.5"
			y2="73"
			stroke="#189c8d"
			stroke-width="1.3"
			stroke-linecap="round"
			opacity="0.9"
		/>
		<line
			x1="13.5"
			y1="77.5"
			x2="50.5"
			y2="77.5"
			stroke="url(#{idEnigmaPrata})"
			stroke-width="1.3"
			stroke-linecap="round"
		/>

		<!-- Aro externo prateado chanfrado -->
		<circle
			cx="32"
			cy="34"
			r="26"
			fill="url(#{idEnigmaPrata})"
			stroke="#525861"
			stroke-width="0.8"
		/>
		<circle cx="32" cy="34" r="24.5" fill="#181c20" />

		<!-- Facetas geométricas internas (esmalte verde-petróleo à esquerda; grafite, titânio e platina à direita) -->
		<g clip-path="url(#{idCorpo})">
			<!-- Metade esquerda: esmalte verde-petróleo brilhante -->
			<rect x="6" y="8" width="26" height="52" fill="url(#{idEnigmaTeal})" />
			<rect x="6" y="8" width="26" height="52" fill="url(#{idEnigmaTealBrilho})" />

			<!-- Metade direita superior (triângulo topo + losango superior): grafite escovado -->
			<polygon
				points="32,8 58,8 58,20.2 45.42,32.78 33.95,21.31 32,23.26"
				fill="url(#{idEnigmaGrafite})"
			/>
			<!-- Metade direita centro: cunha de titânio escovado radial -->
			<polygon points="32,23.26 33.95,21.31 45.42,32.78 32,46.2" fill="url(#{idEnigmaRadial})" />
			<!-- Metade direita inferior: platina prateada clara -->
			<polygon points="32,46.2 58,20.2 58,60 32,60" fill="url(#{idEnigmaPlatina})" />

			<!-- Nervuras da metade esquerda: recortadas exatamente em x <= 32 e terminadas em butt nos encontros (sem rebarbas) -->
			<g clip-path="url(#{idEnigmaEsq})">
				<g fill="none" stroke="#0c1518" stroke-width="2.6" stroke-linecap="butt" opacity="0.48">
					<line x1="21.02" y1="8.87" x2="32.9" y2="20.75" />
					<line x1="29.32" y1="17.16" x2="17.54" y2="28.94" />
					<line x1="8.09" y1="19.48" x2="32.9" y2="44.29" />
					<line x1="22.85" y1="34.24" x2="8.09" y2="49.01" />
				</g>
				<g fill="none" stroke="url(#{idEnigmaPrata})" stroke-width="1.8" stroke-linecap="butt">
					<line x1="21.02" y1="8.87" x2="32.9" y2="20.75" />
					<line x1="29.32" y1="17.16" x2="17.54" y2="28.94" />
					<line x1="8.09" y1="19.48" x2="32.9" y2="44.29" />
					<line x1="22.85" y1="34.24" x2="8.09" y2="49.01" />
				</g>
			</g>

			<!-- Nervuras da metade direita: recortadas exatamente em x >= 32 e terminadas em butt nos encontros (sem rebarbas) -->
			<g clip-path="url(#{idEnigmaDir})">
				<g fill="none" stroke="#11161a" stroke-width="2.6" stroke-linecap="butt" opacity="0.48">
					<line x1="31.1" y1="24.16" x2="45.66" y2="9.6" />
					<line x1="33.95" y1="21.31" x2="45.42" y2="32.78" />
					<line x1="31.1" y1="47.1" x2="56.89" y2="21.31" />
				</g>
				<g fill="none" stroke="url(#{idEnigmaPrata})" stroke-width="1.8" stroke-linecap="butt">
					<line x1="31.1" y1="24.16" x2="45.66" y2="9.6" />
					<line x1="33.95" y1="21.31" x2="45.42" y2="32.78" />
					<line x1="31.1" y1="47.1" x2="56.89" y2="21.31" />
				</g>
			</g>

			<!-- Espinha central vertical sobreposta por último (userSpaceOnUse garante o gradiente metálico) -->
			<line x1="32" y1="8" x2="32" y2="60" stroke="#11161a" stroke-width="2.8" opacity="0.48" />
			<line x1="32" y1="8" x2="32" y2="60" stroke="url(#{idEnigmaPrata})" stroke-width="1.95" />

			<!-- Brilho especular suave animado na estante -->
			<rect class="brilho" x="-24" y="-10" width="12" height="100" fill="#ffffff" opacity=".45" />
		</g>

		<!-- Friso interno metálico do aro -->
		<circle
			cx="32"
			cy="34"
			r="24.2"
			fill="none"
			stroke="url(#{idEnigmaPrata})"
			stroke-width="0.9"
		/>
		<circle
			cx="32"
			cy="34"
			r="24.2"
			fill="none"
			stroke="#ffffff"
			stroke-width="0.45"
			opacity="0.5"
		/>
	{:else if ehBibleGames}
		<!-- Modelo 2D exclusivo do Bible Games: medalhão prata, esmalte turquesa, raios, Bíblia aberta e cruz 3D -->
		<defs>
			<linearGradient id={idBgPrata} gradientUnits="userSpaceOnUse" x1="8" y1="10" x2="56" y2="58">
				<stop offset="0" stop-color="#ffffff" />
				<stop offset="0.32" stop-color="#dde2e7" />
				<stop offset="0.68" stop-color="#9aa2ab" />
				<stop offset="1" stop-color="#d4d9df" />
			</linearGradient>
			<radialGradient id={idBgTurquesa} cx="0.38" cy="0.32" r="0.78">
				<stop offset="0" stop-color="#5cc2cd" />
				<stop offset="0.55" stop-color="#3da3b0" />
				<stop offset="1" stop-color="#2a7e8a" />
			</radialGradient>
			<linearGradient id={idBgBrilho} x1="0" y1="0" x2="0.8" y2="0.9">
				<stop offset="0" stop-color="#ffffff" stop-opacity="0.28" />
				<stop offset="0.45" stop-color="#ffffff" stop-opacity="0.04" />
				<stop offset="1" stop-color="#000000" stop-opacity="0.08" />
			</linearGradient>
			<linearGradient id={idBgPedestal} x1="0" y1="0" x2="1" y2="0">
				<stop offset="0" stop-color="#101419" />
				<stop offset="0.45" stop-color="#28303a" />
				<stop offset="0.62" stop-color="#1a2027" />
				<stop offset="1" stop-color="#0e1216" />
			</linearGradient>
			<clipPath id={idCorpo}>
				<circle cx="32" cy="34" r="24.2" />
			</clipPath>
		</defs>

		<!-- Base arquitetônica em obsidiana, cromo e friso turquesa -->
		<path d="M21 57 Q32 63 43 57 L45 68 H19 Z" fill="url(#{idBgPedestal})" />
		<path
			d="M16 68 H48 L51 78 H13 Z"
			fill="url(#{idBgPedestal})"
			stroke="#434b55"
			stroke-width="0.9"
		/>
		<line
			x1="17"
			y1="68.5"
			x2="47"
			y2="68.5"
			stroke="url(#{idBgPrata})"
			stroke-width="1.5"
			stroke-linecap="round"
		/>
		<line
			x1="15.5"
			y1="73"
			x2="48.5"
			y2="73"
			stroke="#45b8c4"
			stroke-width="1.3"
			stroke-linecap="round"
			opacity="0.95"
		/>
		<line
			x1="13.5"
			y1="77.5"
			x2="50.5"
			y2="77.5"
			stroke="url(#{idBgPrata})"
			stroke-width="1.3"
			stroke-linecap="round"
		/>

		<!-- Aro externo prateado chanfrado -->
		<circle cx="32" cy="34" r="26" fill="url(#{idBgPrata})" stroke="#525861" stroke-width="0.8" />
		<circle cx="32" cy="34" r="24.5" fill="#182024" />

		<!-- Conteúdo do medalhão recortado dentro do esmalte turquesa -->
		<g clip-path="url(#{idCorpo})">
			<circle cx="32" cy="34" r="24.4" fill="url(#{idBgTurquesa})" />
			<circle cx="32" cy="34" r="24.4" fill="url(#{idBgBrilho})" />

			<!-- 9 raios de luz em gota arredondada ao redor da cruz -->
			<g transform="translate(32 29.9)">
				{#each RAIOS_BIBLE_GAMES as raio (raio.ang)}
					{@const len = raio.r1 - raio.r0}
					{@const yArco = -(raio.r1 - raio.w)}
					<path
						d="M0 {-raio.r0} Q{raio.w * 0.72} {-(
							raio.r0 +
							len * 0.56
						)} {raio.w} {yArco} A{raio.w} {raio.w} 0 0 0 {-raio.w} {yArco} Q{-raio.w * 0.72} {-(
							raio.r0 +
							len * 0.56
						)} 0 {-raio.r0} Z"
						transform="rotate({raio.ang})"
						fill="#eef8fa"
						stroke="#1e2428"
						stroke-width="0.62"
						stroke-linejoin="round"
					/>
				{/each}
			</g>

			<!-- Estrelinhas e pontinhos de brilho ao redor dos raios -->
			<g stroke="#1e2428" stroke-width="0.62" stroke-linecap="round" fill="none">
				<path d="M23.3 15.8 H25.1 M24.2 14.9 V16.7" />
				<path d="M38.9 15.8 H40.7 M39.8 14.9 V16.7" />
				<path d="M16.8 24.4 H18.5 M17.65 23.55 V25.25" />
				<path d="M45.5 24.4 H47.2 M46.35 23.55 V25.25" />
				<path d="M18.1 31.1 H19.7 M18.9 30.3 V31.9" />
				<path d="M44.5 30.5 L45.8 31.8 M45.8 30.5 L44.5 31.8" />
			</g>
			<g fill="#1e2428">
				<circle cx="27.8" cy="14.5" r="0.45" />
				<circle cx="35.3" cy="14.3" r="0.52" />
				<circle cx="20.1" cy="20.1" r="0.45" />
				<circle cx="43.9" cy="20.1" r="0.48" />
			</g>

			<!-- Bíblia aberta (capa escura, traços laterais, páginas claras e linhas de texto) -->
			<path
				d="M32 41.4 Q26 40.3 18.2 41.8 L21.4 30.2 Q26.5 29.1 32 31.4 Q37.5 29.1 42.6 30.2 L45.8 41.8 Q38 40.3 32 41.4 Z"
				fill="#1e2327"
				stroke="#15191c"
				stroke-width="0.45"
				stroke-linejoin="round"
			/>
			<line
				x1="17.3"
				y1="39.8"
				x2="19.1"
				y2="33.4"
				stroke="#1e2327"
				stroke-width="0.55"
				stroke-linecap="round"
			/>
			<line
				x1="46.7"
				y1="39.8"
				x2="44.9"
				y2="33.4"
				stroke="#1e2327"
				stroke-width="0.55"
				stroke-linecap="round"
			/>
			<!-- Páginas abertas -->
			<path
				d="M31.3 38.9 Q26.6 37.9 21.0 39.2 L22.9 30.5 Q27.2 29.7 31.3 31.4 Z"
				fill="#f2fafb"
				stroke="#1e2327"
				stroke-width="0.42"
				stroke-linejoin="round"
			/>
			<path
				d="M32.7 38.9 Q37.4 37.9 43.0 39.2 L41.1 30.5 Q36.8 29.7 32.7 31.4 Z"
				fill="#f2fafb"
				stroke="#1e2327"
				stroke-width="0.42"
				stroke-linejoin="round"
			/>
			<!-- Folhas empilhadas na base -->
			<path
				d="M31.4 40.1 Q26.2 39.0 19.8 40.4"
				fill="none"
				stroke="#dceff2"
				stroke-width="0.72"
				stroke-linecap="round"
			/>
			<path
				d="M32.6 40.1 Q37.8 39.0 44.2 40.4"
				fill="none"
				stroke="#dceff2"
				stroke-width="0.72"
				stroke-linecap="round"
			/>
			<!-- Capitular turquesa na página esquerda -->
			<rect
				x="23.5"
				y="31.3"
				width="2.2"
				height="2.2"
				rx="0.25"
				fill="#3da3b0"
				stroke="#1e2327"
				stroke-width="0.35"
			/>
			<!-- Linhas de escrita nas duas páginas -->
			<g fill="none" stroke="#22282d" stroke-width="0.48" stroke-linecap="round">
				<path d="M26.6 31.8 Q28.6 31.5 30.2 32.0" />
				<path d="M26.5 33.1 Q28.6 32.8 30.2 33.3" />
				<path d="M23.1 34.4 Q26.7 33.9 30.2 34.6" />
				<path d="M22.8 35.7 Q26.6 35.2 30.1 35.9" />
				<path d="M22.5 37.0 Q26.4 36.5 29.9 37.2" />
				<path d="M33.8 32.0 Q36.8 31.5 39.9 31.8" />
				<path d="M33.8 33.3 Q37.0 32.8 40.2 33.1" />
				<path d="M33.8 34.6 Q37.2 34.0 40.6 34.4" />
				<path d="M33.9 35.9 Q37.4 35.2 41.0 35.7" />
				<path d="M34.1 37.2 Q37.6 36.5 41.2 37.0" />
			</g>

			<!-- Cruz 3D branca em alto-relevo sobre a lombada -->
			<path
				d="M30.1 22.1 H34.5 V25.1 H37.9 V29.1 H34.5 V36.8 H30.1 V29.1 H26.7 V25.1 H30.1 Z"
				fill="#1d2226"
			/>
			<path
				d="M30.4 22.4 H33.6 V25.3 H37.0 V28.3 H33.6 V35.9 H30.4 V28.3 H27.0 V25.3 H30.4 Z"
				fill="#ffffff"
				stroke="#23292e"
				stroke-width="0.55"
				stroke-linejoin="round"
			/>

			<!-- Tipografia vetorial oficial: BiBLE (com livrinho branco no B e pingo redondo no i) -->
			<g fill="#202428">
				<!-- B (1º) -->
				<path
					fill-rule="evenodd"
					d="M19.2 43.3 H22.8 C24.1 43.3 24.8 44.0 24.8 45.0 C24.8 45.8 24.4 46.3 23.8 46.5 C24.5 46.8 25.0 47.4 25.0 48.3 C25.0 49.5 24.2 50.2 22.8 50.2 H19.2 Z M20.9 44.5 V46.0 H22.4 C22.9 46.0 23.2 45.7 23.2 45.25 C23.2 44.8 22.9 44.5 22.4 44.5 Z M20.9 47.1 V48.9 H22.5 C23.1 48.9 23.4 48.6 23.4 48.0 C23.4 47.4 23.1 47.1 22.5 47.1 Z"
				/>
				<!-- i (haste + pingo circular) -->
				<rect x="26.0" y="45.5" width="1.8" height="4.7" rx="0.2" />
				<circle cx="26.9" cy="44.2" r="1.05" />
				<!-- B (2º) -->
				<path
					fill-rule="evenodd"
					d="M28.9 43.3 H32.5 C33.8 43.3 34.5 44.0 34.5 45.0 C34.5 45.8 34.1 46.3 33.5 46.5 C34.2 46.8 34.7 47.4 34.7 48.3 C34.7 49.5 33.9 50.2 32.5 50.2 H28.9 Z M30.6 44.5 V46.0 H32.1 C32.6 46.0 32.9 45.7 32.9 45.25 C32.9 44.8 32.6 44.5 32.1 44.5 Z M30.6 47.1 V48.9 H32.2 C32.8 48.9 33.1 48.6 33.1 48.0 C33.1 47.4 32.8 47.1 32.2 47.1 Z"
				/>
				<!-- L -->
				<path d="M35.7 43.3 H37.5 V48.7 H40.1 V50.2 H35.7 Z" />
				<!-- E -->
				<path d="M40.9 43.3 H45.3 V44.7 H42.7 V46.0 H44.9 V47.4 H42.7 V48.8 H45.4 V50.2 H40.9 Z" />
			</g>
			<!-- Mini Bíblia aberta dentro da alça superior do primeiro B -->
			<path
				d="M21.0 44.7 L21.95 44.9 V45.95 L21.0 45.75 Z M23.0 44.7 L22.05 44.9 V45.95 L23.0 45.75 Z"
				fill="#f3fbfc"
			/>

			<!-- Tipografia vetorial oficial: G A M E S -->
			<g fill="#202428">
				<!-- G -->
				<path
					d="M25.6 52.0 C25.4 51.6 25.0 51.4 24.5 51.4 C23.7 51.4 23.2 51.9 23.2 52.6 C23.2 53.3 23.7 53.8 24.5 53.8 C25.2 53.8 25.7 53.4 25.7 52.7 V52.4 H24.5 V52.9 H25.1 C25.0 53.2 24.8 53.3 24.5 53.3 C24.0 53.3 23.7 53.0 23.7 52.6 C23.7 52.2 24.0 51.9 24.5 51.9 C24.8 51.9 25.0 52.0 25.1 52.2 Z"
				/>
				<!-- A -->
				<path
					fill-rule="evenodd"
					d="M27.3 53.8 H27.9 L28.1 53.2 H29.1 L29.3 53.8 H29.9 L28.9 51.4 H28.3 Z M28.3 52.7 L28.6 51.9 L28.9 52.7 Z"
				/>
				<!-- M -->
				<path
					d="M31.3 53.8 V51.4 H31.9 L32.6 52.8 L33.3 51.4 H33.9 V53.8 H33.35 V52.3 L32.8 53.4 H32.4 L31.85 52.3 V53.8 Z"
				/>
				<!-- E -->
				<path
					d="M35.5 53.8 V51.4 H37.3 V51.9 H36.05 V52.35 H37.1 V52.85 H36.05 V53.3 H37.35 V53.8 Z"
				/>
				<!-- S -->
				<path
					d="M38.8 53.3 C39.0 53.6 39.4 53.8 39.9 53.8 C40.5 53.8 40.9 53.5 40.9 53.05 C40.9 52.6 40.6 52.4 40.0 52.3 C39.5 52.2 39.4 52.15 39.4 52.0 C39.4 51.9 39.55 51.8 39.8 51.8 C40.1 51.8 40.3 51.9 40.45 52.1 L40.85 51.75 C40.6 51.5 40.3 51.4 39.8 51.4 C39.25 51.4 38.85 51.7 38.85 52.1 C38.85 52.55 39.2 52.7 39.75 52.8 C40.2 52.9 40.35 52.95 40.35 53.1 C40.35 53.25 40.2 53.35 39.9 53.35 C39.55 53.35 39.3 53.2 39.15 53.0 Z"
				/>
			</g>

			<!-- Brilho especular suave animado na estante -->
			<rect class="brilho" x="-24" y="-10" width="12" height="100" fill="#ffffff" opacity=".42" />
		</g>

		<!-- Friso interno metálico do aro -->
		<circle cx="32" cy="34" r="24.2" fill="none" stroke="url(#{idBgPrata})" stroke-width="0.9" />
		<circle
			cx="32"
			cy="34"
			r="24.2"
			fill="none"
			stroke="#ffffff"
			stroke-width="0.45"
			opacity="0.5"
		/>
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
