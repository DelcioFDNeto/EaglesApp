<script lang="ts">
	/**
	 * O palco da cerimônia, portado de `Cerimonia.dc.html`: a parede e o piso, a cortina de
	 * veludo, o bandô com os drapeados e a franja, as abraçadeiras, as luzes da beira do palco e
	 * o holofote que vaga sobre a cortina fechada. Desenhado em 1280×720 e ajustado à tela, com
	 * faixas pretas nas outras proporções. A cena (`children`) fica entre o piso e a cortina; o
	 * que tem z-index acima de 6 aparece por cima da cortina.
	 *
	 * A cortina anima ao abrir e ao fechar, só por `transform` e `opacity`. O recorte em V do pano
	 * preso pela abraçadeira, que o protótipo anima por `clip-path`, é um segundo pano já recortado
	 * por baixo do inteiro: o inteiro some quando a abraçadeira aparece.
	 */
	import type { Snippet } from 'svelte';
	import { untrack } from 'svelte';
	import type { PulsoPalco } from '$shared/hall/aguias-awards';
	import {
		ASSETS_TEMA_STAR_WARS,
		CONFIG_VISUAL_PADRAO,
		misturarHex,
		type ConfigVisualHall
	} from '$shared/hall/visual';
	import { ajustarPalco } from './palco';
	import Palco3D from './Palco3D.svelte';
	import type { DisparoPalco } from './particulas';
	import ParticulasPalco from './ParticulasPalco.svelte';
	import type { Etapa } from './sequencia';

	let {
		aberta,
		calmo,
		instantanea = false,
		pulso = null,
		disparo = null,
		etapa = 'abertura',
		config = CONFIG_VISUAL_PADRAO,
		obterNivelAudio = undefined,
		children
	}: {
		aberta: boolean;
		calmo: boolean;
		/** A troca de `aberta` vai direto ao estado final, sem animar (quando se volta uma etapa). */
		instantanea?: boolean;
		/** Pulso luminoso opcional disparado por reações ao vivo no palco. */
		pulso?: { chave: number; tipo: PulsoPalco } | null;
		/** Explosão física em Canvas/3D sincronizada com revelações e reações ao vivo. */
		disparo?: DisparoPalco | null;
		/** Etapa atual da cerimônia para coreografar holofotes e anéis 3D. */
		etapa?: Etapa['tipo'];
		/** Configuração visual 100% customizável do Estúdio 3D. */
		config?: ConfigVisualHall;
		/** Energia sonora instantânea (0..1) para luzes reativas ao áudio. */
		obterNivelAudio?: () => number;
		children: Snippet;
	} = $props();

	const corCortina = $derived(config.cores.cortina);
	const corCortinaMuitoEscura = $derived(misturarHex(corCortina, '#000000', 0.62));
	const corCortinaEscura = $derived(misturarHex(corCortina, '#000000', 0.34));
	const corCortinaClara = $derived(misturarHex(corCortina, '#ffffff', 0.14));
	const corCortinaBrilho = $derived(misturarHex(corCortina, '#ffffff', 0.28));
	const corOuro = $derived(config.cores.destaque);
	const corOuroBrilho = $derived(config.cores.brilho);
	const corOuroMedio = $derived(misturarHex(corOuro, '#000000', 0.22));
	const corOuroEscuro = $derived(misturarHex(corOuro, '#000000', 0.54));
	const corLuz = $derived(config.luzes.corLuz);
	const corFundo1 = $derived(config.cores.fundoPrimario);
	const corFundo2 = $derived(config.cores.fundoSecundario);
	const modo3DAtivo = $derived(config.efeitos3d.modo !== 'classico');
	const ehStarWars = $derived(config.efeitos3d.cenarioTema === 'star-wars');
	const starWarsAssets = $derived(ehStarWars && config.efeitos3d.usarAssetsTematicos);
	const duracaoCortinaSeg = $derived(
		Math.max(0.45, config.tempos.cortinaMs / 1000 / Math.max(0.5, config.tempos.velocidadeGeral))
	);

	const uid = $props.id();
	const id = (nome: string) => `${nome}-${uid}`;
	const url = (nome: string) => `url(#${id(nome)})`;

	let largura = $state(0);
	let altura = $state(0);
	const ajuste = $derived(ajustarPalco(largura, altura));

	let animacao = $state<'abrir' | 'fechar' | null>(null);
	let anterior = untrack(() => aberta);
	$effect(() => {
		const agora = aberta;
		untrack(() => {
			if (agora === anterior) return;
			anterior = agora;
			animacao = calmo || instantanea ? null : agora ? 'abrir' : 'fechar';
		});
	});

	const SWAGS = [0, 1, 2, 3].map((i) => {
		const x = i * 320;
		return {
			corpo: `M${x} 30Q${x + 160} 150 ${x + 320} 30L${x + 320} 46Q${x + 160} 196 ${x} 46Z`,
			friso: `M${x} 47Q${x + 160} 197 ${x + 320} 47`,
			franja: `M${x} 59Q${x + 160} 209 ${x + 320} 59`
		};
	});
	const SWAG_CORPO = SWAGS.map((s) => s.corpo).join('');
	const SWAG_FRISO = SWAGS.map((s) => s.friso).join('');
	const SWAG_FRANJA = SWAGS.map((s) => s.franja).join('');

	const TABUAS = Array.from(
		{ length: 17 },
		(_, i) => `M${(190 + i * 56.25).toFixed(1)} 0L${i * 80} 180`
	).join('');

	const LUZES = Array.from({ length: 14 }, (_, i) => ({
		x: 150 + i * 75,
		atraso: 0.1 + (i % 5) * 0.12
	}));
