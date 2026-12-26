<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import type { PassoTour, SoPara } from './roteiro';

	/** O que o passo diz: para que serve o módulo, o que se vê na tela ou o que o botão faz. */
	let {
		passo,
		/** No celular, por onde se chega ao módulo. */
		caminho = null
	}: { passo: PassoTour; caminho?: string | null } = $props();

	const SO_PARA: Record<SoPara, string> = {
		conselheiro: 'Só para conselheiros e líderes',
		lider: 'Só para líderes'
	};
	const soPara = $derived(
		passo.tipo === 'modulo' ? passo.modulo.soPara : (passo.botao?.soPara ?? null)
	);
</script>

{#snippet quando(texto: string)}
	<p class="quando">
		<Icone nome="olho" tamanho={15} />
		<span>{texto}</span>
	</p>
{/snippet}

<div class="explicacao {passo.tipo}">
	<header>
		{#if passo.tipo === 'modulo'}
			<span class="tile-mod cheio icone"><Icone nome={passo.modulo.icone} tamanho={24} /></span>
		{:else if passo.botao}
			<span class="numero" aria-hidden="true">{passo.botao.numero}</span>
		{/if}
		<h2>{passo.titulo}</h2>
	</header>

	<p class="texto">{passo.texto}</p>

	{#if passo.tipo === 'modulo'}
		<h3>O que você pode fazer</h3>
		<ul class="pode">
			{#each passo.modulo.pode as item (item)}
				<li><Icone nome="check" tamanho={16} /><span>{item}</span></li>
			{/each}
		</ul>
		{#if passo.modulo.comOutros}<p class="outros">{passo.modulo.comOutros}</p>{/if}
		{#if caminho}<p class="outros">{caminho}</p>{/if}
	{:else if passo.ausentes}
		<ul class="ausentes">
			{#each passo.ausentes as b (b.id)}
				<li>
					<strong>{b.nome}</strong>
					<p>{b.faz}</p>
					{#if b.quando}{@render quando(b.quando)}{/if}
				</li>
			{/each}
		</ul>
	{:else if passo.quando}
		{@render quando(passo.quando)}
	{/if}

	{#if soPara}
		<p class="so-para">
			<Icone nome="cadeado_aberto" tamanho={14} /><span>{SO_PARA[soPara]}</span>
		</p>
	{/if}
	{#if passo.nota}<p class="outros">{passo.nota}</p>{/if}
</div>

<style>
	.explicacao {
		display: grid;
		gap: var(--esp-2);
		color: var(--cor-texto);
	}

	header {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.modulo header {
		gap: var(--esp-3);
	}

	.icone {
		width: 44px;
		height: 44px;
		border-radius: 12px;
	}

	.numero {
		display: grid;
		place-items: center;
		flex: none;
		min-width: 26px;
		height: 26px;
		padding: 0 6px;
		border-radius: var(--raio-cheio);
		background: var(--mod, var(--cor-marca));
		color: var(--mod-sobre);
		font-size: var(--texto-xs);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	h2 {
		font-size: var(--texto-lg);
		font-weight: 750;
		line-height: 1.25;
		text-wrap: balance;
	}

	.modulo h2 {
		font-size: var(--texto-xl);
	}

	h3 {
		margin-top: var(--esp-1);
		font-family: var(--fonte);
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto-2);
	}

	.texto {
		font-size: 0.9375rem;
		line-height: 1.5;
		text-wrap: pretty;
	}

	.quando,
	.so-para {
		display: flex;
		gap: 6px;
		font-size: var(--texto-sm);
		line-height: 1.4;
		color: var(--cor-texto-2);
	}

	.quando :global(svg),
	.so-para :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--cor-texto-3);
	}

	.so-para {
		justify-self: start;
		align-items: center;
		padding: 3px 10px 3px 8px;
		border-radius: var(--raio-cheio);
		background: color-mix(in srgb, var(--mod, var(--cor-marca)) 13%, transparent);
		color: var(--cor-texto);
		font-size: var(--texto-xs);
		font-weight: 600;
	}

	.so-para :global(svg) {
		margin: 0;
		color: var(--mod, var(--cor-marca));
	}

	.pode {
		display: grid;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--texto-sm);
		line-height: 1.4;
	}

	.pode li {
		display: flex;
		gap: 8px;
	}

	.pode :global(svg) {
		flex: none;
		margin-top: 2px;
		color: var(--mod, var(--cor-marca));
	}

	.outros {
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha-sutil);
		font-size: var(--texto-sm);
		line-height: 1.45;
		color: var(--cor-texto-2);
	}

	.ausentes {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.ausentes li {
		display: grid;
		gap: 4px;
		padding: var(--esp-3) 0;
		border-top: 1px solid var(--cor-linha-sutil);
		font-size: var(--texto-sm);
		line-height: 1.45;
	}

	.ausentes strong {
		font-size: 0.9375rem;
	}
</style>
