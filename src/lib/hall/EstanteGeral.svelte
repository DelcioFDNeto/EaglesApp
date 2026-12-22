<script lang="ts">
	import { onMount } from 'svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import type { TrofeuApi } from '$shared/hall/tipos';
	import {
		ASSETS_TEMA_STAR_WARS,
		estiloCssDoHall,
		nomeDoTemaVisual,
		type ConfigVisualHall
	} from '$shared/hall/visual';
	import AtmosferaHall3D from './AtmosferaHall3D.svelte';
	import { inclinacao3d } from './efeitos';
	import Nicho from './Nicho.svelte';
	import QuadroArte from './QuadroArte.svelte';
	import Trofeu from './Trofeu.svelte';
	import { visualHall } from './visual.svelte';

	let {
		trofeus,
		imagens,
		visuaisPorAno = {},
		rascunhoAno = null,
		aoAbrir
	}: {
		trofeus: TrofeuApi[];
		/** Da `url` da API para a URL local que a página já carregou. */
		imagens: Map<string, string>;
		/** Temas visuais salvos individualmente por ano de troféu (anos ausentes aderem ao global). */
		visuaisPorAno?: Record<string, ConfigVisualHall>;
		/** Prévia ao vivo enquanto a liderança edita o tema de um ano específico no Estúdio 3D. */
		rascunhoAno?: { ano: number; config: ConfigVisualHall } | null;
		aoAbrir: (id: string) => void;
	} = $props();

	let calmo = $state(false);
	onMount(() => {
		calmo = movimentoReduzido();
	});
	const starWarsAssets = $derived(
		visualHall.config.efeitos3d.cenarioTema === 'star-wars' &&
			visualHall.config.efeitos3d.usarAssetsTematicos
	);

	// Uma prateleira por ano, na ordem em que a API manda (o ano mais recente primeiro).
	const prateleiras = $derived.by(() => {
		const porAno = new Map<number, TrofeuApi[]>();
		for (const t of trofeus) {
			const lista = porAno.get(t.ano);
			if (lista) lista.push(t);
			else porAno.set(t.ano, [t]);
		}
		return [...porAno].map(([ano, lista]) => ({ ano, trofeus: lista }));
	});

	// As luzes acendem prateleira por prateleira e os troféus surgem em cascata rápida.
	const atrasoDaPrateleira = (p: number) => Math.min(p, 4) * 0.14;
	const atrasoDaSubida = (p: number, t: number) =>
		0.18 + atrasoDaPrateleira(p) + Math.min(t, 8) * 0.055;
	const atrasoDoBrilho = (p: number, t: number) => 1.0 + p * 0.35 + t * 0.45;

	/** Marca as bordas com rolagem horizontal disponível para aplicar o fade sutil. */
	function observarRolagem(no: HTMLElement) {
		const atualizar = () => {
			const sobra = no.scrollWidth - no.clientWidth;
			no.style.setProperty('--fade-e', sobra > 4 && no.scrollLeft > 4 ? '18px' : '0px');
			no.style.setProperty('--fade-d', sobra > 4 && no.scrollLeft < sobra - 4 ? '18px' : '0px');
		};
		atualizar();
		no.addEventListener('scroll', atualizar, { passive: true });
		const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(atualizar) : null;
		obs?.observe(no);
		const trilho = no.firstElementChild;
		if (trilho) obs?.observe(trilho);
		return {
			destroy() {
				no.removeEventListener('scroll', atualizar);
				obs?.disconnect();
			}
		};
	}
</script>

