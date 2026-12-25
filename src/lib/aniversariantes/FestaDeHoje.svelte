<script lang="ts">
	import { untrack } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Festa from '$ui/Festa.svelte';
	import FotoCheia from '$ui/FotoCheia.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { linkWhatsApp } from '$shared/telefone';
	import Bolo, { PAVIOS } from './Bolo.svelte';
	import { parabens, primeiraVezHoje, tituloDaFesta } from './festa';
	import type { Aniversariante, Dia } from './tipos';

	/**
	 * Quem faz aniversário hoje, atrás do bolo. Na primeira visita do dia, a luz baixa e as velas se
	 * acendem uma a uma. Tocar no bolo apaga as velas: a luz volta e o confete cai.
	 */
	let {
		quem,
		hoje,
		eu,
		podeAvisar,
		avisando,
		aoAvisar
	}: {
		quem: Aniversariante[];
		hoje: Dia;
		/** Quem está olhando: no próprio dia, a festa é dela. */
		eu: string | null;
		podeAvisar: boolean;
		avisando: boolean;
		aoAvisar: () => void;
	} = $props();

	const CORES = ['#ef5a66', '#f2c14e', '#8ab4ff', '#f9a8d4', '#6ee7b7', '#fff6ea'];
	const id = $props.id();
	const calmo = movimentoReduzido();

	/** `claro`: a luz ainda acesa, antes das velas. */
	let fase = $state<'claro' | 'acesas' | 'apagadas'>(
		untrack(() => (!calmo && primeiraVezHoje(localStorage, hoje) ? 'claro' : 'acesas'))
	);
	/** Quem volta no mesmo dia já encontra as velas acesas, sem ver tudo de novo. */
	let animar = $state(untrack(() => fase === 'claro'));
	let confete = $state.raw<{ x: number; y: number } | null>(null);

	let cartao: HTMLElement | undefined = $state();
	let cena: HTMLElement | undefined = $state();

	const outros = $derived(quem.filter((a) => a.id !== eu));
	const apagadas = $derived(fase === 'apagadas');

	$effect(() => {
		if (fase !== 'claro') return;
		const espera = setTimeout(() => (fase = 'acesas'), 480);
		return () => clearTimeout(espera);
	});

	// O confete espera a luz voltar. Acender de novo antes disso cancela.
	$effect(() => {
		if (!apagadas || calmo) return;
		const espera = setTimeout(() => (confete = centro()), 460);
		return () => clearTimeout(espera);
	});

	/** De onde sai o confete: o alto do bolo, em fração do cartão. */
	function centro() {
		if (!cartao || !cena) return null;
		const c = cartao.getBoundingClientRect();
		const b = cena.getBoundingClientRect();
		return {
			x: (b.left + b.width / 2 - c.left) / c.width,
			y: (b.bottom - b.width * 0.46 - c.top) / c.height
		};
	}

	function tocar() {
		animar = !calmo;
		fase = fase === 'acesas' ? 'apagadas' : 'acesas';
	}
</script>

<section
	class="festa tema-escuro {fase}"
	class:animar
	aria-labelledby="{id}-titulo"
	bind:this={cartao}
