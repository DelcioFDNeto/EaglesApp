<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { toasts } from '$lib/toasts.svelte';
	import { modeloExclusivoDaForma } from '$shared/hall/colecao';
	import type { TrofeuApi } from '$shared/hall/tipos';
	import {
		ASSETS_TEMA_STAR_WARS,
		estiloCssDoHall,
		nomeDoTemaVisual,
		type ConfigVisualHall
	} from '$shared/hall/visual';
	import { ErroHall, apagarTrofeu } from './api';
	import { compartilharLink } from './compartilhar';
	import { inclinacao3d } from './efeitos';
	import Galeria from './Galeria.svelte';
	import { deslize, type Direcao } from './gestos';
	import Nicho from './Nicho.svelte';
	import QuadroArte from './QuadroArte.svelte';
	import Trofeu from './Trofeu.svelte';
	import Trofeu3D from './Trofeu3D.svelte';
	import { visualHall } from './visual.svelte';

	let {
		trofeus,
		indice = $bindable(0),
		imagens,
		config = undefined,
		temaProprio = false,
		podeGerenciar,
		aoApagado
	}: {
		trofeus: TrofeuApi[];
		indice: number;
		/** Da `url` da API para a URL local que a página já carregou. */
		imagens: Map<string, string>;
		/** Tema visual resolvido para o ano do troféu exibido (ou global quando omitido). */
		config?: ConfigVisualHall;
		/** Verdadeiro quando o ano deste troféu possui tema próprio salvo. */
		temaProprio?: boolean;
		podeGerenciar: boolean;
		aoApagado: () => void;
	} = $props();

	const uid = $props.id();

	let calmo = $state(false);
	onMount(() => {
		calmo = movimentoReduzido();
	});

	const total = $derived(trofeus.length);
	const posicao = $derived(Math.min(Math.max(indice, 0), Math.max(total - 1, 0)));
	const atual = $derived(trofeus[posicao]);
	const modeloExclusivoAtual = $derived(modeloExclusivoDaForma(atual?.forma));
	const anteriorTrofeu = $derived(posicao > 0 ? trofeus[posicao - 1] : null);
	const proximoTrofeu = $derived(posicao < total - 1 ? trofeus[posicao + 1] : null);

	/** Ângulos sutis das polaroids da galeria para dar aspecto tátil sem atrapalhar a leitura. */
	const ANGULOS_POLAROID = [-3, 2.2, -1.6, 2.8, -2.4, 1.8];

	/** Direção da troca para animar a peça sem relançar o holofote toda vez. */
	let direcaoTroca = $state<'inicial' | 'proximo' | 'anterior'>('inicial');
	const cfg = $derived(config ?? visualHall.config);
	const estiloCss = $derived(estiloCssDoHall(cfg));
	const ehStarWars = $derived(cfg.efeitos3d.cenarioTema === 'star-wars');
	const usarTrofeu3D = $derived(cfg.efeitos3d.modo !== 'classico');
	const starWarsAssets = $derived(ehStarWars && cfg.efeitos3d.usarAssetsTematicos);
	const nomeTemaAtual = $derived(nomeDoTemaVisual(cfg));
	const dirNumero = $derived<-1 | 0 | 1>(
		direcaoTroca === 'proximo' ? 1 : direcaoTroca === 'anterior' ? -1 : 0
	);

	function ir(direcao: Direcao) {
		if (direcao === 'anterior' && posicao > 0) {
			direcaoTroca = 'anterior';
			indice = posicao - 1;
		} else if (direcao === 'proximo' && posicao < total - 1) {
			direcaoTroca = 'proximo';
			indice = posicao + 1;
		}
	}

	function aoTeclar(e: KeyboardEvent) {
		if (galeriaAberta || confirmando || total <= 1) return;
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		if (e.defaultPrevented) return;
		const alvo = e.target as HTMLElement | null;
		if (
			alvo &&
			(alvo.tagName === 'INPUT' ||
				alvo.tagName === 'TEXTAREA' ||
				alvo.tagName === 'SELECT' ||
				alvo.isContentEditable ||
				alvo.closest('[role="tablist"], [role="radiogroup"]'))
		) {
			return;
		}
		if (e.key === 'ArrowLeft') {
			e.preventDefault();
			ir('anterior');
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			ir('proximo');
		}
	}

	function compartilhar() {
		if (!atual || typeof window === 'undefined') return;
		const url = new URL(window.location.href);
		url.searchParams.delete('aba');
		url.searchParams.set('visao', 'detalhe');
		url.searchParams.set('t', atual.id);
		void compartilharLink(`${atual.nome} (${atual.ano}) · Hall da Fama Eagles`, url.toString());
	}

	// ---- Galeria: a arte sozinha ou as fotos ----------------------------------------
	let galeriaAberta = $state(false);
	let galeriaIndice = $state(0);
	let galeriaFonte = $state<'arte' | 'fotos'>('fotos');

	const itensDaGaleria = $derived.by(() => {
		if (!atual) return [];
		if (galeriaFonte === 'arte' && atual.arte) {
			return [{ src: imagens.get(atual.arte.url) ?? '', alt: `Arte de ${atual.nome}` }];
		}
		const n = atual.fotos.length;
		return atual.fotos.map((f, i) => ({
			src: imagens.get(f.url) ?? '',
			alt: `Foto ${i + 1} de ${n}: ${atual.nome}`
		}));
	});

	function abrirArte() {
		galeriaFonte = 'arte';
		galeriaIndice = 0;
		galeriaAberta = true;
	}

	function abrirFoto(i: number) {
		galeriaFonte = 'fotos';
		galeriaIndice = i;
		galeriaAberta = true;
	}

	// ---- Apagar ----------------------------------------------------------------------
	let confirmando = $state(false);
	let apagando = $state(false);
	let erroApagar = $state<string | undefined>(undefined);

	function pedirParaApagar() {
		erroApagar = undefined;
		confirmando = true;
	}

	async function apagar() {
		if (!atual) return;
		apagando = true;
		erroApagar = undefined;
		try {
			await apagarTrofeu(atual.id);
			confirmando = false;
			toasts.sucesso('Troféu apagado');
			aoApagado();
		} catch (e) {
			erroApagar = e instanceof ErroHall ? e.message : 'Não foi possível apagar. Tente de novo.';
		} finally {
			apagando = false;
		}
	}

	// Os brilhos em volta do troféu, em relação ao centro do pedestal (do protótipo).
	const ESTRELAS = [
		{ x: -71, y: 92, cor: '#fff1b8', atraso: 1.3 },
		{ x: 61, y: 128, cor: '#f2c14e', atraso: 2 },
		{ x: 33, y: 70, cor: '#fff1b8', atraso: 2.7 }
	];
