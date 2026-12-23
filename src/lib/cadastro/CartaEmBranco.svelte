<script lang="ts">
	import { ARTE } from '$ui/arte';
	import { iniciais } from '$shared/nome';
	import type { Ficha } from './estado';
	import { ICONES } from './icones';

	/**
	 * A carta da pessoa antes de existir: na abertura, mostra o que ela vai
	 * montar, nas três partes da ficha. Quem volta ao começo já se vê nela.
	 *
	 * O retrato (`data-pousa`) é o que sobe para o topo em "Começar".
	 */
	let { ficha }: { ficha: Ficha } = $props();

	const letras = $derived(iniciais(ficha.nome));

	const PARTES = [
		{ nome: 'Você', texto: 'nome, contato e onde mora' },
		{ nome: 'Na equipe', texto: 'como chegou, horários e talentos' },
		{ nome: 'Sua carta', texto: 'foto, medidas e pontos fortes' }
	];
</script>

<section class="branca" aria-label="O que vem na ficha">
	<header>
		<img
			src={ARTE.emblema.src}
			alt=""
			width={ARTE.emblema.largura}
			height={ARTE.emblema.altura}
			decoding="async"
		/>
		<span>Sua carta de jogador</span>
	</header>
	<div class="corpo">
		<span class="retrato" data-pousa class:vazio={!letras} aria-hidden="true">
			{#if letras}
				{letras}
			{:else}
				<svg viewBox="0 0 24 24"><path d={ICONES.retrato} /></svg>
			{/if}
		</span>
		<ol>
			{#each PARTES as parte (parte.nome)}
				<li><strong>{parte.nome}</strong> <span>{parte.texto}</span></li>
			{/each}
		</ol>
	</div>
</section>

<style>
	.branca {
		border: 1px solid rgb(239 90 102 / 0.35);
		border-radius: 18px;
		background: linear-gradient(165deg, #2c0f17 0%, #1d0d11 52%, #160a0d 100%);
		color: #f4eeee;
		overflow: hidden;
	}

	header {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: 6px var(--esp-3);
		background: linear-gradient(90deg, #a91825, #c8202f);
		color: #ffffff;
		font-family: var(--fonte-titulo);
		font-size: var(--texto-sm);
		font-weight: 800;
	}

	header img {
		width: 24px;
		height: auto;
	}

	.corpo {
		display: flex;
		align-items: center;
		gap: var(--esp-4);
		padding: var(--esp-3);
	}

	.retrato {
		flex: none;
		display: grid;
		place-items: center;
		width: 72px;
		height: 72px;
		border: 2px solid #ef5a66;
		border-radius: 50%;
		background: #1d0d11;
		color: #ef5a66;
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xl);
		font-weight: 800;
	}

	.retrato.vazio {
		border: 2px dashed rgb(244 238 238 / 0.34);
		color: rgb(244 238 238 / 0.5);
	}

	.retrato svg {
		width: 38px;
		height: 38px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	ol {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--texto-sm);
		line-height: 1.3;
	}

	li strong {
		display: block;
	}

	li span {
		color: #cbb5b8;
	}

	/* No computador a carta inteira já está ao lado: aqui ficam só as partes. */
	@media (min-width: 960px) {
		header,
		.retrato {
			display: none;
		}
	}
</style>
