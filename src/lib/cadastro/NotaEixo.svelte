<script lang="ts">
	/**
	 * Autoavaliação de 0 a 10 num eixo do Draft.
	 *
	 * Controle nativo (`<input type="range">`): teclado, leitor de tela e toque
	 * funcionam sem código extra. Começa SEM nota (null): só vale o que a pessoa
	 * mexeu. "Limpar" volta para null, e o lugar dele já está na linha do rótulo:
	 * dar a primeira nota não empurra os eixos de baixo.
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

	let controle: HTMLInputElement | undefined = $state();

	/** O botão some com a nota: o foco volta para o controle, não para o começo da página. */
	function limpar() {
		valor = null;
		if (controle) controle.value = '5';
		controle?.focus({ preventScroll: true });
	}
</script>

<div class="nota" class:sem={valor === null}>
	<div class="topo">
		<label for={id}>{rotulo}</label>
		<output for={id} aria-live="polite">
			{#if valor === null}
				<span class="vazio">sem nota</span>
			{:else}
				<!-- A palavra troca com esmaecer; o número e o trilho seguem o dedo na hora. -->
				{#key PALAVRA[valor]}<span class="palavra">{PALAVRA[valor]}</span>{/key}
				<strong>{valor}</strong>
			{/if}
		</output>
		{#if valor !== null}
			<button type="button" class="limpar" aria-label="Limpar a nota de {rotulo}" onclick={limpar}>
				Limpar
			</button>
		{/if}
	</div>
	<p class="descricao" id={`${id}-desc`}>{descricao}</p>
	<input
		bind:this={controle}
		{id}
		type="range"
		min="0"
		max="10"
		step="1"
		value={valor ?? 5}
		aria-describedby={`${id}-desc`}
		aria-valuetext={valor === null ? 'sem nota' : `${valor} de 10, ${PALAVRA[valor]}`}
		oninput={(e) => (valor = Number(e.currentTarget.value))}
		onpointerup={(e) => {
			// Tocar sem arrastar (no 5, onde o controle começa) também é uma resposta.
			if (valor === null) valor = Number(e.currentTarget.value);
		}}
		style="--pct: {((valor ?? 5) / 10) * 100}%"
	/>
</div>

<style>
	/* Uma linha fina separa um eixo do outro: quatro caixas iguais pesariam mais que o conteúdo. */
	.nota {
		display: flex;
		flex-direction: column;
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha);
	}

	.topo {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 28px;
	}

	label {
		margin-right: auto;
		font-weight: 700;
	}

	output {
		display: inline-flex;
		align-items: baseline;
		gap: var(--esp-2);
	}

	output strong {
		font-family: var(--fonte-titulo);
		min-width: 1.4ch;
		font-size: 1.5rem;
		line-height: 1;
		font-weight: 800;
		text-align: right;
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
		margin: -6px 0 -2px;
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

	/* 44 px de alvo numa linha de 28: a sobra entra na margem de cima e na descrição. */
	.limpar {
		min-height: var(--toque-min);
		margin: -8px -8px -8px 0;
		padding: 0 var(--esp-2);
		border: 0;
		background: none;
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
</style>