</script>

<svelte:window onkeydown={aoTeclar} />

{#if atual}
	<div
		class="detalhe"
		class:calmo
		class:star-wars={ehStarWars}
		data-ano={atual.ano}
		data-tema-proprio={temaProprio ? 'true' : undefined}
		style={estiloCss}
	>
		<!-- O deslizar vale no nicho inteiro; as setas ficam por cima das paredes. -->
		<div
			class="vitrine"
			use:deslize={ir}
			use:inclinacao3d={{
				maxGrausX: Math.round(cfg.efeitos3d.inclinacaoMax * 0.7),
				maxGrausY: cfg.efeitos3d.inclinacaoMax,
				desativado: calmo
			}}
		>
			<Nicho alto placa={String(atual.ano)} seloTema={temaProprio ? nomeTemaAtual : null}>
				{#if starWarsAssets}
					<img
						class="fundo-tematico-detalhe"
						src={ASSETS_TEMA_STAR_WARS.fundo}
						alt=""
						aria-hidden="true"
						decoding="async"
					/>
					<img
						class="selo-galatico-detalhe"
						src={ASSETS_TEMA_STAR_WARS.brasao}
						alt=""
						width="36"
						height="36"
						aria-hidden="true"
						decoding="async"
					/>
				{/if}
				{#if anteriorTrofeu}
					<button
						type="button"
						class="vizinho anterior-vizinho"
						aria-label="Ir para o troféu anterior: {anteriorTrofeu.nome}"
						onclick={() => ir('anterior')}
					>
						<Trofeu
							forma={anteriorTrofeu.forma}
							emblema={anteriorTrofeu.emblema}
							metal={anteriorTrofeu.metal}
							largura={72}
						/>
					</button>
				{/if}
				{#if proximoTrofeu}
					<button
						type="button"
						class="vizinho proximo-vizinho"
						aria-label="Ir para o próximo troféu: {proximoTrofeu.nome}"
						onclick={() => ir('proximo')}
					>
						<Trofeu
							forma={proximoTrofeu.forma}
							emblema={proximoTrofeu.emblema}
							metal={proximoTrofeu.metal}
							largura={72}
						/>
					</button>
				{/if}
				<span class="reflexo-vitrine" aria-hidden="true"></span>

				{#key atual.id}
					<div
						class="cena"
						class:com-arte={atual.arte !== null}
						class:troca={direcaoTroca !== 'inicial'}
						class:vem-direita={direcaoTroca === 'proximo'}
						class:vem-esquerda={direcaoTroca === 'anterior'}
					>
						{#if atual.arte}
							<div class="parede-arte">
								<span class="luminaria-quadro" aria-hidden="true"></span>
								<QuadroArte
									src={imagens.get(atual.arte.url) ?? null}
									formato={atual.arte.formato}
									tamanho="parede"
									alt={atual.nome}
									aoAbrir={abrirArte}
								/>
								<span class="luz-quadro" aria-hidden="true"></span>
							</div>
						{/if}
						<span class="halo" aria-hidden="true"></span>
						<span class="luminaria" aria-hidden="true"></span>
						<span class="holofote" aria-hidden="true"></span>
						{#if usarTrofeu3D}
							<div class="palco-trofeu-3d">
								<Trofeu3D
									forma={atual.forma}
									emblema={atual.emblema}
									metal={atual.metal}
									config={cfg}
									{calmo}
									direcaoEntrada={dirNumero}
									larguraFallback={112}
								/>
							</div>
						{:else}
							<svg class="pedestal" viewBox="0 0 150 56" width="150" height="56" aria-hidden="true">
								<defs>
									<linearGradient id="{uid}-pedestal" x1="0" y1="0" x2="1" y2="0">
										<stop offset="0" stop-color="#160709" />
										<stop offset=".45" stop-color="#5a2a33" />
										<stop offset=".6" stop-color="#3b1a20" />
										<stop offset="1" stop-color="#160709" />
									</linearGradient>
									<linearGradient id="{uid}-ouro" x1="0" y1="0" x2="1" y2="1">
										<stop offset="0" stop-color="#fff1b8" />
										<stop offset=".35" stop-color="#f2c14e" />
										<stop offset=".72" stop-color="#c8902a" />
										<stop offset="1" stop-color="#7a4f10" />
									</linearGradient>
								</defs>
								<ellipse cx="75" cy="46" rx="74" ry="9" fill="#000000" opacity=".55" />
								<path d="M19 12V40A56 10 0 0 0 131 40V12Z" fill="url(#{uid}-pedestal)" />
								<ellipse
									cx="75"
									cy="12"
									rx="56"
									ry="10"
									fill="#2a1116"
									stroke="url(#{uid}-ouro)"
									stroke-width="2"
								/>
								<ellipse cx="75" cy="13" rx="26" ry="4" fill="#000000" opacity=".5" />
							</svg>
							<div class="lugar-trofeu">
								<div class="pouso">
									<div class="inspecao-trofeu">
										<div class="giro">
											<Trofeu
												forma={atual.forma}
												emblema={atual.emblema}
												metal={atual.metal}
												largura={112}
											/>
										</div>
									</div>
								</div>
							</div>
						{/if}
						{#each ESTRELAS as e, i (i)}
							<svg
								class="estrela"
								viewBox="0 0 16 16"
								aria-hidden="true"
								style:left="calc(50% + var(--dx) + {e.x}px)"
								style:top="{e.y}px"
								style:animation-delay="{e.atraso}s"
							>
								<path d="M8 0l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill={e.cor} />
							</svg>
						{/each}
					</div>
				{/key}
			</Nicho>
			{#if usarTrofeu3D && cfg.efeitos3d.orbitarTrofeu && !calmo}
				<span class="dica-3d" aria-hidden="true">
					<Icone nome="cubo3d" tamanho={13} />
					<span>360°</span>
				</span>
			{/if}
			<button
				type="button"
				class="seta anterior"
				aria-label="Troféu anterior"
				disabled={posicao === 0}
				onclick={() => ir('anterior')}
			>
				<Icone nome="chevron_esquerda" tamanho={22} />
			</button>
			<button
				type="button"
				class="seta proxima"
				aria-label="Próximo troféu"
				disabled={posicao === total - 1}
				onclick={() => ir('proximo')}
			>
				<Icone nome="chevron_direita" tamanho={22} />
			</button>
		</div>

		<div class="visualmente-oculto" role="status" aria-live="polite" aria-atomic="true">
			{#if direcaoTroca !== 'inicial'}
				{atual.nome}, {posicao + 1} de {total}
			{/if}
		</div>

		{#key atual.id}
			<div class="info">
				<h2>{atual.nome}</h2>
				<div class="linha">
					<span class="ano">{atual.ano}</span>
					{#if modeloExclusivoAtual}
						<span class="selo-exclusivo">Exclusivo · {modeloExclusivoAtual.rotulo}</span>
					{/if}
					{#if atual.evento}
						{#if atual.evento.id}
							<a class="evento" href="/eventos/{atual.evento.id}">{atual.evento.titulo}</a>
						{:else}
							<span class="evento">{atual.evento.titulo}</span>
						{/if}
					{/if}
					<span class="posicao">{posicao + 1} de {total}</span>
				</div>
				{#if atual.texto}
					<p class="texto">{atual.texto}</p>
				{/if}
				{#if atual.fotos.length > 0}
					<div class="fotos">
						<span class="rotulo-fotos">Fotos</span>
						<div class="miniaturas">
							{#each atual.fotos as foto, i (foto.arquivoId)}
								{@const src = imagens.get(foto.url)}
								{@const angulo = ANGULOS_POLAROID[i % ANGULOS_POLAROID.length]}
								<button
									type="button"
									class="miniatura"
									style:--ang="{angulo}deg"
									style:--polaroid-atraso="{70 + Math.min(i, 5) * 45}ms"
									aria-label="Abrir foto {i + 1} de {atual.fotos.length}"
									onclick={() => abrirFoto(i)}
								>
									<span class="foto-quadro">
										{#if src}
											<img {src} alt="" draggable="false" />
										{/if}
									</span>
								</button>
							{/each}
						</div>
					</div>
				{/if}
				<div class="acoes">
					<Botao variante="secundario" onclick={compartilhar}>
						<Icone nome="compartilhar" tamanho={16} />
						Compartilhar
					</Botao>
					{#if podeGerenciar}
						<Botao variante="secundario" href="/hall-da-fama/trofeus/{atual.id}">Editar</Botao>
						<Botao variante="destrutivo" onclick={pedirParaApagar}>Apagar</Botao>
					{/if}
				</div>
			</div>
		{/key}
	</div>

	<Galeria imagens={itensDaGaleria} bind:indice={galeriaIndice} bind:aberta={galeriaAberta} />

	<Confirmacao
		bind:aberta={confirmando}
		titulo="Apagar troféu?"
		rotuloConfirmar="Apagar"
		tom="perigo"
		carregando={apagando}
		erro={erroApagar}
		aoConfirmar={apagar}
	>
		<p>O troféu, a arte e as fotos saem do Hall. Não dá para desfazer.</p>
	</Confirmacao>
{/if}

<style>
	.detalhe {
		width: 100%;
		max-width: 640px;
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	/* O armário em volta do nicho, reagindo ao Estúdio Visual em tempo real. */
	.vitrine {
		position: relative;
		container-type: inline-size;
		padding: 8px 8px 10px;
		border-radius: 16px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.28);
		border-top: 2px solid var(--hall-ouro-escuro, #5c3a0c);
		background: linear-gradient(
			180deg,
			var(--hall-gabinete-topo, #2a1116),
			var(--hall-fundo-1, #170809)
		);
		box-shadow:
			0 26px 52px rgba(0, 0, 0, 0.65),
			0 0 calc(26px * var(--hall-bloom, 0.85)) rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.14),
			inset 0 1px 0 rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.12);
		touch-action: pan-y;
	}

	.dica-3d {
		position: absolute;
		top: 14px;
		right: 16px;
		z-index: 6;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 3px 9px;
		border-radius: 999px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.38);
		background: rgba(var(--hall-fundo-1-rgb, 18, 5, 8), 0.72);
		-webkit-backdrop-filter: blur(8px);
		backdrop-filter: blur(8px);
		color: var(--hall-brilho, #fff1b8);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.05em;
		pointer-events: none;
	}

	.palco-trofeu-3d {
		position: absolute;
		left: calc(50% + var(--dx) - 118px);
		top: 18px;
		width: 236px;
		height: 256px;
		z-index: 3;
		pointer-events: auto;
	}

	.fundo-tematico-detalhe {
		position: absolute;
		inset: 0;
		z-index: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0.8;
		pointer-events: none;
		user-select: none;
	}

	.selo-galatico-detalhe {
		position: absolute;
		top: 14px;
		left: 32px;
		z-index: 6;
		width: 40px;
		height: 40px;
		object-fit: contain;
		pointer-events: none;
		filter: drop-shadow(0 0 12px rgba(255, 46, 76, 0.72))
			drop-shadow(0 0 18px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.38));
	}

	@container (max-width: 420px) {
		.cena.com-arte .palco-trofeu-3d {
			left: calc(50% + var(--dx) - 96px);
			top: 30px;
			width: 192px;
			height: 238px;
		}
	}

	/* A cena dentro do nicho: tudo medido a partir do centro, como no protótipo (350 px).
	   Com arte, o pedestal vai 53 px para a direita e o quadro fica na parede, à esquerda. */
	.cena {
		--dx: 0px;
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.cena.com-arte {
		--dx: 53px;
	}

	.parede-arte {
		position: absolute;
		left: calc(50% - 112px);
		top: 38px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		pointer-events: auto;
		transform: perspective(640px) rotateX(calc(var(--tilt-rx, 0deg) * 0.55))
			rotateY(calc(var(--tilt-ry, 0deg) * 0.55));
		transition: transform var(--tilt-dur, 360ms) var(--ease-saida);
	}

	/* Reflexo especular óptico que acompanha o ponteiro no vidro da vitrine. */
	.reflexo-vitrine {
		position: absolute;
		inset: 0;
		z-index: 3;
		pointer-events: none;
		opacity: calc(var(--tilt-ativo, 0) * 0.85);
		background: radial-gradient(
			circle 170px at var(--brilho-x, 50%) var(--brilho-y, 38%),
			rgba(255, 241, 184, 0.16),
			rgba(242, 193, 78, 0.05) 48%,
			transparent 76%
		);
		transition: opacity 240ms var(--ease-saida);
	}

	/* Prévia desfocada dos troféus vizinhos nas bordas (Carrossel Foco). */
	.vizinho {
		position: absolute;
		top: 132px;
		z-index: 1;
		padding: 6px;
		border: 0;
		border-radius: 10px;
		background: none;
		cursor: pointer;
		touch-action: manipulation;
		opacity: 0.28;
		filter: blur(1.6px) saturate(0.75);
		transform: scale(0.76);
		transition:
			opacity 220ms var(--ease-saida),
			filter 220ms var(--ease-saida),
			transform 220ms var(--ease-saida);
	}

	.anterior-vizinho {
		left: 44px;
	}

	.proximo-vizinho {
		right: 44px;
	}

	@media (hover: hover) and (pointer: fine) {
		.vizinho:hover {
			opacity: 0.62;
			filter: blur(0.4px) saturate(0.95);
			transform: scale(0.84) translateY(-3px);
		}
	}

	.vizinho:focus-visible {
		opacity: 0.75;
		filter: none;
		outline: 2px solid #f2c14e;
		outline-offset: 2px;
	}

	@container (max-width: 440px) {
		.vizinho {
			display: none;
		}
	}

	.luminaria-quadro {
		position: relative;
		align-self: center;
		width: 36px;
		height: 6px;
		margin-bottom: 5px;
		box-sizing: border-box;
		border-radius: 3px;
		background: #2a1116;
		border: 1px solid #5c3a0c;
	}

	.luminaria-quadro::after {
		content: '';
		position: absolute;
		left: 3px;
		right: 3px;
		bottom: -2px;
		height: 2px;
		border-radius: 1px;
		background: #fff1b8;
	}

	.luz-quadro {
		position: absolute;
		left: 0;
		right: 0;
		top: 7px;
		height: 80px;
		background: linear-gradient(to bottom, rgba(255, 232, 170, 0.26), rgba(255, 232, 170, 0));
		clip-path: polygon(28% 0, 72% 0, 100% 100%, 0 100%);
		pointer-events: none;
	}

	.halo,
	.luminaria,
	.holofote,
	.pedestal,
	.lugar-trofeu,
	.estrela {
		position: absolute;
		pointer-events: none;
	}

	.halo {
		left: calc(50% + var(--dx) - 110px);
		top: 20px;
		width: 220px;
		height: 220px;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), calc(0.3 * var(--hall-bloom, 1))),
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0) 65%
		);
		animation: pulsar 2.4s ease-in-out 1s infinite;
	}

	.luminaria {
		left: calc(50% + var(--dx) - 12px);
		top: 18px;
		width: 24px;
		height: 14px;
		box-sizing: border-box;
		border-radius: 4px;
		background: var(--hall-fundo-1, #1a0a0d);
		border: 1px solid var(--hall-ouro-escuro, #3b1e25);
	}

	.luminaria::after {
		content: '';
		position: absolute;
		left: 3px;
		right: 3px;
		bottom: -2px;
		height: 3px;
		border-radius: 1.5px;
		background: var(--hall-brilho, #fff1b8);
	}

	.holofote {
		left: calc(50% + var(--dx) - 65px);
		top: 32px;
		width: 130px;
		height: 196px;
		background: linear-gradient(
			to bottom,
			rgba(var(--hall-luz-rgb, 255, 232, 170), calc(0.36 * var(--hall-holofotes, 1))),
			rgba(var(--hall-luz-rgb, 255, 232, 170), 0.04)
		);
		clip-path: polygon(44% 0, 56% 0, 100% 100%, 0 100%);
		animation: acender 0.9s linear 0.05s both;
	}

	/* Nas trocas entre troféus o holofote permanece aceso, evitando piscar repetido. */
	.cena.troca .holofote {
		animation: none;
	}

	.pedestal {
		left: calc(50% + var(--dx) - 75px);
		top: 216px;
	}

	.lugar-trofeu {
		left: calc(50% + var(--dx) - 56px);
		top: 88px;
		width: 112px;
		height: 140px;
	}

	.pouso {
		perspective: 600px;
		animation: pousar 0.68s var(--ease-saida) 0.14s both;
	}

	.cena.vem-direita .pouso,
	.cena.vem-direita .parede-arte {
		animation: deslizar-direita 280ms var(--ease-saida) both;
	}

	.cena.vem-esquerda .pouso,
	.cena.vem-esquerda .parede-arte {
		animation: deslizar-esquerda 280ms var(--ease-saida) both;
	}

	.inspecao-trofeu {
		transform-style: preserve-3d;
		transform: rotateX(var(--tilt-rx, 0deg)) rotateY(var(--tilt-ry, 0deg));
		transition: transform var(--tilt-dur, 380ms) var(--ease-saida);
	}

	.giro {
		--brilho: running;
		--brilho-atraso: 1.1s;
		animation: girar 6s ease-in-out 1s infinite alternate;
		animation-play-state: var(--tilt-pausa, running);
	}

	@container (max-width: 420px) {
		.cena.com-arte {
			--dx: 46px;
		}

		.parede-arte {
			left: calc(50% - 108px);
			top: 44px;
			--escala-parede: 0.74;
		}

		.cena.com-arte .pedestal {
			transform: scale(0.84);
			transform-origin: center bottom;
		}

		.cena.com-arte .lugar-trofeu {
			top: 96px;
			transform: scale(0.86);
			transform-origin: center bottom;
		}
	}

	.estrela {
		width: 14px;
		height: 14px;
		opacity: 0;
		animation: cintilar 2.2s ease-in-out infinite;
	}

	.seta {
		position: absolute;
		top: 118px;
		z-index: 6;
		width: 44px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		border: 1px solid #5c3a0c;
		border-radius: 50%;
		background: rgba(20, 8, 11, 0.78);
		color: #f2c14e;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color 160ms var(--ease-saida),
			border-color 160ms var(--ease-saida),
			color 160ms var(--ease-saida);
	}

	@media (hover: hover) {
		.seta:not(:disabled):hover {
			background: rgba(48, 18, 24, 0.92);
			border-color: #f2c14e;
			color: #fff1b8;
			transform: scale(1.06);
		}
	}

	.seta:not(:disabled):active {
		transform: scale(0.94);
	}

	.seta:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.seta:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	.anterior {
		left: 6px;
	}

	.proxima {
		right: 6px;
	}

	@container (max-width: 420px) {
		.anterior {
			left: 4px;
		}

		.proxima {
			right: 4px;
		}
	}

	/* Abaixo do nicho: o texto segue o tema do app e aparece sem atrasar a leitura. */
	.info {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.info > * {
		animation: surgir 260ms var(--ease-saida) both;
	}

	.info > :nth-child(1) {
		animation-delay: 40ms;
	}

	.info > :nth-child(2) {
		animation-delay: 85ms;
	}

	.info > :nth-child(3) {
		animation-delay: 125ms;
	}

	.info > :nth-child(n + 4) {
		animation-delay: 165ms;
	}

	h2 {
		margin: 0;
		font-family: var(--fonte-titulo);
		font-weight: 700;
		font-size: 22px;
		line-height: 1.15;
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.linha {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2) 10px;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.ano {
		height: 24px;
		padding: 0 10px;
		display: inline-flex;
		align-items: center;
		border-radius: 999px;
		border: 1px solid var(--mod-hall);
		color: var(--mod-hall);
		font-weight: 700;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}

	.selo-exclusivo {
		height: 24px;
		padding: 0 10px;
		display: inline-flex;
		align-items: center;
		border-radius: 999px;
		border: 1px solid rgba(24, 160, 144, 0.55);
		background: rgba(24, 160, 144, 0.14);
		color: #3cc8b6;
		font-weight: 700;
		font-size: 12px;
	}

	.evento {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	a.evento {
		font-weight: 600;
	}

	.posicao {
		margin-left: auto;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}

	.texto {
		margin: 0;
		font-size: var(--texto-sm);
		line-height: 1.45;
		color: var(--cor-texto-2);
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.fotos {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.rotulo-fotos {
		font-size: 13px;
		font-weight: 600;
		color: var(--cor-texto);
	}

	.miniaturas {
		display: flex;
		align-items: flex-end;
		gap: var(--esp-3);
		overflow-x: auto;
		padding: 10px 6px 8px;
		margin: -6px -6px 0;
	}

	.miniatura {
		flex: none;
		width: 112px;
		padding: 5px 5px 15px;
		border-radius: 5px;
		border: 1px solid rgba(200, 144, 42, 0.35);
		background: #f6f1e7;
		box-shadow:
			0 6px 14px rgba(0, 0, 0, 0.24),
			0 1px 2px rgba(0, 0, 0, 0.16);
		cursor: pointer;
		touch-action: manipulation;
		transform: rotate(var(--ang, 0deg));
		animation: polaroid-sobe 380ms cubic-bezier(0.22, 1.1, 0.36, 1) var(--polaroid-atraso, 0ms) both;
		transition:
			transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
			box-shadow 220ms var(--ease-saida),
			border-color 160ms var(--ease-saida);
	}

	.foto-quadro {
		display: block;
		width: 100%;
		height: 66px;
		overflow: hidden;
		border-radius: 2px;
		background: var(--cor-superficie-2);
	}

	.miniatura img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 240ms var(--ease-saida);
	}

	@media (hover: hover) and (pointer: fine) {
		.miniatura:hover {
			z-index: 2;
			border-color: var(--mod-hall);
			transform: translateY(-7px) rotate(0deg) scale(1.06);
			box-shadow:
				0 14px 24px rgba(0, 0, 0, 0.34),
				0 0 0 1px rgba(242, 193, 78, 0.45);
		}

		.miniatura:hover img {
			transform: scale(1.05);
		}
	}

	.miniatura:active {
		transform: scale(0.96);
		transition-duration: var(--dur-toque);
	}

	.miniatura:focus-visible {
		z-index: 2;
		transform: translateY(-4px) rotate(0deg);
		outline: 3px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
		padding-top: var(--esp-2);
	}

	@keyframes pulsar {
		0%,
		100% {
			opacity: 0.7;
			transform: scale(0.96);
		}
		50% {
			opacity: 1;
			transform: scale(1.06);
		}
	}

	@keyframes acender {
		0%,
		10% {
			opacity: 0;
		}
		12% {
			opacity: 1;
		}
		16% {
			opacity: 0.2;
		}
		21% {
			opacity: 1;
		}
		27% {
			opacity: 0.4;
		}
		34%,
		100% {
			opacity: 1;
		}
	}

	@keyframes pousar {
		from {
			opacity: 0;
			transform: translateY(-48px) scale(0.95);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes deslizar-direita {
		from {
			opacity: 0;
			transform: translateX(26px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes deslizar-esquerda {
		from {
			opacity: 0;
			transform: translateX(-26px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes girar {
		from {
			transform: rotateY(-16deg);
		}
		to {
			transform: rotateY(16deg);
		}
	}

	@keyframes cintilar {
		0%,
		100% {
			opacity: 0;
			transform: scale(0) rotate(0);
		}
		50% {
			opacity: 1;
			transform: scale(1) rotate(90deg);
		}
	}

	@keyframes surgir {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes polaroid-sobe {
		from {
			opacity: 0;
			transform: translateY(16px) rotate(calc(var(--ang, 0deg) * 1.8)) scale(0.94);
		}
		to {
			opacity: 1;
			transform: rotate(var(--ang, 0deg));
		}
	}

	/* Movimento reduzido: o troféu já no pedestal, a luz acesa, o texto no lugar. */
	.calmo .halo,
	.calmo .holofote,
	.calmo .pouso,
	.calmo .parede-arte,
	.calmo .giro,
	.calmo .estrela,
	.calmo .miniatura,
	.calmo .info > * {
		animation: none;
	}

	.calmo .inspecao-trofeu,
	.calmo .parede-arte,
	.calmo .reflexo-vitrine {
		transform: none;
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.halo,
		.holofote,
		.pouso,
		.parede-arte,
		.giro,
		.estrela,
		.miniatura,
		.info > * {
			animation: none;
		}

		.inspecao-trofeu,
		.parede-arte,
		.reflexo-vitrine {
			transform: none;
			transition: none;
		}
	}
</style>
