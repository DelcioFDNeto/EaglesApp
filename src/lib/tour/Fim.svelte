<script lang="ts">
	import AsaInteiro from '$lib/assistente/AsaInteiro.svelte';
	import { sessao } from '$lib/sessao.svelte';
	import { ARTE } from '$ui/arte';
	import Festa from '$ui/Festa.svelte';
	import Icone from '$ui/Icone.svelte';
	import { motor } from './motor.svelte';

	/** O fim do tour completo: comemora uma vez e mostra o que a pessoa ainda não viu. */
	const faltam = $derived(motor.porVer);
	const mexer = (e: MouseEvent) => ({ semMovimento: e.detail === 0 });
</script>

<div class="fim">
	<div class="figura" aria-hidden="true">
		{#if sessao.dados?.assistente}<AsaInteiro gesto="joinha" />
		{:else}<img src={ARTE.estrela.src} alt="" width="106" height="100" />{/if}
		{#if faltam.length === 0}<Festa tipo="penas" quantidade={26} />{/if}
	</div>
	{#if faltam.length === 0}
		<h2>Você conhece o app inteiro</h2>
		<p>
			Passou por tudo o que o seu papel abre. Quando quiser rever um botão, o tour continua no Menu,
			e a busca dele acha pelo nome.
		</p>
	{:else}
		<h2>Fim do tour</h2>
		<p>
			{faltam.length === 1 ? 'Ficou um módulo' : `Ficaram ${faltam.length} módulos`} para ver. Toque em
			um para ir até ele, ou conclua: dá para voltar quando quiser.
		</p>
		<ul>
			{#each faltam as m (m.id)}
				<li style:--mod="var(--mod-{m.tom})">
					<button type="button" onclick={(e) => motor.irPara(m.id, mexer(e))}>
						<Icone nome={m.icone} tamanho={16} />
						{m.titulo}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.fim {
		display: grid;
		justify-items: center;
		gap: var(--esp-2);
		text-align: center;
		color: var(--cor-texto);
	}

	.figura {
		position: relative;
		width: 132px;
	}

	.figura img {
		display: block;
		margin: 0 auto;
	}

	/* As penas caem em volta, e não só em cima da figura. */
	.figura :global(canvas) {
		inset: -40px -90px;
		width: calc(100% + 180px);
		height: calc(100% + 80px);
	}

	h2 {
		font-size: var(--texto-xl);
		font-weight: 800;
	}

	p {
		max-width: 44ch;
		font-size: 0.9375rem;
		line-height: 1.5;
		text-wrap: pretty;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--esp-2);
		margin: var(--esp-1) 0 0;
		padding: 0;
		list-style: none;
	}

	button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
	}

	button :global(svg) {
		color: var(--mod);
	}

	button:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
</style>
