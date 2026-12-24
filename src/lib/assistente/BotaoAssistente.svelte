<script lang="ts">
	import Icone from '$ui/Icone.svelte';
	import { painel } from './painel.svelte';

	/**
	 * O botão do assistente, no canto de todas as telas. Quem já ocupa o canto marca
	 * `data-no-canto`, e ele sobe; barra que atravessa o rodapé marca `data-no-rodape`, e ele sai.
	 */
</script>

<button
	type="button"
	class="abrir vt-assistente"
	class:abrindo={painel.abrindo}
	aria-haspopup="dialog"
	aria-expanded={painel.aberto}
	aria-busy={painel.abrindo}
	onpointerenter={() => painel.preparar()}
	onfocus={() => painel.preparar()}
	onclick={() => void painel.abrir()}
>
	<Icone nome="assistente" tamanho={22} />
	<span class="rotulo">Assistente</span>
	{#if painel.chegouResposta}<span class="ponto"></span>{/if}
</button>
<p class="visualmente-oculto" role="status">
	{painel.chegouResposta ? 'O assistente respondeu.' : ''}
</p>

<style>
	.abrir {
		position: fixed;
		right: var(--esp-4);
		bottom: calc(
			var(--altura-barra, 64px) + env(safe-area-inset-bottom, 0px) + var(--esp-4) +
				var(--canto-ocupado, 0px)
		);
		z-index: 24;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--esp-2);
		min-width: 48px;
		height: 48px;
		padding: 0;
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-elevada);
		color: var(--mod-assistente);
		box-shadow: var(--sombra-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition:
			border-color var(--transicao),
			opacity var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	/* No celular o ícone basta, e o nome fica para quem usa leitor de tela. */
	.rotulo {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.ponto {
		position: absolute;
		top: 1px;
		right: 1px;
		width: 13px;
		height: 13px;
		border: 2px solid var(--cor-superficie-elevada);
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
	}

	.abrir:active {
		transform: scale(0.94);
	}

	.abrindo {
		opacity: 0.6;
	}

	.abrir:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	@media (hover: hover) and (pointer: fine) {
		.abrir:hover {
			border-color: var(--mod-assistente);
		}
	}

	/* Acima do [+] do Financeiro, no mesmo eixo. */
	:global(.moldura:has([data-no-canto])) .abrir {
		--canto-ocupado: calc(56px + var(--esp-3));
	}

	:global(.moldura:has([data-no-rodape])) .abrir {
		display: none;
	}

	@media (min-width: 960px) {
		.abrir {
			right: var(--esp-6);
			bottom: calc(var(--esp-6) + var(--canto-ocupado, 0px));
			padding: 0 var(--esp-4) 0 var(--esp-3);
		}

		.rotulo {
			position: static;
			width: auto;
			height: auto;
			clip-path: none;
			color: var(--cor-texto);
		}
	}

	@media (max-width: 959.98px) {
		:global(.moldura:has([data-no-canto])) .abrir {
			right: calc(var(--esp-4) + 4px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.abrir:active {
			transform: none;
		}
	}
</style>
