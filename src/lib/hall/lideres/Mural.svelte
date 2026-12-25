<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import Icone from '$ui/Icone.svelte';
	import { aoEntrarNaTela } from '$ui/ao-chegar';
	import { lideraHoje, textoDoPeriodo } from '$shared/hall/lideres';
	import type { LiderApi } from '$shared/hall/tipos';
	import { visualHall } from '../visual.svelte';
	import { emEras } from './eras';
	import Quadro from './Quadro.svelte';

	/**
	 * A parede dos líderes. No alto, dois focos acham quem lidera hoje; abaixo, uma linha dourada
	 * desce pelos anos, e cada retrato acende quando chega à tela.
	 *
	 * É cena do Hall: segue o Estúdio 3D nas cores e fica escura nos dois temas. Tudo em CSS, sem
	 * WebGL, e a poeira para quando sai da vista.
	 */
	let {
		lideres,
		calmo = false,
		aoAbrir,
		aoAcrescentar = undefined
	}: {
		lideres: LiderApi[];
		calmo?: boolean;
		aoAbrir: (chave: string, origem: HTMLElement) => void;
		/** Só para quem cuida do mural: a moldura vazia no fim da linha. */
		aoAcrescentar?: () => void;
	} = $props();

	const hoje = $derived(lideres.filter((l) => lideraHoje(l.periodos)));
	const eras = $derived(emEras(lideres));
	const inclinacao = $derived(visualHall.config.efeitos3d.inclinacaoMax);

	/** O que já chegou à tela: `hoje` e as eras, pela chave de quem abre cada uma. */
	const chegou = new SvelteSet<string>();
	/** Com movimento reduzido, a parede já está toda acesa. */
	const aceso = (chave: string) => calmo || chegou.has(chave);

	/** Onde os dois focos nascem e quanto giram até achar os retratos. */
	const focos = $derived(hoje.length === 1 ? [50] : [27, 73]);

	const POEIRA = [
		{ x: 18, y: 62, dura: 9, atraso: 1.6 },
		{ x: 31, y: 74, dura: 11, atraso: 3.4 },
		{ x: 46, y: 58, dura: 10, atraso: 2.2 },
		{ x: 60, y: 76, dura: 12, atraso: 4.6 },
		{ x: 74, y: 64, dura: 9.5, atraso: 1.9 },
		{ x: 86, y: 72, dura: 11.5, atraso: 5.2 }
	];

	/** Fora da tela, a poeira não gasta bateria. */
	function pararForaDaTela(no: HTMLElement) {
		if (typeof IntersectionObserver === 'undefined') return;
		const observador = new IntersectionObserver(([entrada]) => {
			no.classList.toggle('fora', !entrada!.isIntersecting);
		});
		observador.observe(no);
		return { destroy: () => observador.disconnect() };
	}
</script>

