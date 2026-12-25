<script lang="ts">
	import {
		formatarAltura,
		formatarMedia,
		formatarPeso,
		ROTULO_LATERALIDADE
	} from '$shared/atributos';
	import { NAIPES, naipesDe } from '$shared/draft';
	import NaipeIcone from './NaipeIcone.svelte';
	import RadarDaCarta from './RadarDaCarta.svelte';
	import { corDoNaipe } from './naipes';
	import type { PessoaDraft } from './tipos';

	/** O outro lado da carta: o radar dos quatro atributos, a média e as medidas. */
	let { pessoa }: { pessoa: PessoaDraft } = $props();

	const a = $derived(pessoa.atributos);
	const naipes = $derived(naipesDe(a));
	const cor = $derived(naipes[0] ? corDoNaipe(naipes[0]) : 'var(--cor-texto-3)');
	const temNota = $derived(a.media !== null);
	const medidas = $derived(
		[
			{ rotulo: 'Altura', valor: formatarAltura(a.alturaCm) },
			{ rotulo: 'Peso', valor: formatarPeso(a.pesoKg) },
			{ rotulo: 'Dominante', valor: a.lateralidade && ROTULO_LATERALIDADE[a.lateralidade] },
			{ rotulo: 'Camiseta', valor: a.tamanhoCamiseta }
		].filter((m) => m.valor)
	);
</script>

<div class="costas" style="--cor: {cor}">
	<div class="topo">
		<p class="naipe">
			{#each naipes as naipe (naipe)}
				<span style="color: {corDoNaipe(naipe)}"><NaipeIcone {naipe} tamanho="24px" /></span>
			{/each}
			<strong>{naipes.map((n) => NAIPES[n].rotulo).join(' e ') || 'Sem naipe'}</strong>
		</p>
		{#if temNota}
			<p class="media"><span>Média</span> <strong>{formatarMedia(a.media)}</strong></p>
		{/if}
	</div>

	{#if temNota}
		<div class="grafico">
			<RadarDaCarta nome={pessoa.nome} notas={a} />
		</div>
	{:else}
		<div class="sem-nota">
			<img src="/arte/p/aguia-logo-56.webp" alt="" width="56" height="58" />
			<p>Os quatro atributos ainda não foram avaliados.</p>
		</div>
	{/if}

	{#if medidas.length}
		<dl>
			{#each medidas as m (m.rotulo)}
				<div>
					<dt>{m.rotulo}</dt>
					<dd>{m.valor}</dd>
				</div>
			{/each}
		</dl>
	{/if}
</div>

<style>
	.costas {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		gap: 2%;
		padding: 6% 6% 5%;
		border-radius: inherit;
		background:
			radial-gradient(
				circle at 50% 44%,
				color-mix(in srgb, var(--cor) 20%, transparent),
				transparent 62%
			),
			#1d0d11;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cor) 62%, transparent);
		color: #f4eeee;
	}

	p {
		margin: 0;
	}

	.topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.naipe {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
		min-width: 0;
		font-family: var(--fonte-titulo);
		font-size: 1.125rem;
		line-height: 1.1;
	}

	.naipe span {
		display: inline-flex;
	}

	.media {
		flex: none;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.media strong {
		color: #f4eeee;
		font-family: var(--fonte-titulo);
		font-size: 1.5rem;
	}

	.grafico {
		flex: 1;
		min-height: 0;
	}

	.sem-nota {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--esp-3);
		max-width: 22ch;
		margin-inline: auto;
		color: var(--cor-texto-2);
		text-align: center;
	}

	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(56px, 1fr));
		gap: var(--esp-2);
		margin: 0;
		padding-top: 4%;
		border-top: 1px solid rgb(255 255 255 / 0.14);
		text-align: center;
	}

	dt {
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}

	dd {
		margin: 0;
		font-size: var(--texto-sm);
		font-weight: 700;
		overflow-wrap: anywhere;
	}
</style>
