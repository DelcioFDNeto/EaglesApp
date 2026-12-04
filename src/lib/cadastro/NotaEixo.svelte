<script lang="ts">
	/**
	 * Autoavaliação de 0 a 10 num eixo do Draft.
	 *
	 * Controle nativo (`<input type="range">`): teclado, leitor de tela e toque
	 * funcionam sem código extra. Começa SEM nota (null): só vale o que a pessoa
	 * mexeu. "Prefiro não avaliar" volta para null.
	 */
	let {
		id,
		rotulo,
		descricao,
		valor = $bindable<number | null>(null)
	}: { id: string; rotulo: string; descricao: string; valor?: number | null } = $props();

	const PALAVRA = [
		'Começando',
		'Começando',
		'Começando',
		'Básico',
		'Básico',
		'No meio',
		'No meio',
		'Bom',
		'Bom',
		'Forte',
		'Muito forte'
	];
</script>

<div class="nota" class:sem={valor === null}>
	<div class="topo">
		<label for={id}>{rotulo}</label>
		<output for={id} aria-live="polite">
			{#if valor === null}
				<span class="vazio">sem nota</span>
			{:else}
				<strong>{valor}</strong>
				<!-- A palavra troca com esmaecer; o número e o trilho seguem o dedo na hora. -->
				{#key PALAVRA[valor]}<span class="palavra">{PALAVRA[valor]}</span>{/key}
			{/if}
		</output>
	</div>
	<p class="descricao" id={`${id}-desc`}>{descricao}</p>
	<input
		{id}
		type="range"
		min="0"
		max="10"
		step="1"
		value={valor ?? 5}
		aria-describedby={`${id}-desc`}
		aria-valuetext={valor === null ? 'sem nota' : `${valor} de 10, ${PALAVRA[valor]}`}
		oninput={(e) => (valor = Number((e.currentTarget as HTMLInputElement).value))}
		onpointerup={(e) => {
			// Tocar sem arrastar (no 5, onde o controle começa) também é uma resposta.
			if (valor === null) valor = Number((e.currentTarget as HTMLInputElement).value);
		}}
		style="--pct: {((valor ?? 5) / 10) * 100}%"
	/>
	{#if valor !== null}
		<button type="button" class="limpar" onclick={() => (valor = null)}>Prefiro não avaliar</button>
	{/if}
</div>

<style>
	.nota {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: rgb(244 238 238 / 0.03);
		transition: border-color var(--transicao);
	}

	.nota:not(.sem) {
		border-color: rgb(239 90 102 / 0.4);
	}

	.topo {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	label {
		font-weight: 700;
	}

	output {
		display: inline-flex;
		align-items: baseline;
		gap: var(--esp-2);
	}

	output strong {
		font-family: var(--fonte-titulo);
		font-size: 1.75rem;
		line-height: 1;
		font-weight: 800;
		color: var(--cor-marca);
		font-variant-numeric: tabular-nums;
	}

	.palavra {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		animation: palavra-troca 150ms var(--ease-saida) both;
	}

	@keyframes palavra-troca {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.palavra {
			animation: none;
		}
	}

	.vazio {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.descricao {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	/*
	 * Trilho preenchido até o polegar. Sem transição: o controle segue o dedo
	 * na hora (manipulação direta não espera animação).
	 */
	input[type='range'] {
		-webkit-appearance: none;
		appearance: none;
		width: 100%;
		height: var(--toque-min);
		background: transparent;
		cursor: pointer;
		margin: 0;
	}

	input[type='range']::-webkit-slider-runnable-track {
		height: 8px;
		border-radius: var(--raio-cheio);
		background: linear-gradient(
			to right,
			var(--cor-marca) var(--pct),
			var(--cor-marca-suave) var(--pct)
		);
	}

	input[type='range']::-moz-range-track {
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
	}

	input[type='range']::-moz-range-progress {
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
	}

	input[type='range']::-webkit-slider-thumb {
		-webkit-appearance: none;
		width: 26px;
		height: 26px;
		margin-top: -9px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		border: 3px solid var(--cor-marca);
		box-shadow: var(--sombra-1);
	}

	input[type='range']::-moz-range-thumb {
		width: 22px;
		height: 22px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		border: 3px solid var(--cor-marca);
	}

	/* Sem nota: o controle aparece apagado, convidando a tocar. */
	.sem input[type='range']::-webkit-slider-runnable-track {
		background: var(--cor-superficie-2);
	}

	.sem input[type='range']::-moz-range-progress {
		background: transparent;
	}

	.sem input[type='range']::-webkit-slider-thumb {
		border-color: var(--cor-linha-forte);
	}

	.limpar {
		align-self: flex-start;
		min-height: 32px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-xs);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
</style>
