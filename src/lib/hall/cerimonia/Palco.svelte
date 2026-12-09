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
	import { ajustarPalco } from './palco';
	import type { DisparoPalco } from './particulas';
	import ParticulasPalco from './ParticulasPalco.svelte';

	let {
		aberta,
		calmo,
		instantanea = false,
		pulso = null,
		disparo = null,
		children
	}: {
		aberta: boolean;
		calmo: boolean;
		/** A troca de `aberta` vai direto ao estado final, sem animar (quando se volta uma etapa). */
		instantanea?: boolean;
		/** Pulso luminoso opcional disparado por reações ao vivo no palco. */
		pulso?: { chave: number; tipo: PulsoPalco } | null;
		/** Explosão física em Canvas sincronizada com revelações e reações ao vivo. */
		disparo?: DisparoPalco | null;
		children: Snippet;
	} = $props();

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
	<svg viewBox="0 0 660 720" width="660" height="720">
		<use href="#{id(`pano-${lado}`)}" />
	</svg>
{/snippet}

{#snippet amarra()}
	<path
		d="M0 42Q34 62 62 40"
		fill="none"
		stroke="#c8902a"
		stroke-width="8"
		stroke-linecap="round"
	/>
	<path
		d="M0 42Q34 62 62 40"
		fill="none"
		stroke="#fff1b8"
		stroke-width="2"
		stroke-dasharray="5 6"
		stroke-linecap="round"
	/>
	<circle cx="64" cy="40" r="9" fill={url('ouro')} />
	<path d="M57 48h14l8 64h-30z" fill={url('ouro')} stroke="#7a4f10" stroke-width="1.5" />
	<path d="M54 98h20M58 60v46M64 60v48M70 60v46" stroke="#7a4f10" stroke-width="1.2" />
{/snippet}

<div class="tela" bind:clientWidth={largura} bind:clientHeight={altura}>
	<div
		class="palco"
		class:calmo
		class:aberta
		data-animacao={animacao}
		style="transform: translate({ajuste.x}px, {ajuste.y}px) scale({ajuste.escala})"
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
					<stop offset="0" stop-color="#3d050c" />
					<stop offset=".18" stop-color="#6e0d16" />
					<stop offset=".42" stop-color="#b51e2b" />
					<stop offset=".5" stop-color="#cf3341" />
					<stop offset=".62" stop-color="#9c1622" />
					<stop offset=".85" stop-color="#5a0911" />
					<stop offset="1" stop-color="#3d050c" />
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
					<stop offset="0" stop-color="#ffc878" stop-opacity=".26" />
					<stop offset="1" stop-color="#ffc878" stop-opacity="0" />
				</radialGradient>
				<radialGradient id={id('luz-d')} cx="0" cy="1" r=".9">
					<stop offset="0" stop-color="#ffc878" stop-opacity=".26" />
					<stop offset="1" stop-color="#ffc878" stop-opacity="0" />
				</radialGradient>
				<linearGradient id={id('swag')} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color="#c4232f" />
					<stop offset=".55" stop-color="#8c1420" />
					<stop offset="1" stop-color="#4a0710" />
				</linearGradient>
				<linearGradient id={id('ouro')} x1="0" y1="0" x2="1" y2="1">
					<stop offset="0" stop-color="#fff1b8" />
					<stop offset=".35" stop-color="#f2c14e" />
					<stop offset=".72" stop-color="#c8902a" />
					<stop offset="1" stop-color="#7a4f10" />
				</linearGradient>
				<linearGradient id={id('piso')} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color="#1a0a0c" />
					<stop offset="1" stop-color="#3b1a20" />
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
						<rect y="676" width="660" height="9" fill="#f2c14e" />
						<path d="M0 680.5H660" stroke="#7a4f10" stroke-width="5" stroke-dasharray="3 4" />
						<path d="M0 698H660" stroke="#d9a43a" stroke-width="26" stroke-dasharray="2.5 3.5" />
					</symbol>
				{/each}
			</defs>
		</svg>

		<svg class="parede" viewBox="0 0 1280 720" width="1280" height="720" aria-hidden="true">
			<rect width="1280" height="720" fill={url('dobras')} />
			<rect width="1280" height="720" fill={url('sombra')} />
		</svg>

		<svg class="piso" viewBox="0 0 1280 180" width="1280" height="180" aria-hidden="true">
			<polygon points="190,0 1090,0 1280,180 0,180" fill={url('piso')} />
			<path d={TABUAS} stroke="#000000" stroke-opacity=".45" stroke-width="1.5" fill="none" />
			<rect x="0" y="172" width="1280" height="8" fill="#12060a" />
			<rect x="0" y="171" width="1280" height="1.5" fill="#7a4f10" />
		</svg>

		<span class="poca" aria-hidden="true"></span>

		{#if aberta}
			<span class="feixe esquerdo" class:varrer={animacao === 'abrir'} aria-hidden="true"></span>
			<span class="feixe direito" class:varrer={animacao === 'abrir'} aria-hidden="true"></span>
		{/if}

		<ParticulasPalco {aberta} {calmo} {disparo} />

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
			<rect width="1280" height="40" fill={url('dobras')} />
			<rect width="1280" height="40" fill={url('veludo')} />
			<rect width="1280" height="40" fill={url('sombra')} />
			<path d={SWAG_CORPO} fill={url('swag')} />
			<path d={SWAG_CORPO} fill={url('veludo')} opacity=".85" />
			<path
				d={SWAG_FRANJA}
				fill="none"
				stroke="#d9a43a"
				stroke-width="22"
				stroke-dasharray="2.5 3.5"
			/>
			<path d={SWAG_FRISO} fill="none" stroke="#f2c14e" stroke-width="4" />
			<path d="M0 24H74L52 236L28 214L0 242Z" fill={url('dobras')} />
			<path d="M0 24H74L52 236L28 214L0 242Z" fill={url('veludo')} />
			<path
				d="M0 251L28 223L53 245"
				fill="none"
				stroke="#d9a43a"
				stroke-width="18"
				stroke-dasharray="2.5 3.5"
			/>
			<path d="M1280 24H1206L1228 236L1252 214L1280 242Z" fill={url('dobras')} />
			<path d="M1280 24H1206L1228 236L1252 214L1280 242Z" fill={url('veludo')} />
			<path
				d="M1280 251L1252 223L1227 245"
				fill="none"
				stroke="#d9a43a"
				stroke-width="18"
				stroke-dasharray="2.5 3.5"
			/>
			<rect y="36" width="1280" height="6" fill="#f2c14e" />
			<rect y="41" width="1280" height="1.5" fill="#7a4f10" />
			{#each [320, 960] as cx (cx)}
				<circle {cx} cy="38" r="16" fill={url('ouro')} stroke="#7a4f10" stroke-width="1.5" />
				<circle {cx} cy="38" r="7" fill="#c8902a" />
			{/each}
			<!-- O brasão dos Eagles bordado em ouro no meio do bandô. -->
			<g class="brasao-bando">
				<circle cx="640" cy="40" r="35" fill="#4a0710" stroke={url('ouro')} stroke-width="5" />
				<circle cx="640" cy="40" r="35" fill={url('veludo')} opacity=".7" />
				<circle
					cx="640"
					cy="40"
					r="29"
					fill="none"
					stroke="#d9a43a"
					stroke-width="1.2"
					stroke-dasharray="2 2.5"
				/>
				<rect x="619" y="18" width="42" height="44" fill={url('ouro')} mask={url('aguia')} />
			</g>
		</svg>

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
		transform-origin: 0 0;
		background: radial-gradient(ellipse 60% 70% at 50% 40%, #3a1219 0%, #1d0b0e 45%, #0a0304 100%);
		color: #f4eeee;
	}

	.definicoes {
		position: absolute;
	}

	.parede {
		position: absolute;
		left: 0;
		top: 0;
		opacity: 0.28;
	}

	.piso {
		position: absolute;
		left: 0;
		top: 540px;
	}

	.poca {
		position: absolute;
		left: 390px;
		top: 548px;
		width: 500px;
		height: 130px;
		border-radius: 50%;
		background: radial-gradient(
			ellipse at center,
			rgba(255, 224, 170, 0.32),
			rgba(255, 224, 170, 0) 70%
		);
		opacity: 0;
		transition: opacity 1s ease;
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
		background: linear-gradient(to bottom, rgba(255, 236, 190, 0.32), rgba(255, 236, 190, 0) 85%);
		clip-path: polygon(42% 0, 58% 0, 100% 100%, 0 100%);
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
		animation: abrir 2.2s cubic-bezier(0.65, 0, 0.25, 1) both;
	}

	[data-animacao='abrir'] .solto {
		animation: sumir 0.6s ease-out 1.9s both;
	}

	[data-animacao='fechar'] .cortina {
		will-change: transform;
		animation: fechar 1.6s cubic-bezier(0.65, 0, 0.25, 1) both;
	}

	[data-animacao='fechar'] .solto {
		animation: aparecer 0.3s ease-out both;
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
		animation: aparecer 0.6s ease-out 1.9s both;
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
		width: 420px;
		height: 420px;
		border-radius: 50%;
		background: radial-gradient(circle, rgba(255, 236, 190, 0.2), rgba(255, 236, 190, 0) 65%);
		transform: translate(430px, 150px);
		animation: vagar 14s ease-in-out infinite;
	}

	.luz {
		position: absolute;
		top: 705px;
		z-index: 9;
		width: 26px;
		height: 8px;
		border-radius: 50%;
		background: radial-gradient(ellipse, #fff1b8, rgba(255, 214, 140, 0) 70%);
		box-shadow: 0 -6px 18px 4px rgba(255, 200, 120, 0.3);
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

	@keyframes fechar {
		from {
			transform: scaleX(0.22);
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
		opacity: 0.042;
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
			rgba(255, 241, 184, 0.34),
			rgba(242, 193, 78, 0.08) 55%,
			transparent 80%
		);
	}

	.pulso-reacao.festa {
		background:
			radial-gradient(circle at 25% 35%, rgba(255, 241, 184, 0.4), transparent 45%),
			radial-gradient(circle at 75% 35%, rgba(239, 90, 102, 0.34), transparent 45%),
			radial-gradient(circle at 50% 60%, rgba(242, 193, 78, 0.3), transparent 55%);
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
