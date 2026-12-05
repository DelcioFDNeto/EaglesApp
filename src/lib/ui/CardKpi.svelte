<script lang="ts">
	import Icone, { type NomeIcone } from './Icone.svelte';

	/**
	 * Cartão de métrica (KPI) reutilizável para painéis (`/inicio`, `/financeiro`,
	 * `/frequencia`). Quando recebe `href`, vira um link clicável com feedback tátil;
	 * sem `href`, funciona como indicador estático.
	 */
	type TomKpi = 'padrao' | 'marca' | 'sucesso' | 'aviso' | 'perigo' | 'negativo';

	let {
		rotulo,
		valor,
		detalhe = undefined,
		href = undefined,
		icone = undefined,
		tom = 'padrao',
		destaque = false,
		class: classe = ''
	}: {
		rotulo: string;
		valor: string | number;
		detalhe?: string;
		href?: string;
		icone?: NomeIcone;
		tom?: TomKpi;
		destaque?: boolean;
		class?: string;
	} = $props();

	const tomClasse = $derived(tom === 'negativo' ? 'erro' : tom);
</script>

{#snippet miolo()}
	<div class="topo">
		<span class="rotulo">{rotulo}</span>
		{#if icone}
			<span class="icone" aria-hidden="true">
				<Icone nome={icone} tamanho={15} />
			</span>
		{/if}
	</div>
	<strong class="valor tabular">{valor}</strong>
	{#if detalhe}
		<span class="detalhe">{detalhe}</span>
	{/if}
{/snippet}

{#if href}
	<a {href} class={`card-kpi clicavel tom-${tomClasse} ${classe}`.trim()} class:destaque>
		{@render miolo()}
	</a>
{:else}
	<div class={`card-kpi tom-${tomClasse} ${classe}`.trim()} class:destaque>
		{@render miolo()}
	</div>
{/if}

<style>
	.card-kpi {
		display: flex;
		flex-direction: column;
		gap: 3px;
		min-width: 0;
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		box-shadow: var(--realce-cartao);
		color: var(--cor-texto);
		text-decoration: none;
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			box-shadow var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.card-kpi.destaque {
		background: var(--cor-superficie-elevada);
		border-color: var(--cor-linha-forte);
		box-shadow: var(--realce-cartao), var(--sombra-1);
	}

	.card-kpi.clicavel {
		cursor: pointer;
	}

	.card-kpi.clicavel:active {
		transform: scale(0.985);
	}

	@media (hover: hover) and (pointer: fine) {
		.card-kpi.clicavel:hover {
			border-color: var(--cor-linha-forte);
			background: var(--cor-superficie-elevada);
			box-shadow: var(--realce-cartao), var(--sombra-1);
		}
	}

	.topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.rotulo {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-texto-2);
		line-height: 1.3;
	}

	.icone {
		flex: none;
		display: inline-flex;
		color: var(--cor-texto-3);
	}

	.valor {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-2xl);
		font-weight: 800;
		line-height: 1.15;
		letter-spacing: -0.02em;
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.detalhe {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		line-height: 1.35;
	}

	/* Tons semânticos (nunca únicos: acompanhados de rótulo e valor formatado). */
	.tom-marca .valor,
	.tom-marca .icone {
		color: var(--cor-marca);
	}
	.tom-marca.destaque {
		border-color: var(--cor-marca-borda);
	}

	.tom-sucesso .valor,
	.tom-sucesso .icone {
		color: var(--cor-sucesso);
	}

	.tom-aviso .valor,
	.tom-aviso .icone {
		color: var(--cor-aviso);
	}

	.tom-perigo .valor,
	.tom-perigo .icone {
		color: var(--cor-perigo);
	}

	.tom-erro .valor,
	.tom-erro .icone {
		color: var(--cor-erro);
	}

	@media (prefers-reduced-motion: reduce) {
		.card-kpi.clicavel:active {
			transform: none;
		}
	}
</style>
