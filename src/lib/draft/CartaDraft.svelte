<script lang="ts">
	import FotoCheia from '$ui/FotoCheia.svelte';
	import { nomeExibicao } from '$shared/nome';
	import { NAIPES, naipesDe } from '$shared/draft';
	import NaipeIcone from './NaipeIcone.svelte';
	import { corDoNaipe } from './naipes';
	import type { PessoaDraft } from './tipos';

	/**
	 * A frente da carta de uma pessoa: a foto inteira, o nome no pé e o naipe no canto, como índice
	 * de baralho. Mostra no que ela é boa, nunca uma nota (a média fica na carta aberta).
	 *
	 * O tamanho vem de quem usa: tudo aqui é proporção da largura da carta.
	 */
	let {
		pessoa,
		imediata = false
	}: {
		pessoa: Pick<PessoaDraft, 'nome' | 'apelido' | 'fotoUrl' | 'atributos'>;
		/** Baixa a foto já, sem esperar a carta aparecer. */
		imediata?: boolean;
	} = $props();

	const naipes = $derived(naipesDe(pessoa.atributos));
	const cor = $derived(naipes[0] ? corDoNaipe(naipes[0]) : 'var(--cor-texto-3)');
	const chamada = $derived(
		nomeExibicao({ fullName: pessoa.nome, apelido: pessoa.apelido ?? null }) || pessoa.nome
	);
	const resto = $derived(
		pessoa.apelido?.trim() ? pessoa.nome : pessoa.nome.trim().split(/\s+/).slice(1).join(' ')
	);
</script>

<span class="carta" class:coringa={naipes[0] === 'coringa'} style="--cor: {cor}">
	<FotoCheia src={pessoa.fotoUrl} nome={pessoa.nome} {imediata} />
	<span class="tinta" aria-hidden="true"></span>

	<!-- Um índice por naipe: quem empata em dois tem um em cada canto. -->
	{#each naipes.slice(0, 2) as naipe, i (naipe)}
		<span class="indice" class:direita={i === 1} style="color: {corDoNaipe(naipe)}">
			<NaipeIcone {naipe} tamanho="var(--simbolo)" />
			<span class="sigla" aria-hidden="true">{NAIPES[naipe].sigla}</span>
		</span>
	{:else}
		<span class="indice sem-naipe">
			<img src="/arte/p/aguia-logo-56.webp" alt="" width="28" height="29" />
		</span>
	{/each}

	<span class="nome">
		<strong>{chamada}</strong>
		{#if resto}<span>{resto}</span>{/if}
	</span>
	<span class="visualmente-oculto">
		{naipes.length ? naipes.map((n) => NAIPES[n].rotulo).join(' e ') : 'Sem avaliação'}
	</span>
</span>

<style>
	.carta {
		position: relative;
		display: block;
		container-type: inline-size;
		width: 100%;
		aspect-ratio: 5 / 7;
		border-radius: 7% / 5%;
		overflow: hidden;
		background:
			radial-gradient(
				circle at 50% 34%,
				color-mix(in srgb, var(--cor) 34%, transparent),
				transparent 66%
			),
			#1d0d11;
		color: #f4eeee;
		text-align: left;
	}

	.carta :global(.letras) {
		margin-bottom: 26%;
		color: color-mix(in srgb, var(--cor) 72%, #ffffff);
	}

	/* O pé escurece para o nome se ler sobre qualquer foto, tingido pelo naipe. */
	.tinta {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: linear-gradient(
			to top,
			#14080b 6%,
			color-mix(in srgb, var(--cor) 22%, rgb(20 8 11 / 0.9)) 23%,
			rgb(20 8 11 / 0.34) 40%,
			transparent 54%
		);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cor) 62%, transparent);
	}

	.coringa .tinta {
		box-shadow:
			inset 0 1px 0 var(--naipe-fisico),
			inset -1px 0 0 var(--naipe-biblico),
			inset 0 -1px 0 var(--naipe-mental),
			inset 1px 0 0 var(--naipe-coordenacao);
	}

	.indice {
		position: absolute;
		top: 0;
		left: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2.5cqi;
		--simbolo: 13cqi;

		min-width: 24cqi;
		padding: 5.5cqi 4cqi 4cqi;
		border-bottom-right-radius: 9cqi;
		background: rgb(20 8 11 / 0.74);
	}

	.indice.direita {
		right: 0;
		left: auto;
		border-radius: 0 0 0 9cqi;
	}

	.sem-naipe {
		padding-block: 4.5cqi;
	}

	.indice img {
		width: 14cqi;
		height: auto;
	}

	.sigla {
		font-family: var(--fonte-titulo);
		font-size: 7.4cqi;
		font-weight: 800;
		line-height: 1;
	}

	/* Miúda, a sigla não se leria: fica o símbolo, maior. */
	@container (max-width: 134px) {
		.sigla {
			display: none;
		}

		.indice {
			--simbolo: 16cqi;

			padding: 5cqi;
		}
	}

	.nome {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		flex-direction: column;
		padding: 0 7cqi 7cqi;
		line-height: 1.12;
	}

	.nome strong {
		overflow: hidden;
		font-family: var(--fonte-titulo);
		font-size: 13.5cqi;
		font-weight: 800;
		letter-spacing: -0.02em;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.nome span {
		overflow: hidden;
		color: #dccfd0;
		font-size: max(10px, 7.6cqi);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
