<script lang="ts">
	import { onMount } from 'svelte';
	import { movimentoReduzido } from '$lib/transicoes';
	import type { TrofeuApi } from '$shared/hall/tipos';
	import Nicho from './Nicho.svelte';
	import QuadroArte from './QuadroArte.svelte';
	import Trofeu from './Trofeu.svelte';

	let {
		trofeus,
		imagens,
		aoAbrir
	}: {
		trofeus: TrofeuApi[];
		/** Da `url` da API para a URL local que a página já carregou. */
		imagens: Map<string, string>;
		aoAbrir: (id: string) => void;
	} = $props();

	let calmo = $state(false);
	onMount(() => {
		calmo = movimentoReduzido();
	});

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
	<div class="armario">
		{#each prateleiras as prateleira, p (prateleira.ano)}
			<div class="prateleira" style:--nicho-atraso="{atrasoDaPrateleira(p)}s">
				<Nicho placa={String(prateleira.ano)} interativo={!calmo}>
					<div class="faixa" use:observarRolagem>
						<div class="trilho">
							{#each prateleira.trofeus as t, i (t.id)}
								<button
									type="button"
									class="item"
									title={t.nome}
									aria-label="{t.nome}, {t.ano}"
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
											<Trofeu forma={t.forma} emblema={t.emblema} metal={t.metal} largura={67} />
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
	<p class="dica">Toque num troféu para abrir a visão detalhada.</p>
</div>

<style>
	.estante {
		width: 100%;
		max-width: 640px;
		margin-inline: auto;
	}

	/* O armário: sempre escuro, nos dois temas, como a estante dos protótipos. */
	.armario {
		padding: 8px 8px 10px;
		border-radius: 12px;
		border-top: 2px solid #5c3a0c;
		background: linear-gradient(180deg, #2a1116, #170809);
		box-shadow:
			0 24px 40px rgba(0, 0, 0, 0.65),
			inset 0 1px 0 rgba(255, 241, 184, 0.06);
		color: #f4eeee;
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
		transition:
			transform 180ms var(--ease-saida),
			filter 180ms var(--ease-saida);
	}

	.etiqueta {
		max-width: 108px;
		padding: 2px 7px;
		border-radius: 999px;
		border: 1px solid rgba(242, 193, 78, 0.22);
		background: rgba(14, 5, 7, 0.78);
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
			transform: translateY(-5px) scale(1.045);
			filter: drop-shadow(0 8px 14px rgba(242, 193, 78, 0.34));
		}

		.item:hover .etiqueta {
			color: #fff1b8;
			border-color: rgba(242, 193, 78, 0.72);
			background: rgba(28, 10, 14, 0.94);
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
