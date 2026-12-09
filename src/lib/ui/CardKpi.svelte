<script lang="ts">
	import { holofote } from './holofote';
	import Icone, { type NomeIcone } from './Icone.svelte';

	/**
	 * Cartão de métrica (KPI) reutilizável para painéis (`/inicio`, `/financeiro`,
	 * `/frequencia`). Quando recebe `href`, vira um link clicável com feedback tátil,
	 * holofote suave no cursor (desktop) e elevação sutil; sem `href`, funciona como
	 * indicador estático.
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
	{#if href}
		<span class="brilho-kpi" data-holofote aria-hidden="true"></span>
	{/if}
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
	<a
		{href}
		class={`card-kpi clicavel tom-${tomClasse} ${classe}`.trim()}
		class:destaque
		use:holofote={{ ativo: true }}
	>
		{@render miolo()}
	</a>
{:else}
	<div class={`card-kpi tom-${tomClasse} ${classe}`.trim()} class:destaque>
		{@render miolo()}
	</div>
{/if}

<style>
	.card-kpi {
		--kpi-cor: var(--cor-texto-2);
		--kpi-fundo-icone: var(--cor-superficie-2);
		position: relative;
		isolation: isolate;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		gap: 4px;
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
			transform 180ms var(--ease-saida);
	}

	.brilho-kpi {
		position: absolute;
		left: 0;
		top: 0;
		z-index: -1;
		width: 210px;
		height: 210px;
		margin: -105px 0 0 -105px;
		border-radius: 50%;
		opacity: 0;
		pointer-events: none;
		background: radial-gradient(
			circle,
			color-mix(in srgb, var(--kpi-cor) 16%, transparent) 0%,
			transparent 70%
		);
		transition: opacity 200ms var(--ease-saida);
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
		transition-duration: var(--dur-toque);
	}

	@media (hover: hover) and (pointer: fine) {
		.card-kpi.clicavel:hover {
			border-color: color-mix(in srgb, var(--kpi-cor) 42%, var(--cor-linha));
			background: var(--cor-superficie-elevada);
			box-shadow: var(--realce-cartao), var(--sombra-2);
			transform: translateY(-2px);
			opacity: 1;
		}

		.card-kpi.clicavel:hover .icone {
			transform: scale(1.06);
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
		display: inline-grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 8px;
		background: var(--kpi-fundo-icone);
		color: var(--kpi-cor);
		transition: transform 180ms var(--ease-saida);
	}

	.valor {
		font-family: var(--fonte-titulo);
		font-size: clamp(1.25rem, 4.4vw, 1.625rem);
		font-weight: 800;
		line-height: 1.15;
		letter-spacing: -0.025em;
		color: var(--cor-texto);
		overflow-wrap: anywhere;
	}

	.detalhe {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		line-height: 1.35;
	}

	/* Tons semânticos (nunca únicos: acompanhados de rótulo e valor formatado). */
	.tom-marca {
		--kpi-cor: var(--cor-marca);
		--kpi-fundo-icone: var(--cor-marca-suave);
	}
	.tom-marca .valor {
		color: var(--cor-marca);
	}
	.tom-marca.destaque {
		border-color: var(--cor-marca-borda);
	}

	.tom-sucesso {
		--kpi-cor: var(--cor-sucesso);
		--kpi-fundo-icone: var(--cor-sucesso-suave);
	}
	.tom-sucesso .valor {
		color: var(--cor-sucesso);
	}

	.tom-aviso {
		--kpi-cor: var(--cor-aviso);
		--kpi-fundo-icone: var(--cor-aviso-suave);
	}
	.tom-aviso .valor {
		color: var(--cor-aviso);
	}

	.tom-perigo {
		--kpi-cor: var(--cor-perigo);
		--kpi-fundo-icone: var(--cor-perigo-suave);
	}
	.tom-perigo .valor {
		color: var(--cor-perigo);
	}

	.tom-erro {
		--kpi-cor: var(--cor-erro);
		--kpi-fundo-icone: var(--cor-erro-suave);
	}
	.tom-erro .valor {
		color: var(--cor-erro);
	}

	@media (prefers-reduced-motion: reduce) {
		.brilho-kpi {
			display: none;
		}

		.card-kpi.clicavel:hover,
		.card-kpi.clicavel:active,
		.card-kpi.clicavel:hover .icone {
			transform: none;
		}
	}
</style>
