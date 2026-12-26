<!--
	O emblema novo pousa no cartão, uma vez, por alguns segundos. Vários de uma vez vêm juntos. Quem
	não coleciona vê a águia com a estrela e o texto da conquista.
-->
<script lang="ts">
	import { ARTE } from '$ui/arte';
	import { CONQUISTAS } from '$lib/conquistas/regras';
	import Emblema from './Emblema.svelte';
	import type { Novidade } from './estado.svelte';

	let { novidade, aoFechar }: { novidade: Novidade; aoFechar: () => void } = $props();

	const novos = $derived('emblemas' in novidade ? novidade.emblemas : []);
	const conquista = $derived('conquista' in novidade ? CONQUISTAS[novidade.conquista] : null);
	const varios = $derived(novos.length > 1);

	let pausado = $state(false);
	$effect(() => {
		if (pausado) return;
		const temporizador = setTimeout(aoFechar, varios ? 12_000 : 6_000);
		return () => clearTimeout(temporizador);
	});
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && aoFechar()} />

<div
	class="cartao pop"
	class:varios
	role="group"
	aria-label={conquista ? 'Conquista' : varios ? 'Emblemas novos' : 'Emblema novo'}
	onpointerenter={(e) => (pausado = e.pointerType !== 'touch')}
	onpointerleave={() => (pausado = false)}
	onfocusin={() => (pausado = true)}
	onfocusout={() => (pausado = false)}
>
	{#if conquista}
		<img
			class="pousar"
			src={ARTE.estrela.src}
			alt=""
			width={ARTE.estrela.largura}
			height={ARTE.estrela.altura}
			decoding="async"
		/>
		<div class="texto">
			<span class="rotulo">Conquista</span>
			<strong>{conquista.titulo}</strong>
			<p>{conquista.texto}</p>
		</div>
	{:else}
		<div class="patches">
			{#each novos as novo, i (novo.id)}
				<span class="pousar" style="--atraso: {i * 50}ms">
					<Emblema emblema={novo} tamanho={varios ? 44 : 72} />
				</span>
			{/each}
		</div>
		<div class="texto">
			{#if varios}
				<strong>Você ganhou {novos.length} emblemas</strong>
				<ul class="visualmente-oculto">
					{#each novos as { id, nome } (id)}<li>{nome}</li>{/each}
				</ul>
			{:else}
				{@const [{ nome, motivo, descricao }] = novos as [(typeof novos)[0]]}
				<span class="rotulo">Novo emblema</span>
				<strong>{nome}</strong>
				<p>{motivo ? `“${motivo}”` : descricao}</p>
			{/if}
			<a href="/perfil#emblemas" onclick={aoFechar}>Ver no perfil</a>
		</div>
	{/if}
	<button type="button" class="fechar" aria-label="Fechar aviso" onclick={aoFechar}>
		<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
			<path
				d="M4.5 4.5l7 7M11.5 4.5l-7 7"
				fill="none"
				stroke="currentColor"
				stroke-width="1.7"
				stroke-linecap="round"
			/>
		</svg>
	</button>
</div>

<style>
	.cartao {
		pointer-events: auto;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--esp-3);
		width: 100%;
		max-width: 420px;
		padding: var(--esp-3) var(--esp-2) var(--esp-3) var(--esp-3);
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie-elevada);
		box-shadow: var(--realce-cartao), var(--sombra-3);
		color: var(--cor-texto);
	}

	/* Vários: os patches em cima, na largura toda. */
	.varios {
		grid-template-columns: minmax(0, 1fr) auto;
	}

	.varios .patches {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.varios .texto {
		grid-area: 2 / 1 / auto / -1;
	}

	.texto {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.rotulo {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-marca);
	}

	strong {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-lg);
		font-weight: 800;
		line-height: 1.2;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}

	p {
		font-size: var(--texto-sm);
		line-height: 1.4;
		color: var(--cor-texto-2);
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}

	a {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		margin-bottom: calc(-1 * var(--esp-2));
		font-size: var(--texto-sm);
		font-weight: 700;
	}

	.fechar {
		align-self: start;
		display: inline-grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: var(--raio-sm);
		background: transparent;
		color: var(--cor-texto-3);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao);
	}

	@media (hover: hover) and (pointer: fine) {
		.fechar:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}
</style>