>
	<svg class="bandeirinhas" width="100%" height="36" aria-hidden="true">
		<defs>
			<pattern id="{id}-varal" width="180" height="36" patternUnits="userSpaceOnUse">
				{#each CORES as cor, i (cor)}
					{@const t = (2 * i + 1) / 12}
					<path
						d="M-10 0H10L0 18Z"
						fill={cor}
						transform="translate({180 * t} {1 + 48 * t * (1 - t)}) rotate({(0.5 - t) * 26})"
					/>
				{/each}
				<path d="M0 1Q90 25 180 1" fill="none" stroke="#fff6ea" stroke-opacity="0.55" />
			</pattern>
		</defs>
		<rect width="100%" height="36" fill="url(#{id}-varal)" />
	</svg>

	<button type="button" class="mesa" onclick={tocar}>
		<span class="cena" data-quantos={Math.min(3, quem.length)} bind:this={cena}>
			<span class="rostos">
				{#each quem.slice(0, 3) as a (a.id)}
					<span class="rosto"><FotoCheia src={a.fotoUrl} nome={a.nome} imediata /></span>
				{/each}
			</span>
			<span class="bolo"><Bolo /></span>
			<span class="clarao" aria-hidden="true"></span>
			{#each PAVIOS as x, i (x)}
				<span class="pavio" style="--x: {x}; --i: {i}" aria-hidden="true">
					<svg class="chama" viewBox="0 0 12 21">
						<path
							d="M6 0C7.6 4.6 12 9 12 14.4A6 6.4 0 0 1 0 14.4C0 9 4.4 4.6 6 0Z"
							fill="#ff9a3d"
						/>
						<path
							d="M6 6.5C7 9.6 9.4 12 9.4 15.4A3.4 4.2 0 0 1 2.6 15.4C2.6 12 5 9.6 6 6.5Z"
							fill="#fff3c4"
						/>
					</svg>
					<span class="fumaca"></span>
				</span>
			{/each}
		</span>
		<span class="soprar">{apagadas ? 'Acender de novo' : 'Soprar as velas'}</span>
	</button>

	<div class="texto">
		<h2 id="{id}-titulo">{tituloDaFesta(quem, eu)}</h2>
		<ul>
			{#each quem as a (a.id)}
				<li>
					{#if a.podeAbrirPerfil}
						<a href="/pessoas/{a.id}">{a.nome}</a>
					{:else}
						<strong>{a.nome}</strong>
					{/if}
					{#if a.idade}<span>faz {a.idade} {a.idade === 1 ? 'ano' : 'anos'}</span>{/if}
				</li>
			{/each}
		</ul>
		{#if quem.length > outros.length}<p>Faça um pedido antes de soprar as velas.</p>{/if}
		{#if outros.length > 0 || podeAvisar}
			<div class="acoes">
				{#if outros.length > 0}
					<Botao
						href={linkWhatsApp(
							parabens(outros),
							outros.length === 1 ? outros[0]!.contato?.phone : null
						)}
						target="_blank"
						rel="noopener noreferrer"
					>
						Dar os parabéns
					</Botao>
				{/if}
				{#if podeAvisar}
					<Botao variante="secundario" onclick={aoAvisar} carregando={avisando}>
						Avisar a equipe
					</Botao>
				{/if}
			</div>
		{/if}
	</div>

	{#if confete}
		<Festa origem={confete} quantidade={90} aoFim={() => (confete = null)} />
	{/if}
</section>

<style>
	.festa {
		--luz: 420ms;
		position: relative;
		isolation: isolate;
		display: grid;
		justify-items: center;
		gap: var(--esp-4);
		padding: 40px var(--esp-4) var(--esp-5);
		border-radius: 20px;
		overflow: hidden;
		background:
			radial-gradient(ellipse 90% 60% at 50% 0%, rgb(236 72 121 / 0.55), transparent 72%),
			linear-gradient(180deg, #8a1738, #4d0c1e);
		color: var(--cor-texto);
		text-align: center;
	}

	/* Com as velas acesas, a sala fica no escuro e só elas iluminam. */
	.festa::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background:
			radial-gradient(ellipse 80% 58% at 50% 42%, rgb(255 140 60 / 0.16), transparent 76%),
			linear-gradient(180deg, #2d0b18, #17060d);
		opacity: 0;
		transition: opacity var(--luz) ease;
	}

	.bandeirinhas {
		position: absolute;
		inset: 0 0 auto;
		transition: opacity var(--luz) ease;
	}

	.acesas::before {
		opacity: 1;
	}

	.acesas .bandeirinhas {
		opacity: 0.34;
	}

	.acesas {
		--sombra: 1;
	}

	.animar.acesas {
		--luz: 1100ms;
	}

	/* As velas apagam no escuro; a luz volta logo depois. */
	.apagadas::before,
	.apagadas .bandeirinhas,
	.apagadas .rosto::after,
	.apagadas :global(.sombra) {
		transition-delay: 300ms;
	}

	.mesa {
		display: grid;
		justify-items: center;
		gap: var(--esp-3);
		width: min(100%, 300px);
		padding: 0;
		border: 0;
		border-radius: 18px;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.mesa:active {
		transform: scale(0.98);
	}

	/* `--alto`: a altura do maior rosto, na medida do bolo (260 de largura). */
	.cena {
		--alto: 176;
		position: relative;
		display: block;
		width: 260px;
		max-width: 100%;
		aspect-ratio: 260 / calc(var(--alto) + 88);
		container-type: inline-size;
	}

	.cena[data-quantos='2'] {
		--alto: 132;
	}

	.cena[data-quantos='3'] {
		--alto: 116;
	}

	.cena > * {
		--u: calc(100cqi / 260);
		position: absolute;
	}

	.rostos {
		inset: 0 0 auto;
		isolation: isolate;
		display: flex;
		justify-content: center;
		align-items: flex-end;
		height: calc(var(--u) * var(--alto));
	}

	.rosto {
		--lado: var(--alto);
		position: relative;
		flex: none;
		width: calc(var(--u) * var(--lado));
		aspect-ratio: 1;
		border-radius: 50%;
		background: #5b1a2c;
		box-shadow: 0 0 0 calc(var(--u) * 4) #fff6ea;
	}

	/* A luz vem das velas, embaixo: o alto do rosto escurece. */
	.rosto::after {
		content: '';
		position: absolute;
		inset: calc(var(--u) * -4);
		border-radius: 50%;
		background: radial-gradient(
			ellipse 120% 100% at 50% 92%,
			rgb(40 8 18 / 0) 40%,
			rgb(40 8 18 / 0.2) 62%,
			rgb(34 7 16 / 0.52) 86%,
			rgb(30 6 14 / 0.64)
		);
		opacity: var(--sombra, 0);
		transition: opacity var(--luz) ease;
	}

	.rosto + .rosto {
		margin-left: calc(var(--u) * -6);
	}

	/* Em três, quem está no meio fica à frente. */
	[data-quantos='3'] .rosto:nth-child(odd) {
		--lado: 96;
	}

	[data-quantos='3'] .rosto:nth-child(2) {
		z-index: 1;
	}

	.bolo {
		inset: auto 0 0;
	}

	.clarao {
		left: 50%;
		bottom: calc(var(--u) * 54);
		width: calc(var(--u) * 250);
		height: calc(var(--u) * 180);
		margin-left: calc(var(--u) * -125);
		background: radial-gradient(
			closest-side,
			rgb(255 196 112 / 0.5),
			rgb(255 150 70 / 0.16) 56%,
			transparent
		);
		opacity: 0;
		transition: opacity 260ms ease;
	}

	.acesas .clarao {
		opacity: 1;
		transition-duration: var(--luz);
	}

	.pavio {
		left: calc(var(--u) * var(--x));
		bottom: calc(var(--u) * 130);
	}

	.chama,
	.fumaca {
		position: absolute;
		left: calc(var(--u) * -6);
		bottom: calc(var(--u) * -2);
		width: calc(var(--u) * 12);
		max-width: none;
	}

	.chama {
		height: calc(var(--u) * 21);
		overflow: visible;
		opacity: 0;
		transform-origin: 50% 92%;
	}

	.acesas .chama {
		opacity: 1;
	}

	.fumaca {
		aspect-ratio: 1;
		border-radius: 50%;
		background: radial-gradient(closest-side, rgb(255 246 234 / 0.6), transparent);
		opacity: 0;
	}

	.animar.acesas .chama {
		animation: acender 640ms var(--ease-saida) calc(var(--i) * 130ms) both;
	}

	.animar.apagadas .chama {
		animation: apagar 240ms ease-in calc(var(--i) * 45ms) both;
	}

	.animar.apagadas .fumaca {
		animation: subir 1100ms ease-out calc(var(--i) * 45ms + 180ms) both;
	}

	@keyframes acender {
		0% {
			opacity: 0;
			transform: scale(0);
		}
		35% {
			opacity: 1;
			transform: scale(1.2, 1.4) skewX(6deg);
		}
		60% {
			transform: scale(0.92, 0.84) skewX(-5deg);
		}
		82% {
			transform: scale(1.03, 1.1) skewX(2deg);
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes apagar {
		0% {
			opacity: 1;
			transform: none;
		}
		55% {
			opacity: 1;
			transform: skewX(-30deg) scaleY(0.75);
		}
		100% {
			opacity: 0;
			transform: skewX(-42deg) scale(0.3);
		}
	}

	@keyframes subir {
		0% {
			opacity: 0;
			transform: scale(0.6);
		}
		25% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translate(40%, -260%) scale(2);
		}
	}

	.soprar {
		padding: 9px var(--esp-4);
		border: 1px solid rgb(255 246 234 / 0.34);
		border-radius: var(--raio-cheio);
		background: rgb(255 246 234 / 0.1);
		font-size: var(--texto-sm);
		font-weight: 700;
		transition: background-color var(--transicao);
	}

	@media (hover: hover) and (pointer: fine) {
		.mesa:hover .soprar {
			background: rgb(255 246 234 / 0.2);
		}
	}

	.texto {
		display: grid;
		justify-items: center;
		gap: var(--esp-2);
		max-width: 34rem;
	}

	h2 {
		margin: 0;
		font-family: var(--fonte-titulo);
		font-size: clamp(1.625rem, 1.2rem + 1.8vw, 2.25rem);
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.12;
		text-wrap: balance;
	}

	ul {
		display: grid;
		gap: var(--esp-1);
		margin: 0;
		padding: 0;
		list-style: none;
		color: #ecd3d0;
	}

	.texto p {
		margin: 0;
		color: #ecd3d0;
	}

	li strong,
	li a {
		font-weight: 600;
		color: inherit;
	}

	li a {
		text-underline-offset: 3px;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--esp-3);
		margin-top: var(--esp-2);
	}

	@media (min-width: 760px) {
		.festa {
			grid-template-columns: 300px minmax(0, auto);
			align-items: center;
			justify-content: center;
			gap: 56px;
			padding: 44px var(--esp-6) var(--esp-6);
			text-align: left;
		}

		.texto {
			justify-items: start;
		}

		.acoes {
			justify-content: flex-start;
		}
	}
</style>
