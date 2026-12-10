<script lang="ts">
	let {
		ligado = $bindable(false),
		ocupado = false,
		desabilitado = false,
		rotulo = undefined,
		rotuloAria = undefined,
		rotuloLigado = 'Ligada',
		rotuloDesligado = 'Desligada',
		mostrarRotulo = true,
		onclick = undefined,
		aoAlternar = undefined
	}: {
		ligado: boolean;
		ocupado?: boolean;
		desabilitado?: boolean;
		/** Rótulo descritivo exibido ao lado do interruptor (modo inline em formulários/filtros). */
		rotulo?: string;
		/** Rótulo acessível quando usado sem `rotulo` visível (ex.: lista de feature flags). */
		rotuloAria?: string;
		rotuloLigado?: string;
		rotuloDesligado?: string;
		mostrarRotulo?: boolean;
		onclick?: () => void;
		aoAlternar?: (novoValor: boolean) => void;
	} = $props();

	function acionar() {
		if (desabilitado || ocupado) return;
		if (onclick) {
			onclick();
			return;
		}
		ligado = !ligado;
		aoAlternar?.(ligado);
	}
</script>

<button
	type="button"
	role="switch"
	aria-checked={ligado}
	aria-label={rotuloAria ?? rotulo}
	aria-busy={ocupado || undefined}
	aria-disabled={desabilitado || ocupado || undefined}
	class="interruptor"
	class:com-rotulo={Boolean(rotulo)}
	class:ligado
	class:ocupado
	onclick={acionar}
>
	<span class="trilho" aria-hidden="true">
		<span class="polegar"></span>
	</span>
	{#if rotulo}
		<span class="rotulo-texto">{rotulo}</span>
	{:else if mostrarRotulo}
		<span class="texto">{ligado ? rotuloLigado : rotuloDesligado}</span>
	{/if}
</button>

<style>
	.interruptor {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 0 var(--esp-3) 0 var(--esp-2);
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.interruptor.com-rotulo {
		padding: 0 var(--esp-2) 0 0;
		border: 0;
		background: transparent;
		border-radius: var(--raio);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 500;
		text-align: left;
	}

	.interruptor:active:not(:disabled) {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.interruptor:not(.com-rotulo):hover:not(:disabled) {
			border-color: var(--cor-linha-forte);
		}
		.interruptor.com-rotulo:hover:not(:disabled) {
			color: var(--cor-marca);
		}
	}

	.interruptor.ligado:not(.com-rotulo) {
		background: var(--cor-sucesso-suave);
		border-color: color-mix(in srgb, var(--cor-sucesso) 48%, transparent);
		color: var(--cor-sucesso);
	}

	.interruptor[aria-disabled='true'] {
		opacity: 0.65;
		cursor: not-allowed;
	}

	.interruptor[aria-disabled='true']:active {
		transform: none;
	}

	.trilho {
		position: relative;
		flex: none;
		width: 38px;
		height: 22px;
		border-radius: var(--raio-cheio);
		background: var(--cor-linha-forte);
		transition: background-color var(--transicao);
	}

	.ligado .trilho {
		background: var(--cor-sucesso);
	}

	.com-rotulo.ligado .trilho {
		background: var(--cor-marca);
	}

	.polegar {
		position: absolute;
		top: 3px;
		left: 3px;
		width: 16px;
		height: 16px;
		border-radius: var(--raio-cheio);
		background: #ffffff;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.22);
		transform: translateX(0);
		transition: transform 180ms var(--ease-saida);
	}

	.ligado .polegar {
		transform: translateX(16px);
	}

	.texto {
		min-width: 58px;
		text-align: left;
	}

	@media (prefers-reduced-motion: reduce) {
		.interruptor:active:not(:disabled) {
			transform: none;
		}
		.polegar {
			transition: none;
		}
	}
</style>
