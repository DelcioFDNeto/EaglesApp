<script module lang="ts">
	/** Um ponto no círculo do retrato (centro 52, 46), como no protótipo. */
	function ponto(graus: number, raio: number): [number, number] {
		const a = (graus * Math.PI) / 180;
		return [52 + raio * Math.cos(a), 46 + raio * Math.sin(a)];
	}

	const n1 = (v: number) => v.toFixed(1);

	/** Uma folha: duas curvas entre as pontas, abertas para os lados. */
	function folha(x: number, y: number, giro: number, comp: number): string {
		const a = (giro * Math.PI) / 180;
		const dx = (Math.cos(a) * comp) / 2;
		const dy = (Math.sin(a) * comp) / 2;
		const px = -Math.sin(a) * comp * 0.42;
		const py = Math.cos(a) * comp * 0.42;
		return (
			`M${n1(x - dx)} ${n1(y - dy)}Q${n1(x + px)} ${n1(y + py)} ${n1(x + dx)} ${n1(y + dy)}` +
			`Q${n1(x - px)} ${n1(y - py)} ${n1(x - dx)} ${n1(y - dy)}Z`
		);
	}

	// A coroa de louros em volta do retrato: as folhas do lado esquerdo e o espelho delas no
	// direito, de 110° a 218°, cada uma um pouco menor.
	const FOLHAS = [110, 128, 146, 164, 182, 200, 218]
		.map((t, k) => {
			const comp = 15 - k * 0.9;
			const [ex, ey] = ponto(t, 38);
			const [dx, dy] = ponto(180 - t, 38);
			return folha(ex, ey, t + 65, comp) + folha(dx, dy, 115 - t, comp);
		})
		.join('');

	const HASTES = (() => {
		const [e0x, e0y] = ponto(104, 36);
		const [e1x, e1y] = ponto(226, 36);
		const [d0x, d0y] = ponto(76, 36);
		const [d1x, d1y] = ponto(-46, 36);
		return (
			`M52 82L${n1(e0x)} ${n1(e0y)}A36 36 0 0 1 ${n1(e1x)} ${n1(e1y)}` +
			`M52 82L${n1(d0x)} ${n1(d0y)}A36 36 0 0 0 ${n1(d1x)} ${n1(d1y)}` +
			'M52 82l-7 9M52 82l7 9'
		);
	})();

	const seg = (n: number) => `${n.toFixed(2)}s`;

	/** As penas que a águia solta ao pousar na faixa: posição, deriva, giro e atraso fixos. */
	const PENAS = [
		{ x: 22, deriva: -14, giro: 150, atraso: 0.9, clara: false },
		{ x: 40, deriva: 18, giro: -170, atraso: 1.05, clara: true },
		{ x: 12, deriva: 26, giro: 200, atraso: 1.25, clara: false }
	];
</script>

<script lang="ts">
	/**
	 * Os resultados de um ano do Eagles Awards em cards, como em `ResultadosCards.dc.html`: a faixa
	 * do ano e um card por categoria, com quem venceu na frente e os indicados no verso. Sempre
	 * escuro, nos dois temas: é um palco.
	 */
	import { onMount } from 'svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { ARTE } from '$ui/arte';
	import { ehTituloDireto, juntarNomes, nomeDoRegistro } from '$shared/hall/regras';
	import type { EdicaoApi, RegistroApi } from '$shared/hall/tipos';
	import TextoOuro from './cerimonia/TextoOuro.svelte';
	import Retrato from './Retrato.svelte';

	let {
		edicao,
		imagens
	}: {
		edicao: EdicaoApi;
		/** Da `fotoUrl` da API para a URL local que a página já carregou. */
		imagens: Map<string, string>;
	} = $props();

	const uid = $props.id();

	let calmo = $state(false);
	onMount(() => {
		calmo = movimentoReduzido();
	});

	/** Os cards virados, por ano e categoria: outro ano começa com todos de frente. */
	let virados = $state<Record<string, boolean>>({});

	const cards = $derived(
		edicao.categorias.map((c, i) => {
			const vencedor = c.registros.find((r) => r.venceu) ?? null;
			const direto = ehTituloDireto(c);
			const nome = vencedor ? nomeDoRegistro(vencedor) : 'Vencedor ainda não definido';
			// A pessoa no fim da lista não espera mais que um segundo e pouco.
			const atraso = 0.25 + Math.min(i, 8) * 0.12;
			return {
				chave: `${edicao.ano}:${i}`,
				categoria: c.nome,
				registros: c.registros,
				vencedor,
				nome,
				direto,
				sozinho: edicao.categorias.length % 2 === 1 && i === edicao.categorias.length - 1,
				rotulo: direto ? `${c.nome}: ${nome}` : `${c.nome}: ${nome}. Toque para ver os indicados.`,
				descricao: direto
					? 'Nesta categoria só o vencedor foi registrado.'
					: `Indicados: ${juntarNomes(c.registros.map(nomeDoRegistro))}.`,
				atraso,
				luz: -i * 1.1
			};
		})
	);

	function membrosDe(r: RegistroApi) {
		return r.membros.map((m) => ({
			nome: m.nome,
			foto: m.fotoUrl ? (imagens.get(m.fotoUrl) ?? null) : null
		}));
	}

	function virar(chave: string) {
		virados[chave] = !virados[chave];
	}
