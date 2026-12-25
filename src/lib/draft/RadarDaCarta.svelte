<script lang="ts">
	import { ATRIBUTOS, formatarNota, type NotasAtributos } from '$shared/atributos';
	import { NAIPES } from '$shared/draft';
	import NaipeIcone from './NaipeIcone.svelte';
	import { corDoNaipe } from './naipes';

	/** Os quatro atributos num losango, com o símbolo de cada naipe na sua ponta. */
	let { nome, notas }: { nome: string; notas: NotasAtributos } = $props();

	const R = 88;
	const PONTAS = [
		{ chave: 'fisico', x: 0, y: -1, lado: 'cima' },
		{ chave: 'mental', x: 1, y: 0, lado: 'direita' },
		{ chave: 'coordenacaoMotora', x: 0, y: 1, lado: 'baixo' },
		{ chave: 'biblico', x: -1, y: 0, lado: 'esquerda' }
	] as const;

	const losango = (raio: number) => PONTAS.map((p) => `${p.x * raio},${p.y * raio}`).join(' ');
	const pontos = $derived(
		PONTAS.map((p) => {
			const raio = ((notas[p.chave] ?? 0) / 10) * R;
			return { ...p, cx: p.x * raio, cy: p.y * raio, nota: notas[p.chave] };
		})
	);
	const descricao = $derived(
		`Atributos de ${nome}, de 0 a 10: ` +
			ATRIBUTOS.map((a) => `${a.rotulo} ${notas[a.chave] ?? 'sem nota'}`).join(', ')
	);
</script>

<div class="radar" role="img" aria-label={descricao}>
	<svg viewBox="-92 -92 184 184" aria-hidden="true">
		{#each [0.25, 0.5, 0.75, 1] as anel (anel)}
			<polygon class="anel" points={losango(R * anel)} />
		{/each}
		<path class="anel" d="M0 {-R}V{R}M{-R} 0H{R}" />
		<g class="desenho">
			<polygon class="area" points={pontos.map((p) => `${p.cx},${p.cy}`).join(' ')} />
			{#each pontos as p (p.chave)}
				{#if p.nota !== null}
					<circle cx={p.cx} cy={p.cy} r="5" fill={corDoNaipe(p.chave)} />
				{/if}
			{/each}
		</g>
	</svg>
	{#each pontos as p (p.chave)}
		<span class="ponta {p.lado}">
			<span style="color: {corDoNaipe(p.chave)}">
				<NaipeIcone naipe={p.chave} tamanho="18px" />
			</span>
			<strong>{formatarNota(p.nota)}</strong>
			<small>{NAIPES[p.chave].rotulo}</small>
		</span>
	{/each}
</div>

<style>
	.radar {
		display: grid;
		grid-template:
			'. cima .' auto
			'esquerda meio direita' minmax(0, 1fr)
			'. baixo .' auto / 46px minmax(0, 1fr) 46px;
		align-content: center;
		place-items: center;
		gap: 2px;
		width: 100%;
		height: 100%;
		min-height: 0;
	}

	svg {
		grid-area: meio;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.anel {
		fill: none;
		stroke: rgb(255 255 255 / 0.16);
		stroke-width: 1;
	}

	.area {
		fill: color-mix(in srgb, var(--cor) 30%, transparent);
		stroke: var(--cor);
		stroke-width: 2.4;
		stroke-linejoin: round;
	}

	circle {
		stroke: #1d0d11;
		stroke-width: 2;
	}

	.ponta {
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: 1.1;
	}

	.cima,
	.baixo {
		flex-direction: row;
		gap: 5px;
	}

	.cima {
		grid-area: cima;
		align-self: end;
	}

	.direita {
		grid-area: direita;
	}

	.baixo {
		grid-area: baixo;
		align-self: start;
	}

	.esquerda {
		grid-area: esquerda;
	}

	.ponta span {
		display: inline-flex;
	}

	strong {
		font-family: var(--fonte-titulo);
		font-size: 1.25rem;
	}

	small {
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}
</style>
