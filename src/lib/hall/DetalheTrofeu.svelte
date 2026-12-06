<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import { toasts } from '$lib/toasts.svelte';
	import type { TrofeuApi } from '$shared/hall/tipos';
	import { ErroHall, apagarTrofeu } from './api';
	import Galeria from './Galeria.svelte';
	import { deslize, type Direcao } from './gestos';
	import Nicho from './Nicho.svelte';
	import QuadroArte from './QuadroArte.svelte';
	import Trofeu from './Trofeu.svelte';

	let {
		trofeus,
		indice = $bindable(0),
		imagens,
		podeGerenciar,
		aoApagado
	}: {
		trofeus: TrofeuApi[];
		indice: number;
		/** Da `url` da API para a URL local que a página já carregou. */
		imagens: Map<string, string>;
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

	function ir(direcao: Direcao) {
		if (direcao === 'anterior' && posicao > 0) indice = posicao - 1;
		else if (direcao === 'proximo' && posicao < total - 1) indice = posicao + 1;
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

{#if atual}
	<div class="detalhe" class:calmo>
		<!-- O deslizar vale no nicho inteiro; as setas ficam por cima das paredes. -->
		<div class="vitrine" use:deslize={ir}>
			<Nicho alto placa={String(atual.ano)}>
				{#key atual.id}
					<div class="cena" class:com-arte={atual.arte !== null}>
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

		{#key atual.id}
			<div class="info">
				<h2>{atual.nome}</h2>
				<div class="linha">
					<span class="ano">{atual.ano}</span>
					{#if atual.evento}
						{#if atual.evento.id}
							<a class="evento" href="/eventos/{atual.evento.id}">{atual.evento.titulo}</a>
						{:else}
							<span class="evento">{atual.evento.titulo}</span>
						{/if}
					{/if}
					<span class="posicao" aria-live="polite">{posicao + 1} de {total}</span>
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
								<button
									type="button"
									class="miniatura"
									aria-label="Abrir foto {i + 1} de {atual.fotos.length}"
									onclick={() => abrirFoto(i)}
								>
									{#if src}
										<img {src} alt="" draggable="false" />
									{/if}
								</button>
							{/each}
						</div>
					</div>
				{/if}
				{#if podeGerenciar}
					<div class="acoes">
						<Botao variante="secundario" href="/hall-da-fama/trofeus/{atual.id}">Editar</Botao>
						<Botao variante="destrutivo" onclick={pedirParaApagar}>Apagar</Botao>
					</div>
				{/if}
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

	/* O armário em volta do nicho, sempre escuro, como na estante. */
	.vitrine {
		position: relative;
		padding: 8px 8px 10px;
		border-radius: 12px;
		border-top: 2px solid #5c3a0c;
		background: linear-gradient(180deg, #2a1116, #170809);
		box-shadow:
			0 24px 40px rgba(0, 0, 0, 0.65),
			inset 0 1px 0 rgba(255, 241, 184, 0.06);
		touch-action: pan-y;
	}

	/* A cena dentro do nicho: tudo medido a partir do centro, como no protótipo (350 px).
	   Com arte, o pedestal vai 53 px para a direita e o quadro fica na parede, à esquerda. */
	.cena {
		--dx: 0px;
		position: absolute;
		inset: 0;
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
		background: radial-gradient(circle, rgba(242, 193, 78, 0.32), rgba(242, 193, 78, 0) 65%);
		animation: pulsar 2.4s ease-in-out 1s infinite;
	}

	.luminaria {
		left: calc(50% + var(--dx) - 12px);
		top: 18px;
		width: 24px;
		height: 14px;
		box-sizing: border-box;
		border-radius: 4px;
		background: #1a0a0d;
		border: 1px solid #3b1e25;
	}

	.luminaria::after {
		content: '';
		position: absolute;
		left: 3px;
		right: 3px;
		bottom: -2px;
		height: 3px;
		border-radius: 1.5px;
		background: #fff1b8;
	}

	.holofote {
		left: calc(50% + var(--dx) - 65px);
		top: 32px;
		width: 130px;
		height: 196px;
		background: linear-gradient(to bottom, rgba(255, 232, 170, 0.42), rgba(255, 232, 170, 0.06));
		clip-path: polygon(44% 0, 56% 0, 100% 100%, 0 100%);
		animation: acender 1.2s linear 0.1s both;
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
		animation: pousar 0.9s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.3s both;
	}

	.giro {
		--brilho: running;
		--brilho-atraso: 1.6s;
		animation: girar 6s ease-in-out 1.4s infinite alternate;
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
		background: rgba(20, 8, 11, 0.72);
		color: #f2c14e;
		cursor: pointer;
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

	/* Abaixo do nicho: o texto segue o tema do app. */
	.info {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.info > * {
		animation: surgir 0.45s ease-out both;
	}

	.info > :nth-child(1) {
		animation-delay: 0.5s;
	}

	.info > :nth-child(2) {
		animation-delay: 0.6s;
	}

	.info > :nth-child(3) {
		animation-delay: 0.7s;
	}

	.info > :nth-child(n + 4) {
		animation-delay: 0.8s;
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
		gap: var(--esp-2);
		overflow-x: auto;
		padding-bottom: 2px;
	}

	.miniatura {
		flex: none;
		width: 104px;
		height: 60px;
		padding: 0;
		overflow: hidden;
		border-radius: 8px;
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie-2);
		cursor: pointer;
	}

	.miniatura img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.miniatura:focus-visible {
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
		0% {
			opacity: 0;
			transform: translateY(-80px);
		}
		55% {
			opacity: 1;
			transform: translateY(4px);
		}
		72% {
			transform: translateY(-8px);
		}
		100% {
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

	/* Movimento reduzido: o troféu já no pedestal, a luz acesa, o texto no lugar. */
	.calmo .halo,
	.calmo .holofote,
	.calmo .pouso,
	.calmo .giro,
	.calmo .estrela,
	.calmo .info > * {
		animation: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.halo,
		.holofote,
		.pouso,
		.giro,
		.estrela,
		.info > * {
			animation: none;
		}
	}
</style>