</script>

{#snippet iconeVirar()}
	<svg
		viewBox="0 0 24 24"
		aria-hidden="true"
		fill="none"
		stroke="currentColor"
		stroke-width="2.2"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path d="M20 11a8 8 0 0 0-14.6-4.4M4 4v4h4M4 13a8 8 0 0 0 14.6 4.4M20 20v-4h-4" />
	</svg>
{/snippet}

{#snippet estrela()}
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path
			d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"
			fill="#f2c14e"
		/>
	</svg>
{/snippet}

<section class="resultados" class:calmo aria-labelledby="titulo-{uid}">
	<svg width="0" height="0" class="defs" aria-hidden="true">
		<defs>
			<linearGradient id="ouro-{uid}" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#fff1b8" />
				<stop offset=".35" stop-color="#f2c14e" />
				<stop offset=".72" stop-color="#c8902a" />
				<stop offset="1" stop-color="#7a4f10" />
			</linearGradient>
		</defs>
	</svg>

	{#key edicao.ano}
		<div class="faixa">
			<!-- A águia chega com a estrela e pousa na faixa; algumas penas caem, uma vez só. -->
			<img
				class="aguia-faixa"
				src={ARTE.estrela.src}
				alt=""
				width="64"
				height="60"
				decoding="async"
			/>
			{#each PENAS as p, i (i)}
				<img
					class="pena-faixa"
					src={p.clara ? '/arte/pena-clara.webp' : '/arte/pena.webp'}
					alt=""
					width="84"
					height={p.clara ? 368 : 371}
					style="left: {p.x}px; --deriva: {p.deriva}px; --giro: {p.giro}deg; animation-delay: {seg(
						p.atraso
					)}"
				/>
			{/each}
			<div>
				<h2 class="titulo" id="titulo-{uid}">
					<TextoOuro texto="Eagles Awards {edicao.ano}" atraso={1} brilhar={!calmo} />
				</h2>
				<p class="sub">Premiação do último PG do ano</p>
			</div>
		</div>

		<ul class="cards">
			{#each cards as c (c.chave)}
				{@const virado = !!virados[c.chave]}
				<li class="lugar" class:sozinho={c.sozinho} style="animation-delay: {seg(c.atraso)}">
					<button
						type="button"
						class="card"
						class:virado
						aria-pressed={virado}
						aria-label={c.rotulo}
						aria-describedby="descricao-{uid}-{c.chave.replace(':', '-')}"
						onclick={() => virar(c.chave)}
					>
						<span class="giro">
							<span class="face frente" aria-hidden={virado}>
								<span class="luz" style="animation-delay: {seg(c.luz)}"></span>
								<span class="miolo">
									<span class="varredura" style="animation-delay: {seg(c.atraso + 0.6)}"></span>
									<span class="categoria">{c.categoria}</span>
									<span class="coroa" style="animation-delay: {seg(c.atraso + 0.35)}">
										<svg viewBox="0 0 104 92" width="104" height="92" aria-hidden="true">
											<path
												d={HASTES}
												fill="none"
												stroke="#c8902a"
												stroke-width="3"
												stroke-linecap="round"
												stroke-linejoin="round"
											/>
											<path d={FOLHAS} fill="url(#ouro-{uid})" />
											<circle cx="52" cy="82" r="3.5" fill="#f2c14e" />
										</svg>
										{#if c.vencedor}
											<span class="rosto">
												<Retrato
													membros={membrosDe(c.vencedor)}
													tamanho={c.vencedor.membros.length > 1 ? 40 : 46}
												/>
											</span>
										{/if}
									</span>
									<span class="vencedor">{c.nome}</span>
									{#if !c.direto}
										<span class="dica">{@render iconeVirar()}Indicados</span>
									{/if}
								</span>
							</span>

							<span class="face verso" aria-hidden={!virado}>
								<span class="brasao-verso"></span>
								<span class="categoria-verso">{c.categoria}</span>
								{#if c.direto}
									<span class="so-vencedor">Nesta categoria só o vencedor foi registrado.</span>
									<span class="lista">
										<span class="linha venceu">{@render estrela()}<span>{c.nome}</span></span>
									</span>
								{:else}
									<span class="rotulo">Indicados</span>
									<span class="lista">
										{#each c.registros as r, j (j)}
											<span class="linha" class:venceu={r.venceu}>
												{@render estrela()}
												<span>
													{nomeDoRegistro(r)}{#if r.venceu}<span class="visualmente-oculto"
															>, vencedor</span
														>{/if}
												</span>
											</span>
										{/each}
									</span>
								{/if}
								<span class="dica dica-verso">{@render iconeVirar()}Voltar</span>
							</span>
						</span>
					</button>
					<!-- Para leitores de tela, que leem o nome do botão e não o que está dentro dele. -->
					<span id="descricao-{uid}-{c.chave.replace(':', '-')}" hidden>{c.descricao}</span>
				</li>
			{/each}
		</ul>
	{/key}
</section>

<style>
	/* O palco: sempre escuro, nos dois temas, como a estante. */
	.resultados {
		width: 100%;
		max-width: 640px;
		margin-inline: auto;
		box-sizing: border-box;
		padding: 14px 12px 16px;
		border-radius: 12px;
		border-top: 2px solid #5c3a0c;
		background: linear-gradient(180deg, #1d0d11, #14080b);
		box-shadow:
			0 24px 40px rgba(0, 0, 0, 0.45),
			inset 0 1px 0 rgba(255, 241, 184, 0.06);
		color: #f4eeee;
	}

	.defs {
		position: absolute;
	}

	.faixa {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 2px 4px 14px;
	}

	/* Chega do alto à direita e pousa ao lado do título (para onde a águia olha é a esquerda). */
	.aguia-faixa {
		flex: none;
		width: 64px;
		height: auto;
		animation: pousar 0.8s cubic-bezier(0.2, 0.8, 0.3, 1) 0.3s both;
	}

	@keyframes pousar {
		0% {
			opacity: 0;
			transform: translate(46px, -40px) rotate(10deg) scale(0.7);
		}
		35% {
			opacity: 1;
		}
		75% {
			transform: translate(-2px, 3px) rotate(-2deg);
		}
	}

	/* Caem por cima dos cards e somem antes do fim da faixa: nada sai do palco. */
	.pena-faixa {
		position: absolute;
		top: 34px;
		z-index: 2;
		width: 11px;
		height: auto;
		max-width: none;
		opacity: 0;
		pointer-events: none;
		animation: pena-cai 2.2s ease-in both;
	}

	@keyframes pena-cai {
		0% {
			opacity: 0;
			transform: translate(0, 0) rotate(0deg);
		}
		15% {
			opacity: 0.9;
		}
		100% {
			opacity: 0;
			transform: translate(var(--deriva), 130px) rotate(var(--giro));
		}
	}

	.titulo {
		margin: 0;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: 26px;
		line-height: 1.1;
	}

	.sub {
		margin: 2px 0 0;
		font-size: 13px;
		color: #cbb5b8;
	}

	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}

	.lugar {
		min-height: 212px;
		animation: distribuir 0.65s cubic-bezier(0.2, 0.9, 0.3, 1.15) both;
	}

	/* Quando sobra um, o último fica no meio. */
	.lugar.sozinho {
		grid-column: 1 / -1;
		justify-self: center;
		width: calc(50% - 6px);
	}

	.card {
		display: block;
		width: 100%;
		height: 100%;
		padding: 0;
		border: 0;
		border-radius: 18px;
		background: transparent;
		color: #f4eeee;
		font: inherit;
		text-align: center;
		perspective: 900px;
		cursor: pointer;
	}

	.card:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	/* As duas faces ocupam a mesma célula: o card tem a altura da face mais alta. */
	.giro {
		display: grid;
		height: 100%;
		transform-style: preserve-3d;
		transition: transform 0.7s cubic-bezier(0.3, 0.7, 0.2, 1);
	}

	.virado .giro {
		transform: rotateY(180deg);
	}

	.face {
		grid-area: 1 / 1;
		position: relative;
		box-sizing: border-box;
		border-radius: 18px;
		overflow: hidden;
		-webkit-backface-visibility: hidden;
		backface-visibility: hidden;
	}

	/* ---- Frente ---- */
	.frente {
		display: flex;
		padding: 1.5px;
		background: #3b1e25;
	}

	/* A luz dourada que corre pela borda: um cone de luz girando atrás do miolo. O quadrado tem
	   o dobro da largura do card, para cobrir os cantos em qualquer ângulo. */
	.luz {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 200%;
		aspect-ratio: 1;
		margin: -100% 0 0 -100%;
		background: conic-gradient(
			from 0deg,
			rgba(242, 193, 78, 0) 0deg,
			rgba(242, 193, 78, 0) 230deg,
			#7a4f10 275deg,
			#f2c14e 318deg,
			#fff1b8 342deg,
			rgba(242, 193, 78, 0) 360deg
		);
		animation: girar 4.5s linear infinite;
	}

	.miolo {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		box-sizing: border-box;
		padding: 12px 10px 10px;
		border-radius: 16.5px;
		overflow: hidden;
		background: radial-gradient(120% 75% at 50% 40%, #3a161d 0%, #1d0d11 60%, #160a0d 100%);
	}

	.varredura {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			105deg,
			rgba(255, 241, 184, 0) 30%,
			rgba(255, 241, 184, 0.2) 50%,
			rgba(255, 241, 184, 0) 70%
		);
		transform: translateX(120%);
		animation: varrer 1.2s ease-in-out both;
		pointer-events: none;
	}

	.categoria {
		position: relative;
		min-height: 33px;
		display: flex;
		align-items: center;
		font-size: 13px;
		font-weight: 700;
		line-height: 1.25;
		color: #f2c14e;
		overflow-wrap: anywhere;
	}

	.coroa {
		position: relative;
		flex: none;
		width: 104px;
		height: 92px;
		animation: brotar 0.8s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
	}

	.coroa svg {
		display: block;
	}

	/* O retrato no meio da coroa (o centro do círculo das folhas, em 52, 46). */
	.rosto {
		position: absolute;
		left: 52px;
		top: 46px;
		display: flex;
		transform: translate(-50%, -50%);
	}

	.vencedor {
		position: relative;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: 16px;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.dica {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		font-size: 12px;
		font-weight: 600;
		color: #cbb5b8;
	}

	.dica svg,
	.linha svg {
		flex: none;
		width: 14px;
		height: 14px;
	}

	/* ---- Verso ---- */
	.verso {
		transform: rotateY(180deg);
		display: flex;
		flex-direction: column;
		padding: 12px 11px 10px;
		border: 1.5px solid #c8902a;
		background:
			repeating-linear-gradient(
				45deg,
				rgba(242, 193, 78, 0.06) 0 1.5px,
				rgba(242, 193, 78, 0) 1.5px 12px
			),
			repeating-linear-gradient(
				-45deg,
				rgba(242, 193, 78, 0.06) 0 1.5px,
				rgba(242, 193, 78, 0) 1.5px 12px
			),
			linear-gradient(180deg, #1d0d11, #14080b);
		text-align: left;
	}

	/* O brasão dos Eagles (a cabeça da águia) em ouro, apagado, no canto do verso. */
	.brasao-verso {
		position: absolute;
		z-index: -1;
		right: -16%;
		bottom: -12%;
		width: 76%;
		aspect-ratio: 742 / 779;
		background: linear-gradient(135deg, #fff1b8, #f2c14e 35%, #c8902a 72%, #7a4f10);
		-webkit-mask: url('/arte/aguia-marca-dagua.svg') center / contain no-repeat;
		mask: url('/arte/aguia-marca-dagua.svg') center / contain no-repeat;
		opacity: 0.18;
		pointer-events: none;
	}

	.categoria-verso {
		font-size: 13px;
		font-weight: 700;
		line-height: 1.25;
		color: #f2c14e;
		overflow-wrap: anywhere;
	}

	.rotulo {
		margin-top: 10px;
		font-size: 12px;
		font-weight: 600;
		color: #cbb5b8;
	}

	.so-vencedor {
		margin-top: 10px;
		font-size: 13px;
		line-height: 1.35;
		color: #cbb5b8;
	}

	.lista {
		margin-top: 6px;
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.so-vencedor + .lista {
		margin-top: 8px;
	}

	.linha {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		font-size: 13px;
		font-weight: 500;
		line-height: 1.25;
		color: #cbb5b8;
		overflow-wrap: anywhere;
	}

	.linha svg {
		margin-top: 1px;
		visibility: hidden;
	}

	.linha.venceu {
		font-weight: 700;
		color: #f2c14e;
	}

	.linha.venceu svg {
		visibility: visible;
	}

	.dica-verso {
		justify-content: flex-start;
		margin-top: auto;
		padding-top: 10px;
	}

	@keyframes distribuir {
		from {
			opacity: 0;
			transform: translateY(70px) rotate(-7deg) scale(0.86);
		}
	}

	@keyframes varrer {
		from {
			transform: translateX(-120%);
		}
	}

	@keyframes girar {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes brotar {
		from {
			opacity: 0;
			transform: scale(0.3) rotate(-30deg);
		}
		70% {
			opacity: 1;
			transform: scale(1.08) rotate(4deg);
		}
	}

	/* Movimento reduzido: tudo já no lugar, e o card vira sem girar. */
	.calmo :is(.aguia-faixa, .pena-faixa, .lugar, .luz, .varredura, .coroa) {
		animation: none;
	}

	.calmo .giro {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		:is(.aguia-faixa, .pena-faixa, .lugar, .luz, .varredura, .coroa) {
			animation: none;
		}

		.giro {
			transition: none;
		}
	}
</style>