<section class="mural" class:calmo aria-label="Hall dos Líderes" data-mural>
	{#if hoje.length > 0}
		<div class="hoje" use:pararForaDaTela use:aoEntrarNaTela={() => chegou.add('hoje')}>
			{#each focos as x, i (x)}
				<span
					class="foco"
					class:direita={i === 1}
					class:so={focos.length === 1}
					style:left="{x}%"
					aria-hidden="true"
				></span>
			{/each}
			{#if !calmo}
				{#each POEIRA as p (p.x)}
					<span
						class="poeira"
						style="left: {p.x}%; top: {p.y}%; animation-duration: {p.dura}s; animation-delay: {p.atraso}s"
						aria-hidden="true"
					></span>
				{/each}
			{/if}
			<h2>{hoje.length === 1 ? 'Lidera hoje' : 'Lideram hoje'}</h2>
			<ul class="retratos">
				{#each hoje as l, i (l.chave)}
					<li data-lider={l.chave}>
						<Quadro
							lider={l}
							grande
							{calmo}
							{inclinacao}
							aceso={aceso('hoje')}
							atraso={620 + i * 180}
							aoAbrir={(origem) => aoAbrir(l.chave, origem)}
						/>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if eras.length > 0 || aoAcrescentar}
		<div class="antes">
			{#if eras.length > 0}<h2>Já lideraram</h2>{/if}
			<ol class="eras">
				{#each eras as era, i (era.lideres[0]!.chave)}
					{@const chave = era.lideres[0]!.chave}
					{@const unico = era.lideres.length === 1 ? era.lideres[0]! : null}
					<!-- O pedaço da linha até a era seguinte: desce quando esta acende. -->
					<li
						class="fio"
						class:acesa={aceso(chave)}
						class:ultimo={i === eras.length - 1 && !aoAcrescentar}
						style:--linha={i + 1}
						aria-hidden="true"
					></li>
					<li
						class="era"
						class:direita={i % 2 === 1}
						class:acesa={aceso(chave)}
						style:--linha={i + 1}
						use:aoEntrarNaTela={() => chegou.add(chave)}
					>
						<h3>{era.texto}</h3>
						<div class="grupo">
							<ul class="retratos">
								{#each era.lideres as l, n (l.chave)}
									<li data-lider={l.chave}>
										<Quadro
											lider={l}
											{calmo}
											{inclinacao}
											comPeriodo={false}
											aceso={aceso(chave)}
											atraso={120 + n * 140}
											aoAbrir={(origem) => aoAbrir(l.chave, origem)}
										/>
									</li>
								{/each}
							</ul>
							{#if unico}
								{@const outros = unico.periodos.slice(1)}
								{#if unico.frase || unico.legado || outros.length > 0}
									<div class="lado">
										{#if unico.frase}
											<p class="frase">{unico.frase}</p>
										{:else if unico.legado}
											<p class="legado">{unico.legado}</p>
										{/if}
										{#if outros.length > 0}
											<p class="outros">
												Também: {outros.map((p) => textoDoPeriodo(p)).join(', ')}
											</p>
										{/if}
									</div>
								{/if}
							{/if}
						</div>
					</li>
				{/each}
				{#if aoAcrescentar}
					<li
						class="era vaga"
						class:direita={eras.length % 2 === 1}
						style:--linha={eras.length + 1}
					>
						<button type="button" onclick={aoAcrescentar}>
							<span class="moldura-vazia"><Icone nome="plus" tamanho={26} /></span>
							<span>{eras.length > 0 ? 'Quem veio antes?' : 'Quem já liderou a equipe?'}</span>
						</button>
					</li>
				{/if}
			</ol>
		</div>
	{/if}
</section>

<style>
	.mural {
		container-type: inline-size;
		position: relative;
		overflow: hidden;
		border-radius: 16px;
		border: 1px solid color-mix(in srgb, var(--hall-ouro, #f2c14e) 34%, transparent);
		/* Uma parede de painéis altos, como a de um salão. */
		background:
			linear-gradient(180deg, rgb(0 0 0 / 0.1), rgb(0 0 0 / 0.5)),
			repeating-linear-gradient(
				90deg,
				rgb(255 255 255 / 0.035) 0 1px,
				transparent 1px 84px,
				rgb(0 0 0 / 0.26) 84px 86px,
				transparent 86px 92px
			),
			linear-gradient(
				180deg,
				var(--hall-cortina-escura, #45101a),
				var(--hall-fundo-2, #2a1116) 420px,
				var(--hall-fundo-1, #14070a)
			);
		color: #f4eeee;
	}

	/* A sanca dourada do alto. */
	.mural::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 5px;
		background: linear-gradient(
			180deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 40%,
			var(--hall-ouro-escuro, #7a4f10)
		);
	}

	h2 {
		position: relative;
		margin: 0;
		color: var(--hall-brilho, #fff1b8);
		font-size: 1.25rem;
		letter-spacing: -0.02em;
		text-align: center;
	}

	.retratos {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.retratos li {
		display: flex;
		justify-content: center;
	}

	/* --- Hoje ------------------------------------------------------------------- */

	.hoje {
		position: relative;
		padding: 34px 14px 40px;
	}

	.hoje .retratos {
		position: relative;
		z-index: 1;
		gap: 24px clamp(16px, 6cqi, 56px);
		margin-top: 18px;
	}

	.hoje .retratos li {
		width: min(calc(50% - 12px), 216px);
	}

	.hoje .retratos li:only-child {
		width: min(62%, 216px);
	}

	/* Os focos do teto varrem a parede e param nos retratos. */
	.foco {
		position: absolute;
		top: -14px;
		width: 74%;
		height: calc(100% + 14px);
		margin-left: -37%;
		background: conic-gradient(
			from 155deg at 50% 0,
			transparent,
			rgba(var(--hall-luz-rgb, 255, 233, 184), 0.34) 14deg 36deg,
			transparent 50deg
		);
		mask-image: linear-gradient(180deg, #000, rgb(0 0 0 / 0.34) 60%, transparent 96%);
		transform-origin: 50% 0;
		pointer-events: none;
		animation: achar 1100ms cubic-bezier(0.3, 0.7, 0.2, 1) both;
		--de: 34deg;
	}

	.foco.direita {
		--de: -34deg;
	}

	.foco.so {
		width: 96%;
		margin-left: -48%;
	}

	@keyframes achar {
		from {
			opacity: 0;
			transform: rotate(var(--de));
		}
		30% {
			opacity: 1;
		}
	}

	.poeira {
		position: absolute;
		width: 3px;
		height: 3px;
		border-radius: 50%;
		background: rgba(var(--hall-luz-rgb, 255, 233, 184), 0.85);
		opacity: 0;
		pointer-events: none;
		animation: flutuar 10s linear infinite;
	}

	.hoje:global(.fora) .poeira {
		animation-play-state: paused;
	}

	@keyframes flutuar {
		0% {
			opacity: 0;
			transform: translate(0, 0);
		}
		20% {
			opacity: 0.7;
		}
		75% {
			opacity: 0.45;
		}
		100% {
			opacity: 0;
			transform: translate(16px, -92px);
		}
	}

	/* --- A linha do tempo -------------------------------------------------------- */

	.antes {
		padding: 30px 14px 44px;
		border-top: 1px solid color-mix(in srgb, var(--hall-ouro, #f2c14e) 26%, transparent);
		background: rgb(0 0 0 / 0.2);
	}

	.eras {
		--eixo: 11px;
		--vao: 38px;
		display: grid;
		gap: var(--vao);
		margin: 22px 0 0;
		padding: 0;
		list-style: none;
	}

	.fio {
		grid-area: var(--linha) / 1;
		width: 2px;
		margin: 14px 0 calc(var(--vao) * -1) calc(var(--eixo) - 1px);
		background: linear-gradient(
			180deg,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 24px,
			var(--hall-ouro-medio, #c8902a)
		);
		transform: scaleY(0);
		transform-origin: 50% 0;
		transition: transform 900ms var(--ease-movimento) 240ms;
	}

	.fio.ultimo {
		margin-bottom: 0;
		background: linear-gradient(180deg, var(--hall-ouro, #f2c14e), transparent);
	}

	.fio.acesa {
		transform: none;
	}

	.era {
		grid-area: var(--linha) / 1;
		position: relative;
		min-width: 0;
		padding-left: 34px;
	}

	/* O marco: uma tacha de latão na linha. */
	.era::before {
		content: '';
		position: absolute;
		z-index: 1;
		left: calc(var(--eixo) - 7px);
		top: 5px;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: radial-gradient(
			circle at 35% 30%,
			var(--hall-brilho, #fff1b8),
			var(--hall-ouro, #f2c14e) 42%,
			var(--hall-ouro-escuro, #7a4f10)
		);
		transform: scale(0.4);
		opacity: 0.5;
		transition:
			transform 420ms var(--ease-saida),
			opacity 260ms ease;
	}

	.era.acesa::before {
		transform: none;
		opacity: 1;
	}

	h3 {
		margin: 0;
		color: var(--hall-ouro, #f2c14e);
		font-size: 1.0625rem;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.01em;
		line-height: 24px;
	}

	.grupo {
		display: flex;
		align-items: center;
		gap: 18px;
		margin-top: 6px;
	}

	.era .retratos {
		flex: none;
		justify-content: flex-start;
		gap: 20px 18px;
	}

	.era .retratos li {
		width: min(128px, 36cqi);
	}

	/* Com três ou mais, os retratos quebram a linha. */
	.era .retratos:has(li:nth-child(3)) {
		flex: 1;
	}

	.lado {
		display: grid;
		flex: 1;
		gap: 8px;
		min-width: 0;
		color: #ead7c8;
		font-size: 0.9375rem;
		line-height: 1.45;
		overflow-wrap: anywhere;
		opacity: 0;
		transform: translateY(8px);
		transition:
			opacity 480ms ease 420ms,
			transform 480ms var(--ease-saida) 420ms;
	}

	.acesa .lado {
		opacity: 1;
		transform: none;
	}

	.lado p {
		margin: 0;
	}

	.frase {
		text-wrap: balance;
	}

	/* O começo da história: o resto se lê no retrato aberto. */
	.legado {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
	}

	.lado .outros {
		color: #c9b3a4;
		font-size: var(--texto-sm);
		font-variant-numeric: tabular-nums;
	}

	.frase::before {
		content: '“';
	}

	.frase::after {
		content: '”';
	}

	/* --- A moldura vazia ---------------------------------------------------------- */

	.vaga::before {
		transform: scale(0.7);
		opacity: 0.8;
	}

	.vaga button {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 0;
		border: 0;
		background: none;
		color: #f4eeee;
		font: inherit;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
		touch-action: manipulation;
	}

	.vaga button:focus-visible {
		outline: 3px solid var(--hall-ouro, #f2c14e);
		outline-offset: 6px;
		border-radius: 4px;
	}

	.moldura-vazia {
		display: grid;
		place-items: center;
		flex: none;
		width: 84px;
		aspect-ratio: 4 / 5;
		border: 2px dashed var(--hall-ouro-medio, #c8902a);
		border-radius: 3px;
		color: var(--hall-ouro, #f2c14e);
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.vaga button:active .moldura-vazia {
		transform: scale(0.96);
	}

	@media (hover: hover) {
		.vaga button:hover .moldura-vazia {
			background: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.1);
		}
	}

	/* --- Parede larga: a linha vai ao meio e os lados se alternam ------------------- */

	@container (min-width: 620px) {
		h2 {
			font-size: 1.5rem;
		}

		.hoje {
			padding-top: 42px;
		}

		.foco {
			width: 52%;
			margin-left: -26%;
		}

		.eras {
			--vao: 0px;
			grid-template-columns: 1fr 1fr;
			grid-auto-rows: minmax(64px, auto);
			column-gap: 68px;
		}

		/* Cada era ocupa duas linhas e começa uma abaixo da anterior: os lados se alternam. */
		.fio {
			grid-column: 1 / -1;
			justify-self: center;
			margin-left: 0;
		}

		.era {
			grid-row: var(--linha) / span 2;
			padding: 0 0 40px;
			text-align: right;
		}

		.era.direita {
			grid-column: 2;
			text-align: left;
		}

		.era::before {
			left: auto;
			right: -41px;
		}

		.era.direita::before {
			right: auto;
			left: -41px;
		}

		.vaga {
			grid-row: var(--linha);
			padding-bottom: 0;
		}

		.era:not(.direita) .grupo,
		.vaga:not(.direita) button {
			flex-direction: row-reverse;
			text-align: right;
		}

		.era:not(.direita) .retratos {
			justify-content: flex-end;
		}

		.era .retratos li {
			width: 132px;
		}
	}

	.calmo .foco,
	.calmo .fio,
	.calmo .era::before,
	.calmo .lado {
		animation: none;
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.foco {
			animation: none;
		}
	}
</style>
