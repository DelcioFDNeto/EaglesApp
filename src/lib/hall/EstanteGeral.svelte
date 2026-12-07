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

	// As luzes acendem prateleira por prateleira, e os troféus sobem um depois do outro, com
	// 90 ms entre eles. Os limites seguram a espera de quem está no fim de uma estante cheia.
	const atrasoDaPrateleira = (p: number) => Math.min(p, 4) * 0.35;
	const atrasoDaSubida = (p: number, t: number) =>
		0.7 + atrasoDaPrateleira(p) + Math.min(t, 8) * 0.09;
	const atrasoDoBrilho = (p: number, t: number) => 1.8 + p * 0.5 + t * 0.7;
</script>

<div class="estante" class:calmo>
	<div class="armario">
		{#each prateleiras as prateleira, p (prateleira.ano)}
			<div class="prateleira" style:--nicho-atraso="{atrasoDaPrateleira(p)}s">
				<Nicho placa={String(prateleira.ano)}>
					<div class="faixa">
						<div class="trilho">
							{#each prateleira.trofeus as t, i (t.id)}
								<button
									type="button"
									class="item"
									aria-label="{t.nome}, {t.ano}"
									onclick={() => aoAbrir(t.id)}
									style:--atraso="{atrasoDaSubida(p, i)}s"
									style:--brilho-atraso="{atrasoDoBrilho(p, i)}s"
								>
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
		top: 32px;
		height: 116px;
		overflow-x: auto;
		overflow-y: hidden;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		scrollbar-width: thin;
		scrollbar-color: #5c3a0c transparent;
	}

	.trilho {
		box-sizing: border-box;
		display: flex;
		align-items: flex-end;
		justify-content: space-evenly;
		gap: 8px;
		min-width: 100%;
		width: max-content;
		height: 100%;
		padding: 16px 10px 8px;
	}

	.item {
		position: relative;
		display: flex;
		align-items: flex-end;
		flex: none;
		padding: 0;
		border: 0;
		border-radius: 6px;
		background: none;
		color: inherit;
		cursor: pointer;
		scroll-snap-align: center;
		--brilho: running;
		animation: subir 0.8s cubic-bezier(0.2, 0.9, 0.3, 1.3) var(--atraso) both;
	}

	.item:focus-visible {
		outline: 3px solid #f2c14e;
		outline-offset: 3px;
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
		0% {
			opacity: 0;
			transform: translateY(26px) scale(0.9);
		}
		65% {
			opacity: 1;
			transform: translateY(-6px) scale(1.03);
		}
		100% {
			opacity: 1;
			transform: none;
		}
	}

	/* Movimento reduzido: os troféus já estão no lugar. */
	.calmo .item {
		animation: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.item {
			animation: none;
		}
	}
</style>