</script>

{#snippet pano(lado: 'e' | 'd')}
	{#if starWarsAssets}
		<img
			class="comporta-img"
			src={lado === 'e' ? ASSETS_TEMA_STAR_WARS.portaEsquerda : ASSETS_TEMA_STAR_WARS.portaDireita}
			alt=""
			width="660"
			height="720"
		/>
	{:else}
		<svg viewBox="0 0 660 720" width="660" height="720">
			<use href="#{id(`pano-${lado}`)}" />
		</svg>
	{/if}
{/snippet}

{#snippet amarra()}
	<path
		d="M0 42Q34 62 62 40"
		fill="none"
		stroke={corOuroMedio}
		stroke-width="8"
		stroke-linecap="round"
	/>
	<path
		d="M0 42Q34 62 62 40"
		fill="none"
		stroke={corOuroBrilho}
		stroke-width="2"
		stroke-dasharray="5 6"
		stroke-linecap="round"
	/>
	<circle cx="64" cy="40" r="9" fill={url('ouro')} />
	<path d="M57 48h14l8 64h-30z" fill={url('ouro')} stroke={corOuroEscuro} stroke-width="1.5" />
	<path d="M54 98h20M58 60v46M64 60v48M70 60v46" stroke={corOuroEscuro} stroke-width="1.2" />
{/snippet}

<div class="tela" bind:clientWidth={largura} bind:clientHeight={altura}>
	<div
		class="palco"
		class:calmo
		class:aberta
		class:star-wars={ehStarWars}
		class:star-wars-assets={starWarsAssets}
		class:cortina-3d={config.efeitos3d.cortina3D && !calmo && !ehStarWars}
		class:com-3d={modo3DAtivo}
		data-animacao={animacao}
		style="transform: translate({ajuste.x}px, {ajuste.y}px) scale({ajuste.escala}); --cortina-abrir: {(
			duracaoCortinaSeg * 1.22
		).toFixed(2)}s; --cortina-fechar: {duracaoCortinaSeg.toFixed(
			2
		)}s; --holo-opacidade: {(ehStarWars
			? Math.min(0.45, config.efeitos3d.holograma * 0.24)
			: 0
		).toFixed(3)}"
	>
		<svg class="definicoes" width="0" height="0" aria-hidden="true">
			<defs>
				<linearGradient
					id={id('dobras')}
					gradientUnits="userSpaceOnUse"
					x1="0"
					y1="0"
					x2="72"
					y2="0"
					spreadMethod="repeat"
				>
					<stop offset="0" stop-color={corCortinaMuitoEscura} />
					<stop offset=".18" stop-color={corCortinaEscura} />
					<stop offset=".42" stop-color={corCortinaClara} />
					<stop offset=".5" stop-color={corCortinaBrilho} />
					<stop offset=".62" stop-color={corCortina} />
					<stop offset=".85" stop-color={corCortinaEscura} />
					<stop offset="1" stop-color={corCortinaMuitoEscura} />
				</linearGradient>
				<linearGradient id={id('sombra')} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color="#000000" stop-opacity=".6" />
					<stop offset=".2" stop-color="#000000" stop-opacity="0" />
					<stop offset=".78" stop-color="#000000" stop-opacity=".05" />
					<stop offset="1" stop-color="#000000" stop-opacity=".6" />
				</linearGradient>
				<linearGradient
					id={id('borda-e')}
					gradientUnits="userSpaceOnUse"
					x1="560"
					y1="0"
					x2="660"
					y2="0"
				>
					<stop offset="0" stop-color="#000000" stop-opacity="0" />
					<stop offset="1" stop-color="#000000" stop-opacity=".55" />
				</linearGradient>
				<linearGradient
					id={id('borda-d')}
					gradientUnits="userSpaceOnUse"
					x1="100"
					y1="0"
					x2="0"
					y2="0"
				>
					<stop offset="0" stop-color="#000000" stop-opacity="0" />
					<stop offset="1" stop-color="#000000" stop-opacity=".55" />
				</linearGradient>
				<radialGradient id={id('luz-e')} cx="1" cy="1" r=".9">
					<stop offset="0" stop-color={corLuz} stop-opacity=".28" />
					<stop offset="1" stop-color={corLuz} stop-opacity="0" />
				</radialGradient>
				<radialGradient id={id('luz-d')} cx="0" cy="1" r=".9">
					<stop offset="0" stop-color={corLuz} stop-opacity=".28" />
					<stop offset="1" stop-color={corLuz} stop-opacity="0" />
				</radialGradient>
				<linearGradient id={id('swag')} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color={corCortinaClara} />
					<stop offset=".55" stop-color={corCortina} />
					<stop offset="1" stop-color={corCortinaMuitoEscura} />
				</linearGradient>
				<linearGradient id={id('ouro')} x1="0" y1="0" x2="1" y2="1">
					<stop offset="0" stop-color={corOuroBrilho} />
					<stop offset=".35" stop-color={corOuro} />
					<stop offset=".72" stop-color={corOuroMedio} />
					<stop offset="1" stop-color={corOuroEscuro} />
				</linearGradient>
				<linearGradient id={id('piso')} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color={corFundo1} />
					<stop offset="1" stop-color={corFundo2} />
				</linearGradient>
				<pattern id={id('veludo')} width="6" height="24" patternUnits="userSpaceOnUse">
					<rect width="6" height="24" fill="none" />
					<line
						x1="1"
						y1="0"
						x2="1"
						y2="24"
						stroke="#000000"
						stroke-opacity=".22"
						stroke-width="1"
					/>
					<line
						x1="4"
						y1="0"
						x2="4"
						y2="24"
						stroke="#ffd8d8"
						stroke-opacity=".04"
						stroke-width="1"
					/>
					<line
						x1="0"
						y1="12"
						x2="6"
						y2="12"
						stroke="#000000"
						stroke-opacity=".08"
						stroke-width="1"
					/>
				</pattern>
				<!-- A cabeça da águia (a mesma silhueta do cadastro) recorta o ouro do brasão. -->
				<mask id={id('aguia')}>
					<image href="/arte/aguia-marca-dagua.svg" x="619" y="18" width="42" height="44" />
				</mask>
				{#each ['e', 'd'] as lado (lado)}
					<symbol id={id(`pano-${lado}`)} viewBox="0 0 660 720">
						<rect width="660" height="720" fill={url('dobras')} />
						<rect width="660" height="720" fill={url('veludo')} />
						<rect width="660" height="720" fill={url('sombra')} />
						<rect width="660" height="720" fill={url(`luz-${lado}`)} />
						<rect width="660" height="720" fill={url(`borda-${lado}`)} />
						<rect y="676" width="660" height="9" fill={corOuro} />
						<path d="M0 680.5H660" stroke={corOuroEscuro} stroke-width="5" stroke-dasharray="3 4" />
						<path
							d="M0 698H660"
							stroke={corOuroMedio}
							stroke-width="26"
							stroke-dasharray="2.5 3.5"
						/>
					</symbol>
				{/each}
			</defs>
		</svg>

		{#if starWarsAssets}
			<img
				class="fundo-tematico"
				src={ASSETS_TEMA_STAR_WARS.fundo}
				alt=""
				width="1440"
				height="810"
				aria-hidden="true"
			/>
		{/if}

		<Palco3D {aberta} {etapa} {config} {calmo} {disparo} {obterNivelAudio} />

		<svg class="parede" viewBox="0 0 1280 720" width="1280" height="720" aria-hidden="true">
			<rect width="1280" height="720" fill={url('dobras')} />
			<rect width="1280" height="720" fill={url('sombra')} />
		</svg>

		<svg class="piso" viewBox="0 0 1280 180" width="1280" height="180" aria-hidden="true">
			<polygon points="190,0 1090,0 1280,180 0,180" fill={url('piso')} />
			<path d={TABUAS} stroke="#000000" stroke-opacity=".45" stroke-width="1.5" fill="none" />
			<rect x="0" y="172" width="1280" height="8" fill={corFundo1} />
			<rect x="0" y="171" width="1280" height="1.5" fill={corOuroEscuro} />
		</svg>

		<span class="poca" aria-hidden="true"></span>

		{#if aberta && config.luzes.feixesVolumetricos}
			<span class="feixe esquerdo" class:varrer={animacao === 'abrir'} aria-hidden="true"></span>
			<span class="feixe direito" class:varrer={animacao === 'abrir'} aria-hidden="true"></span>
		{/if}

		<ParticulasPalco
			{aberta}
			{calmo}
			{disparo}
			{config}
			acimaDaCortina={etapa === 'encerramento' || etapa === 'creditos'}
		/>

		{#if pulso && !calmo}
			{#key pulso.chave}
				<span class="pulso-reacao {pulso.tipo}" aria-hidden="true"></span>
			{/key}
		{/if}

		{@render children()}

		<div class="cortina esquerda" aria-hidden="true">
			<div class="pano preso">{@render pano('e')}</div>
			<div class="pano solto">{@render pano('e')}</div>
		</div>
		<div class="cortina direita" aria-hidden="true">
			<div class="pano preso">{@render pano('d')}</div>
			<div class="pano solto">{@render pano('d')}</div>
		</div>

		<svg class="amarra esquerda" viewBox="0 0 100 140" width="100" height="140" aria-hidden="true">
			{@render amarra()}
		</svg>
		<svg class="amarra direita" viewBox="0 0 100 140" width="100" height="140" aria-hidden="true">
			{@render amarra()}
		</svg>

		<svg class="bando" viewBox="0 0 1280 260" width="1280" height="260" aria-hidden="true">
			{#if ehStarWars}
				<!-- Viga blindada espacial de ponte de comando em beskar Eagles com frisos carmesim & ouro -->
				<path d="M0 0H1280V34L1228 60H860L810 44H470L420 60H52L0 34Z" fill="#100509" />
				<path
					d="M0 34L52 60H420L470 44H810L860 60H1228L1280 34"
					fill="none"
					stroke={corOuro}
					stroke-width="2.4"
					stroke-opacity="0.88"
				/>
				<path
					d="M44 46H412M868 46H1236"
					fill="none"
					stroke={config.cores.acento}
					stroke-width="1.8"
					stroke-opacity="0.85"
				/>
				<path d="M0 0H1280V8H0Z" fill="#1e0a11" />
				{#each [220, 420, 860, 1060] as cx (cx)}
					<rect
						x={cx - 24}
						y="16"
						width="48"
						height="4"
						rx="2"
						fill={config.cores.acento}
						opacity="0.85"
					/>
				{/each}
			{:else}
				<rect width="1280" height="40" fill={url('dobras')} />
				<rect width="1280" height="40" fill={url('veludo')} />
				<rect width="1280" height="40" fill={url('sombra')} />
				<path d={SWAG_CORPO} fill={url('swag')} />
				<path d={SWAG_CORPO} fill={url('veludo')} opacity=".85" />
				<path
					d={SWAG_FRANJA}
					fill="none"
					stroke={corOuroMedio}
					stroke-width="22"
					stroke-dasharray="2.5 3.5"
				/>
				<path d={SWAG_FRISO} fill="none" stroke={corOuro} stroke-width="4" />
				<path d="M0 24H74L52 236L28 214L0 242Z" fill={url('dobras')} />
				<path d="M0 24H74L52 236L28 214L0 242Z" fill={url('veludo')} />
				<path
					d="M0 251L28 223L53 245"
					fill="none"
					stroke={corOuroMedio}
					stroke-width="18"
					stroke-dasharray="2.5 3.5"
				/>
				<path d="M1280 24H1206L1228 236L1252 214L1280 242Z" fill={url('dobras')} />
				<path d="M1280 24H1206L1228 236L1252 214L1280 242Z" fill={url('veludo')} />
				<path
					d="M1280 251L1252 223L1227 245"
					fill="none"
					stroke={corOuroMedio}
					stroke-width="18"
					stroke-dasharray="2.5 3.5"
				/>
				<rect y="36" width="1280" height="6" fill={corOuro} />
				<rect y="41" width="1280" height="1.5" fill={corOuroEscuro} />
				{#each [320, 960] as cx (cx)}
					<circle
						{cx}
						cy="38"
						r="16"
						fill={url('ouro')}
						stroke={corOuroEscuro}
						stroke-width="1.5"
					/>
					<circle {cx} cy="38" r="7" fill={corOuroMedio} />
				{/each}
			{/if}
			<!-- O brasão oficial dos Eagles (medalhão 3D da Resistência dos Eagles no tema Star Wars). -->
			<g class="brasao-bando">
				{#if starWarsAssets}
					<circle cx="640" cy="40" r="37" fill="#0a0407" stroke={corOuro} stroke-width="2" />
					<image href={ASSETS_TEMA_STAR_WARS.brasao} x="602" y="2" width="76" height="76" />
				{:else}
					<circle
						cx="640"
						cy="40"
						r="35"
						fill={corCortinaMuitoEscura}
						stroke={url('ouro')}
						stroke-width="5"
					/>
					<circle cx="640" cy="40" r="35" fill={url('veludo')} opacity=".7" />
					<circle
						cx="640"
						cy="40"
						r="29"
						fill="none"
						stroke={corOuroMedio}
						stroke-width="1.2"
						stroke-dasharray="2 2.5"
					/>
					<rect x="619" y="18" width="42" height="44" fill={url('ouro')} mask={url('aguia')} />
				{/if}
			</g>
		</svg>

		{#if ehStarWars && !calmo}
			<span class="scanlines-holo" aria-hidden="true"></span>
		{/if}

		{#if !aberta}
			<span class="holofote" aria-hidden="true"></span>
		{/if}

		{#each LUZES as luz, i (i)}
			<span class="luz" style="left: {luz.x}px; --atraso: {luz.atraso}s" aria-hidden="true"></span>
		{/each}

		{#if !calmo}
			<span class="grao-filme" aria-hidden="true"></span>
		{/if}
	</div>
</div>

<style>
	.tela {
		position: fixed;
		inset: 0;
		overflow: hidden;
		background: #000000;
	}

	.palco {
		position: absolute;
		left: 0;
		top: 0;
		width: 1280px;
		height: 720px;
		overflow: hidden;
		perspective: 1400px;
		transform-origin: 0 0;
		background: radial-gradient(
			ellipse 60% 70% at 50% 40%,
			var(--hall-fundo-2, #3a1219) 0%,
			var(--hall-fundo-1, #1d0b0e) 55%,
			#050203 100%
		);
		color: #f4eeee;
	}

	.palco.com-3d .parede {
		opacity: 0.14;
		mix-blend-mode: soft-light;
	}

	.palco.com-3d .piso {
		opacity: 0.68;
	}

	.palco.star-wars .parede {
		opacity: 0;
	}

	.palco.star-wars .piso {
		opacity: 0.32;
	}

	.fundo-tematico {
		position: absolute;
		inset: 0;
		z-index: 0;
		width: 1280px;
		height: 720px;
		object-fit: cover;
		pointer-events: none;
		user-select: none;
	}

	.comporta-img {
		display: block;
		width: 660px;
		height: 720px;
		object-fit: cover;
		user-select: none;
		filter: brightness(0.76) contrast(1.08);
	}

	.scanlines-holo {
		position: absolute;
		inset: 0;
		z-index: 7;
		pointer-events: none;
		opacity: var(--holo-opacidade, 0.18);
		background: repeating-linear-gradient(
			to bottom,
			rgba(var(--hall-acento-rgb, 56, 232, 255), 0.12) 0px,
			rgba(var(--hall-acento-rgb, 56, 232, 255), 0.12) 1px,
			transparent 1px,
			transparent 4px
		);
		mix-blend-mode: screen;
	}

	@keyframes comportar-abrir-e {
		0% {
			transform: translateX(0);
		}
		12% {
			transform: translateX(-18px);
		}
		100% {
			transform: translateX(-576px);
		}
	}

	@keyframes comportar-abrir-d {
		0% {
			transform: translateX(0);
		}
		12% {
			transform: translateX(18px);
		}
		100% {
			transform: translateX(576px);
		}
	}

	@keyframes comportar-fechar-e {
		from {
			transform: translateX(-576px);
		}
		to {
			transform: translateX(0);
		}
	}

	@keyframes comportar-fechar-d {
		from {
			transform: translateX(576px);
		}
		to {
			transform: translateX(0);
		}
	}

	.definicoes {
		position: absolute;
	}

	.parede {
		position: absolute;
		left: 0;
		top: 0;
		z-index: 2;
		opacity: 0.28;
		pointer-events: none;
	}

	.piso {
		position: absolute;
		left: 0;
		top: 540px;
		z-index: 2;
		pointer-events: none;
	}

	.poca {
		position: absolute;
		left: 390px;
		top: 548px;
		z-index: 2;
		width: 500px;
		height: 130px;
		border-radius: 50%;
		background: radial-gradient(
			ellipse at center,
			rgba(var(--hall-luz-rgb, 255, 224, 170), calc(0.28 * var(--hall-holofotes, 1))),
			rgba(var(--hall-luz-rgb, 255, 224, 170), 0) 70%
		);
		opacity: 0;
		transition: opacity 1s ease;
		pointer-events: none;
	}

	.aberta .poca {
		opacity: 0.7;
	}

	/* Os feixes de luz que varrem o palco quando a cortina abre. */
	.feixe {
		position: absolute;
		top: -40px;
		z-index: 2;
		width: 300px;
		height: 780px;
		transform-origin: 50% 0;
		background: linear-gradient(
			to bottom,
			rgba(var(--hall-luz-rgb, 255, 236, 190), calc(0.26 * var(--hall-holofotes, 1))),
			rgba(var(--hall-luz-rgb, 255, 236, 190), 0) 85%
		);
		clip-path: polygon(42% 0, 58% 0, 100% 100%, 0 100%);
		pointer-events: none;
	}

	.feixe.esquerdo {
		left: 120px;
		transform: rotate(-40deg);
	}

	.feixe.direito {
		left: 860px;
		transform: rotate(40deg);
	}

	.feixe.esquerdo.varrer {
		animation: varrer-e 2.6s ease-in-out 1s both;
	}

	.feixe.direito.varrer {
		animation: varrer-d 2.6s ease-in-out 1s both;
	}

	.cortina {
		position: absolute;
		top: 0;
		z-index: 6;
		width: 660px;
		height: 720px;
	}

	.cortina.esquerda {
		left: -20px;
		transform-origin: 20px 50%;
	}

	.cortina.direita {
		left: 640px;
		transform-origin: 640px 50%;
	}

	.pano {
		position: absolute;
		inset: 0;
	}

	.pano :global(svg) {
		display: block;
	}

	/* O pano preso tem o recorte em V da abraçadeira; o solto, por cima, cobre o recorte
	   enquanto a cortina não está presa. */
	.esquerda .preso {
		clip-path: polygon(0 0, 100% 0, 46% 50%, 100% 100%, 0 100%);
	}

	.direita .preso {
		clip-path: polygon(100% 0, 0 0, 54% 50%, 0 100%, 100% 100%);
	}

	.aberta .cortina {
		transform: scaleX(0.22);
	}

	.aberta .solto {
		opacity: 0;
	}

	[data-animacao='abrir'] .cortina {
		will-change: transform;
		animation: abrir var(--cortina-abrir, 2.2s) cubic-bezier(0.65, 0, 0.25, 1) both;
	}

	.cortina-3d[data-animacao='abrir'] .cortina.esquerda {
		animation-name: abrir-3d-e;
	}

	.cortina-3d[data-animacao='abrir'] .cortina.direita {
		animation-name: abrir-3d-d;
	}

	[data-animacao='abrir'] .solto {
		animation: sumir 0.6s ease-out calc(var(--cortina-abrir, 2.2s) * 0.85) both;
	}

	[data-animacao='fechar'] .cortina {
		will-change: transform;
		animation: fechar var(--cortina-fechar, 1.6s) cubic-bezier(0.65, 0, 0.25, 1) both;
	}

	.cortina-3d[data-animacao='fechar'] .cortina.esquerda {
		animation-name: fechar-3d-e;
	}

	.cortina-3d[data-animacao='fechar'] .cortina.direita {
		animation-name: fechar-3d-d;
	}

	[data-animacao='fechar'] .solto {
		animation: aparecer 0.3s ease-out both;
	}

	/* Comportas blindadas Star Wars (após as regras clássicas para precedência garantida). */
	.palco.star-wars .esquerda .preso,
	.palco.star-wars .direita .preso {
		clip-path: none;
	}

	.palco.star-wars .amarra {
		display: none;
	}

	.palco.star-wars.aberta .cortina.esquerda {
		transform: translateX(-576px);
	}

	.palco.star-wars.aberta .cortina.direita {
		transform: translateX(576px);
	}

	.palco.star-wars[data-animacao='abrir'] .cortina.esquerda {
		animation-name: comportar-abrir-e;
	}

	.palco.star-wars[data-animacao='abrir'] .cortina.direita {
		animation-name: comportar-abrir-d;
	}

	.palco.star-wars[data-animacao='fechar'] .cortina.esquerda {
		animation-name: comportar-fechar-e;
	}

	.palco.star-wars[data-animacao='fechar'] .cortina.direita {
		animation-name: comportar-fechar-d;
	}

	.amarra {
		position: absolute;
		top: 300px;
		z-index: 7;
		opacity: 0;
	}

	.amarra.esquerda {
		left: 0;
	}

	.amarra.direita {
		right: 0;
		transform: scaleX(-1);
	}

	.aberta .amarra {
		opacity: 1;
	}

	[data-animacao='abrir'] .amarra {
		animation: aparecer 0.6s ease-out calc(var(--cortina-abrir, 2.2s) * 0.85) both;
	}

	[data-animacao='fechar'] .amarra {
		animation: sumir 0.3s ease-in both;
	}

	.bando {
		position: absolute;
		left: 0;
		top: 0;
		z-index: 8;
	}

	.holofote {
		position: absolute;
		left: 0;
		top: 0;
		z-index: 9;
		width: 440px;
		height: 440px;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			rgba(var(--hall-luz-rgb, 255, 236, 190), calc(0.22 * var(--hall-holofotes, 1))),
			rgba(var(--hall-luz-rgb, 255, 236, 190), 0) 65%
		);
		transform: translate(430px, 150px);
		animation: vagar calc(14s / var(--hall-vel-luzes, 1)) ease-in-out infinite;
		pointer-events: none;
	}

	.luz {
		position: absolute;
		top: 705px;
		z-index: 9;
		width: 26px;
		height: 8px;
		border-radius: 50%;
		background: radial-gradient(
			ellipse,
			var(--hall-brilho, #fff1b8),
			rgba(var(--hall-luz-rgb, 255, 214, 140), 0) 70%
		);
		box-shadow: 0 -6px calc(18px * var(--hall-bloom, 1)) 4px
			rgba(var(--hall-luz-rgb, 255, 200, 120), 0.32);
		animation: ligar 1.2s linear var(--atraso) both;
	}

	.calmo :is(.feixe, .holofote, .luz) {
		animation: none;
	}

	.calmo .poca {
		transition: none;
	}

	@keyframes abrir {
		from {
			transform: none;
		}
		18% {
			transform: scaleX(1.01);
		}
	}

	@keyframes abrir-3d-e {
		0% {
			transform: none;
		}
		18% {
			transform: scaleX(1.015) rotateY(-4deg);
		}
		55% {
			transform: scaleX(0.56) rotateY(18deg) skewY(-1.4deg);
		}
		100% {
			transform: scaleX(0.22) rotateY(8deg);
		}
	}

	@keyframes abrir-3d-d {
		0% {
			transform: none;
		}
		18% {
			transform: scaleX(1.015) rotateY(4deg);
		}
		55% {
			transform: scaleX(0.56) rotateY(-18deg) skewY(1.4deg);
		}
		100% {
			transform: scaleX(0.22) rotateY(-8deg);
		}
	}

	@keyframes fechar {
		from {
			transform: scaleX(0.22);
		}
	}

	@keyframes fechar-3d-e {
		0% {
			transform: scaleX(0.22) rotateY(8deg);
		}
		50% {
			transform: scaleX(0.66) rotateY(-14deg) skewY(1.1deg);
		}
		100% {
			transform: none;
		}
	}

	@keyframes fechar-3d-d {
		0% {
			transform: scaleX(0.22) rotateY(-8deg);
		}
		50% {
			transform: scaleX(0.66) rotateY(14deg) skewY(-1.1deg);
		}
		100% {
			transform: none;
		}
	}

	@keyframes aparecer {
		from {
			opacity: 0;
		}
	}

	@keyframes sumir {
		from {
			opacity: 1;
		}
	}

	@keyframes varrer-e {
		from {
			transform: rotate(-75deg);
			opacity: 0;
		}
		55% {
			transform: rotate(-20deg);
			opacity: 1;
		}
	}

	@keyframes varrer-d {
		from {
			transform: rotate(75deg);
			opacity: 0;
		}
		55% {
			transform: rotate(20deg);
			opacity: 1;
		}
	}

	@keyframes vagar {
		0%,
		100% {
			transform: translate(160px, 110px);
		}
		25% {
			transform: translate(720px, 50px);
		}
		50% {
			transform: translate(560px, 250px);
		}
		75% {
			transform: translate(90px, 220px);
		}
	}

	@keyframes ligar {
		0%,
		8% {
			opacity: 0;
		}
		10% {
			opacity: 1;
		}
		15% {
			opacity: 0.2;
		}
		20% {
			opacity: 1;
		}
		26% {
			opacity: 0.4;
		}
		32%,
		100% {
			opacity: 1;
		}
	}

	/* Textura sutil de grão cinematográfico: reduz banding em TVs/projetores escuros. */
	.grao-filme {
		position: absolute;
		inset: -24px;
		z-index: 9;
		pointer-events: none;
		opacity: var(--hall-grao, 0.036);
		mix-blend-mode: overlay;
		background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140' viewBox='0 0 140 140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E");
		background-size: 140px 140px;
		animation: mover-grao 560ms steps(4) infinite;
	}

	.pulso-reacao {
		position: absolute;
		inset: 0;
		z-index: 6;
		pointer-events: none;
		opacity: 0;
		animation: pulso-palco 950ms var(--ease-saida) both;
	}

	.pulso-reacao.ouro {
		background: radial-gradient(
			ellipse 75% 60% at 50% 45%,
			rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.34),
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.08) 55%,
			transparent 80%
		);
	}

	.pulso-reacao.festa {
		background:
			radial-gradient(
				circle at 25% 35%,
				rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.4),
				transparent 45%
			),
			radial-gradient(
				circle at 75% 35%,
				rgba(var(--hall-acento-rgb, 239, 90, 102), 0.36),
				transparent 45%
			),
			radial-gradient(
				circle at 50% 60%,
				rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.3),
				transparent 55%
			);
	}

	.pulso-reacao.drama {
		background: radial-gradient(circle at 50% 50%, transparent 22%, rgba(10, 2, 4, 0.68) 85%);
	}

	.pulso-reacao.comedia {
		background: radial-gradient(
			circle at 50% 45%,
			rgba(255, 224, 130, 0.36),
			rgba(242, 193, 78, 0.06) 52%,
			transparent 74%
		);
		animation-duration: 620ms;
	}

	@keyframes mover-grao {
		0% {
			transform: translate3d(0, 0, 0);
		}
		25% {
			transform: translate3d(-10px, 8px, 0);
		}
		50% {
			transform: translate3d(8px, -10px, 0);
		}
		75% {
			transform: translate3d(-6px, -6px, 0);
		}
		100% {
			transform: translate3d(10px, 6px, 0);
		}
	}

	@keyframes pulso-palco {
		0% {
			opacity: 0;
		}
		22% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.palco * {
			animation: none !important;
		}

		.grao-filme {
			display: none;
		}
	}
</style>