<div class="estante" class:calmo>
	<div class="armario-shell">
		<div class="armario" class:star-wars={starWarsAssets}>
			{#if starWarsAssets}
				<img
					class="fundo-tematico-armario"
					src={ASSETS_TEMA_STAR_WARS.fundo}
					alt=""
					aria-hidden="true"
					decoding="async"
				/>
				<img
					class="selo-galatico-armario"
					src={ASSETS_TEMA_STAR_WARS.brasao}
					alt=""
					width="36"
					height="36"
					aria-hidden="true"
					decoding="async"
				/>
			{/if}
			<AtmosferaHall3D config={visualHall.config} {calmo} />
			<div class="armario-conteudo">
				{#each prateleiras as prateleira, p (prateleira.ano)}
					{@const visualSalvoAno = visuaisPorAno[String(prateleira.ano)] ?? null}
					{@const temRascunho = rascunhoAno?.ano === prateleira.ano}
					{@const cfgAno =
						(temRascunho ? rascunhoAno!.config : visualSalvoAno) ?? visualHall.config}
					{@const temaProprio = visualSalvoAno !== null || temRascunho}
					{@const swAno =
						cfgAno.efeitos3d.cenarioTema === 'star-wars' && cfgAno.efeitos3d.usarAssetsTematicos}
					<div
						class="prateleira"
						class:star-wars={swAno}
						data-ano={prateleira.ano}
						data-tema-proprio={temaProprio ? 'true' : undefined}
						style="{estiloCssDoHall(cfgAno)}; --nicho-atraso: {atrasoDaPrateleira(p)}s"
					>
						<Nicho
							placa={String(prateleira.ano)}
							seloTema={temaProprio ? nomeDoTemaVisual(cfgAno) : null}
							fundoStarWars={swAno}
							interativo={!calmo}
						>
							<div class="faixa" use:observarRolagem>
								<div class="trilho">
									{#each prateleira.trofeus as t, i (t.id)}
										<button
											type="button"
											class="item"
											title={t.nome}
											aria-label="{t.nome}, {t.ano}"
											use:inclinacao3d={{
												maxGrausX: Math.round(cfgAno.efeitos3d.inclinacaoMax * 0.75),
												maxGrausY: cfgAno.efeitos3d.inclinacaoMax,
												desativado: calmo
											}}
											onclick={() => aoAbrir(t.id)}
											style:--atraso="{atrasoDaSubida(p, i)}s"
											style:--brilho-atraso="{atrasoDoBrilho(p, i)}s"
										>
											<span class="peca">
												{#if t.arte}
													<span class="lugar-quadro">
														<QuadroArte
															src={imagens.get(t.arte.url) ?? null}
															formato={t.arte.formato}
															tamanho="nicho"
															alt={t.nome}
														/>
													</span>
												{/if}
												<span class="lugar-trofeu" class:atras-do-quadro={t.arte !== null}>
													<span class="sombra" aria-hidden="true"></span>
													<Trofeu
														forma={t.forma}
														emblema={t.emblema}
														metal={t.metal}
														largura={67}
													/>
												</span>
											</span>
											<span class="etiqueta" aria-hidden="true">{t.nome}</span>
										</button>
									{/each}
								</div>
							</div>
						</Nicho>
					</div>
				{/each}
			</div>
		</div>
	</div>
	<p class="dica">Toque num troféu para explorar o modelo 3D em 360° e ver os detalhes.</p>
</div>

<style>
	.estante {
		width: 100%;
		max-width: 640px;
		margin-inline: auto;
	}

	/* Moldura dupla (double-bezel) de galeria de museu em tempo real com o Estúdio Visual. */
	.armario-shell {
		padding: 5px;
		border-radius: 18px;
		background: linear-gradient(
			145deg,
			rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.34),
			rgba(var(--hall-fundo-1-rgb, 18, 5, 8), 0.92) 48%,
			rgba(var(--hall-acento-rgb, 239, 90, 102), 0.22)
		);
		box-shadow:
			0 28px 54px rgba(0, 0, 0, 0.56),
			0 0 calc(28px * var(--hall-bloom, 0.85)) rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.14);
	}

	.armario {
		position: relative;
		overflow: hidden;
		padding: 8px 8px 10px;
		border-radius: 13px;
		border-top: 2px solid var(--hall-ouro-escuro, #5c3a0c);
		background: linear-gradient(
			180deg,
			var(--hall-gabinete-topo, #2a1116),
			var(--hall-fundo-1, #170809)
		);
		box-shadow: inset 0 1px 0 rgba(var(--hall-brilho-rgb, 255, 241, 184), 0.12);
		color: #f4eeee;
	}

	.armario-conteudo {
		position: relative;
		z-index: 1;
	}

	.fundo-tematico-armario {
		position: absolute;
		inset: 0;
		z-index: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0.82;
		pointer-events: none;
		user-select: none;
	}

	.selo-galatico-armario {
		position: absolute;
		top: 10px;
		right: 12px;
		z-index: 3;
		width: 38px;
		height: 38px;
		object-fit: contain;
		opacity: 0.94;
		pointer-events: none;
		filter: drop-shadow(0 0 10px rgba(255, 46, 76, 0.72))
			drop-shadow(0 0 16px rgba(var(--hall-acento-rgb, 56, 232, 255), 0.35));
	}

	/* Os troféus rolam para o lado dentro do nicho; as paredes ficam paradas, na frente. */
	.faixa {
		position: absolute;
		left: 24px;
		right: 24px;
		top: 22px;
		height: 140px;
		overflow-x: auto;
		overflow-y: hidden;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		scrollbar-width: thin;
		scrollbar-color: #5c3a0c transparent;
		mask-image: linear-gradient(
			to right,
			transparent 0,
			#000 var(--fade-e, 0px),
			#000 calc(100% - var(--fade-d, 0px)),
			transparent 100%
		);
	}

	@media (max-width: 440px) {
		.faixa {
			left: 18px;
			right: 18px;
		}
	}

	.trilho {
		box-sizing: border-box;
		display: flex;
		align-items: flex-end;
		justify-content: space-evenly;
		gap: 12px;
		min-width: 100%;
		width: max-content;
		height: 100%;
		padding: 12px 12px 6px;
	}

	.item {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		gap: 7px;
		flex: none;
		padding: 0;
		border: 0;
		border-radius: 8px;
		background: none;
		color: inherit;
		cursor: pointer;
		touch-action: manipulation;
		scroll-snap-align: center;
		--brilho: running;
		animation: subir 0.52s var(--ease-saida) var(--atraso) both;
	}

	.peca {
		display: flex;
		align-items: flex-end;
		transform: perspective(var(--hall-perspectiva, 900px)) rotateX(var(--tilt-rx, 0deg))
			rotateY(var(--tilt-ry, 0deg));
		transition:
			transform var(--tilt-dur, 200ms) var(--hall-ease, var(--ease-saida)),
			filter 180ms var(--ease-saida);
	}

	.etiqueta {
		max-width: 108px;
		padding: 2px 7px;
		border-radius: 999px;
		border: 1px solid rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.26);
		background: rgba(var(--hall-fundo-1-rgb, 14, 5, 7), 0.82);
		color: #ead7c8;
		font-size: 11px;
		font-weight: 600;
		line-height: 1.25;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		transition:
			color 160ms var(--ease-saida),
			border-color 160ms var(--ease-saida),
			background-color 160ms var(--ease-saida);
	}

	@media (hover: hover) and (pointer: fine) {
		.item:hover .peca {
			transform: perspective(var(--hall-perspectiva, 900px)) translateY(-6px) scale(1.06)
				rotateX(var(--tilt-rx, 0deg)) rotateY(var(--tilt-ry, 0deg));
			filter: drop-shadow(0 10px 18px rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.42));
		}

		.item:hover .etiqueta {
			color: var(--hall-brilho, #fff1b8);
			border-color: rgba(var(--hall-ouro-rgb, 242, 193, 78), 0.78);
			background: rgba(var(--hall-fundo-2-rgb, 28, 10, 14), 0.94);
			box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
		}
	}

	.item:active .peca {
		transform: translateY(-1px) scale(0.96);
		transition-duration: var(--dur-toque);
	}

	.item:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
	}

	.item:focus-visible .etiqueta {
		color: #fff1b8;
		border-color: #f2c14e;
	}

	/* Com arte, o quadro fica ao lado do troféu, um pouco atrás e menor (forma 2). */
	.lugar-quadro {
		position: relative;
		margin-bottom: 7px;
	}

	.lugar-quadro::before {
		content: '';
		position: absolute;
		left: -2px;
		right: -2px;
		bottom: -4px;
		height: 8px;
		border-radius: 50%;
		background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.7), rgba(0, 0, 0, 0) 70%);
	}

	.lugar-trofeu {
		position: relative;
		width: 67px;
		height: 84px;
	}

	.lugar-trofeu.atras-do-quadro {
		margin-left: -12px;
	}

	.sombra {
		position: absolute;
		left: 6px;
		right: 6px;
		bottom: -5px;
		height: 10px;
		border-radius: 50%;
		background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.75), rgba(0, 0, 0, 0) 70%);
	}

	.lugar-trofeu :global(.trofeu) {
		position: relative;
	}

	.dica {
		margin: var(--esp-3) 0 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	@keyframes subir {
		from {
			opacity: 0;
			transform: translateY(18px) scale(0.94);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	/* Movimento reduzido: os troféus já estão no lugar. */
	.calmo .item {
		animation: none;
	}

	.calmo .peca {
		transition: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.item {
			animation: none;
		}

		.peca {
			transition: none;
		}
	}
</style>
