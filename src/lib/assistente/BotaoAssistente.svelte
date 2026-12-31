<script lang="ts">
	import { ROSTO_DO_ASA } from '$ui/arte';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import { painel } from './estado-painel.svelte';

	/**
	 * O Asa no canto de todas as telas, com o topete para fora do círculo. Quem já ocupa o canto
	 * marca `data-no-canto`, e ele sobe; barra que atravessa o rodapé marca `data-no-rodape`, e ele
	 * sai.
	 */
</script>

<button
	type="button"
	class="abrir vt-assistente"
	class:abrindo={painel.abrindo}
	aria-label="{NOME_DO_ASSISTENTE}, assistente"
	aria-haspopup="dialog"
	aria-expanded={painel.aberto}
	aria-busy={painel.abrindo}
	onpointerenter={() => painel.preparar()}
	onfocus={() => painel.preparar()}
	onclick={() => void painel.abrir()}
>
	<img class="rosto" class:chamando={painel.chegouResposta} src={ROSTO_DO_ASA} alt="" />
	<span class="rotulo">{NOME_DO_ASSISTENTE}</span>
	{#if painel.chegouResposta}<span class="ponto"></span>{/if}
</button>
<p class="visualmente-oculto" role="status">
	{painel.chegouResposta ? `O ${NOME_DO_ASSISTENTE} respondeu.` : ''}
</p>

<style>
	.abrir {
		position: fixed;
		right: calc(var(--esp-4) + env(safe-area-inset-right, 0px) + var(--tour-lado, 0px));
		bottom: calc(
			var(--altura-barra, 64px) + env(safe-area-inset-bottom, 0px) + var(--esp-4) +
				var(--canto-ocupado, 0px)
		);
		z-index: 24;
		display: inline-flex;
		align-items: center;
		min-width: 48px;
		height: 48px;
		padding: 0;
		border: 0;
		border-radius: var(--raio-cheio);
		background: linear-gradient(var(--cor-destaque-de), var(--cor-destaque-ate));
		color: var(--cor-sobre-destaque);
		box-shadow: var(--sombra-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition:
			opacity var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	/* O arco de baixo do desenho é o do círculo. Segurar o dedo é tocar no botão, e não na imagem. */
	.rosto {
		pointer-events: none;
		position: absolute;
		bottom: 0;
		left: -2px;
		width: 54px;
		height: 54px;
		transform-origin: 50% 100%;
		transition: transform var(--dur-entrada) var(--ease-saida);
	}

	/* A resposta chegou com a conversa fechada: ele se levanta uma vez, e o ponto fica. */
	.chamando {
		animation: levantar 480ms var(--ease-saida);
	}

	@keyframes levantar {
		40% {
			transform: translateY(-5px);
		}
	}

	/* No celular o rosto basta, e o nome fica para quem usa leitor de tela. */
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
		top: 0;
		right: -1px;
		width: 13px;
		height: 13px;
		border: 2px solid var(--cor-fundo);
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
		.abrir:hover .rosto {
			transform: scale(1.06);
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
			padding: 0 var(--esp-4) 0 58px;
		}

		.rotulo {
			position: static;
			width: auto;
			height: auto;
			clip-path: none;
		}
	}

	@media (max-width: 959.98px) {
		:global(.moldura:has([data-no-canto])) .abrir {
			right: calc(var(--esp-4) + 4px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.abrir:active,
		.abrir:hover .rosto {
			transform: none;
		}
		.chamando {
			animation: none;
		}
	}
</style>
