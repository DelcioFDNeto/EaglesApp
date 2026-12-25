<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import {
		ATRIBUTOS,
		calcularEquilibrioTimes,
		formatarMedia,
		type TimeDraftCalculado
	} from '$shared/atributos';
	import { maiorDesnivel, NAIPES } from '$shared/draft';
	import NaipeIcone from './NaipeIcone.svelte';
	import { corDoNaipe } from './naipes';

	/**
	 * O quanto os times estão parelhos, em cada atributo: um ponto por time, de 0 a 10. Pontos
	 * juntos, times iguais. Muda na hora quando alguém troca de lado.
	 */
	let { times }: { times: TimeDraftCalculado[] } = $props();

	const equilibrio = $derived(calcularEquilibrioTimes(times));
	const desnivel = $derived(maiorDesnivel(times));
	const NIVEL = {
		excelente: 'Times muito parelhos na média',
		bom: 'Times parelhos na média',
		atencao: 'Um time ficou mais forte'
	};

	const eixos = $derived(
		ATRIBUTOS.map(({ chave }) => {
			const pontos = times
				.map((t) => ({ nome: t.nome, nota: t.medias[chave] }))
				.filter((p): p is { nome: string; nota: number } => p.nota !== null);
			const notas = pontos.map((p) => p.nota);
			return { chave, pontos, menor: Math.min(...notas), maior: Math.max(...notas) };
		}).filter((e) => e.pontos.length > 0)
	);
</script>

<section class="equilibrio" aria-label="Equilíbrio entre os times">
	<p class="nivel {equilibrio.nivel}" role="status">
		<span class="selo" aria-hidden="true">
			<Icone nome={equilibrio.nivel === 'atencao' ? 'restaurar' : 'check'} tamanho={16} />
		</span>
		<strong>{NIVEL[equilibrio.nivel]}</strong>
	</p>
	<p class="resumo">
		{equilibrio.resumo}
		{#if desnivel}
			No detalhe, a maior distância é em {NAIPES[desnivel.eixo].rotulo}: {desnivel.maior} passa {desnivel.menor}
			em {formatarMedia(desnivel.diferenca)}.
		{/if}
	</p>

	{#if eixos.length}
		<ul>
			{#each eixos as eixo (eixo.chave)}
				<li style="--cor: {corDoNaipe(eixo.chave)}">
					<span class="nome">
						<NaipeIcone naipe={eixo.chave} tamanho="16px" />
						{NAIPES[eixo.chave].rotulo}
					</span>
					<span class="trilho" aria-hidden="true">
						<span
							class="faixa"
							style="transform: translateX({eixo.menor * 10}%) scaleX({(eixo.maior - eixo.menor) /
								10})"
						></span>
						{#each eixo.pontos as ponto, i (i)}
							<span class="lugar" style="transform: translateX({ponto.nota * 10}%)">
								<span class="ponto" title="{ponto.nome}: {formatarMedia(ponto.nota)}"></span>
							</span>
						{/each}
					</span>
					<span class="valores">
						{#if eixo.menor === eixo.maior}
							{formatarMedia(eixo.menor)}
						{:else}
							{formatarMedia(eixo.menor)} a {formatarMedia(eixo.maior)}
						{/if}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.equilibrio {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	p {
		margin: 0;
	}

	.nivel {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-lg);
	}

	.selo {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--cor-sucesso);
		color: var(--cor-fundo);
	}

	.atencao .selo {
		background: var(--cor-aviso);
	}

	.resumo {
		max-width: 68ch;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		text-wrap: pretty;
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
		gap: var(--esp-2) var(--esp-6);
		margin: var(--esp-2) 0 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 116px minmax(0, 1fr) 72px;
		align-items: center;
		gap: var(--esp-3);
		min-height: 26px;
		font-size: var(--texto-sm);
	}

	.nome {
		display: flex;
		align-items: center;
		gap: 7px;
	}

	.valores {
		color: var(--cor-texto-2);
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}

	.trilho {
		position: relative;
		height: 14px;
		/* O ponto de nota 10 encosta no fim sem sair do trilho. */
		margin-right: 12px;
	}

	.trilho::before {
		content: '';
		position: absolute;
		inset: 6px -12px 6px 0;
		border-radius: 2px;
		background: var(--cor-linha);
	}

	.faixa,
	.lugar {
		position: absolute;
		inset: 0;
		transition: transform 380ms var(--ease-saida);
	}

	.faixa {
		inset: 5px 0 5px 6px;
		width: 100%;
		background: color-mix(in srgb, var(--cor) 45%, transparent);
		transform-origin: 0 50%;
	}

	.lugar {
		pointer-events: none;
	}

	.ponto {
		position: absolute;
		top: 1px;
		left: 0;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--cor);
		box-shadow: 0 0 0 2px var(--cor-fundo);
		pointer-events: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		.faixa,
		.lugar {
			transition: none;
		}
	}
</style>
