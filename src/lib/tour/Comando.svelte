<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icone from '$ui/Icone.svelte';
	import { motor } from './motor.svelte';

	/**
	 * Os controles do tour. Ficam sempre no mesmo lugar, para a pessoa avançar
	 * sem procurar o botão (TG-06). No celular, a explicação vem no meio deles.
	 */
	let {
		pronta,
		lendo,
		aoFechar,
		children = undefined
	}: {
		/** A tela do passo já abriu. */
		pronta: boolean;
		/** Milissegundos de leitura, com o tour andando sozinho. */
		lendo: number | null;
		aoFechar: () => void;
		children?: Snippet;
	} = $props();

	const passo = $derived(motor.passo!);
	const ultimo = $derived(motor.indice >= motor.passos.length - 1);
	/** Uma marca por tela do módulo; no tour rápido, uma por parada. */
	const telas = $derived(
		motor.curto ? motor.passos.map((p) => p.id) : passo.modulo.telas.map((t) => t.id)
	);
	const telaAtual = $derived(telas.indexOf(passo.tela.id));
	const daTela = $derived(
		motor.passos.filter(
			(p) => p.tela.id === passo.tela.id && p.tipo !== 'modulo' && p.tipo !== 'fim'
		)
	);
	const naTela = $derived(daTela.findIndex((p) => p.id === passo.id));
	const noFim = $derived(passo.tipo === 'fim');
	const vistos = $derived(motor.modulos.length - motor.porVer.length);
	const conta = $derived.by(() => {
		if (motor.curto) return `${motor.indice + 1} de ${motor.passos.length}`;
		if (passo.tipo === 'modulo')
			return `Módulo ${passo.indiceModulo + 1} de ${motor.modulos.length}`;
		return noFim ? '' : `${naTela + 1} de ${daTela.length}`;
	});
	const andou = (i: number) => {
		if (i < telaAtual) return 1;
		if (i > telaAtual || passo.tipo === 'modulo') return 0;
		return motor.curto ? 1 : (naTela + 1) / Math.max(1, daTela.length);
	};
	/** `detail === 0`: o clique veio do teclado, e então nada anima. */
	const mexer = (e: MouseEvent) => ({ semMovimento: e.detail === 0 });
</script>

<div class="topo">
	<span class="tile-mod tile">
		<Icone nome={noFim ? 'bussola' : passo.modulo.icone} tamanho={17} />
	</span>
	<p class="onde">
		<strong>{noFim ? 'Tour guiado' : passo.modulo.titulo}</strong>
		{#if noFim}<span>{vistos} de {motor.modulos.length} módulos vistos</span>
		{:else if passo.tipo === 'modulo'}<span>{conta}</span>
		{:else if !motor.curto && passo.modulo.telas.length > 1}
			<span>{passo.tela.nome}</span>
		{/if}
	</p>
	<button
		type="button"
		class="icone"
		aria-pressed={motor.auto}
		aria-label={motor.auto ? 'Pausar o tour' : 'Passar sozinho'}
		title={motor.auto ? 'Pausar o tour' : 'Passar sozinho'}
		onclick={() => motor.alternarAuto()}
	>
		<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
			{#if motor.auto}<path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" />
			{:else}<path
					d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7Z"
				/>{/if}
		</svg>
	</button>
	{#if !motor.curto}
		<button
			type="button"
			class="icone"
			aria-label="Todos os módulos"
			title="Todos os módulos"
			onclick={() => motor.abrirCapa()}
		>
			<Icone nome="grade" tamanho={18} />
		</button>
	{/if}
	<button
		type="button"
		class="icone"
		aria-label="Fechar o tour"
		title="Fechar o tour"
		onclick={aoFechar}
	>
		<Icone nome="fechar" tamanho={18} />
	</button>
</div>

{#if telas.length > 1 && !noFim}
	<div class="marcas" aria-hidden="true">
		{#each telas as id, i (id)}
			<span class="marca">
				<span class="cheia" style:transform="scaleX({andou(i)})"></span>
				{#if i === telaAtual && lendo !== null && pronta}
					{#key passo.id}<span class="lendo" style:animation-duration="{lendo}ms"></span>{/key}
				{/if}
			</span>
		{/each}
	</div>
{/if}

{@render children?.()}

<div class="acoes">
	<button
		type="button"
		class="voltar-passo"
		disabled={motor.curto && motor.indice === 0}
		onclick={(e) => motor.voltar(mexer(e))}
	>
		Voltar
	</button>
	{#if passo.tipo !== 'modulo' && conta}<span class="conta" aria-hidden="true">{conta}</span>{/if}
	{#if !motor.curto && !noFim}
		<button type="button" class="pular" onclick={(e) => motor.pular(mexer(e))}>
			{passo.tipo === 'modulo' ? 'Pular módulo' : 'Pular tela'}
		</button>
	{/if}
	<button type="button" class="seguir" data-seguir onclick={(e) => motor.avancar(mexer(e))}>
		{ultimo ? 'Concluir tour' : 'Próximo'}
	</button>
</div>

<style>
	.topo {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
	}

	.tile {
		width: 32px;
		height: 32px;
	}

	.onde {
		flex: 1;
		min-width: 0;
		display: grid;
		line-height: 1.25;
	}

	.onde strong {
		font-size: var(--texto-sm);
	}

	.onde span {
		overflow: hidden;
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	button {
		font: inherit;
		cursor: pointer;
		border: 0;
		background: transparent;
		color: inherit;
		-webkit-tap-highlight-color: transparent;
		transition:
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	button:active:not(:disabled) {
		transform: scale(0.96);
	}

	.icone {
		display: grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: var(--toque-min);
		border-radius: var(--raio);
		color: var(--cor-texto-2);
	}

	.icone + .icone {
		margin-left: calc(var(--esp-2) * -1);
	}

	.icone[aria-pressed='true'] {
		color: var(--mod, var(--cor-marca));
	}

	.marcas {
		display: flex;
		gap: 4px;
	}

	.marca {
		position: relative;
		flex: 1;
		height: 4px;
		overflow: hidden;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-3);
	}

	.cheia,
	.lendo {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: var(--mod, var(--cor-marca));
		transform-origin: 0 50%;
	}

	.cheia {
		transition: transform var(--dur-etapa) var(--ease-saida);
	}

	/* O tempo de ler, com o tour andando sozinho. */
	.lendo {
		opacity: 0.45;
		animation: ler linear both;
	}

	@keyframes ler {
		from {
			transform: scaleX(0);
		}
	}

	.acoes {
		display: flex;
		align-items: center;
		gap: var(--esp-1);
	}

	.acoes button {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border-radius: var(--raio);
		font-size: var(--texto-sm);
		font-weight: 650;
	}

	.voltar-passo {
		margin-left: calc(var(--esp-3) * -1);
		color: var(--cor-texto-2);
	}

	.voltar-passo:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.conta {
		font-size: var(--texto-xs);
		font-variant-numeric: tabular-nums;
		color: var(--cor-texto-2);
	}

	.pular {
		margin-left: auto;
		color: var(--cor-texto-2);
	}

	.acoes .seguir {
		min-width: 104px;
		padding: 0 var(--esp-4);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
	}

	.pular + .seguir {
		margin-left: 0;
	}

	.seguir {
		margin-left: auto;
	}

	button:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	@media (hover: hover) and (pointer: fine) {
		.icone:hover,
		.voltar-passo:hover:not(:disabled),
		.pular:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
		.acoes .seguir:hover {
			background: var(--cor-marca-hover);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button:active:not(:disabled) {
			transform: none;
		}
		.cheia {
			transition: none;
		}
		.lendo {
			display: none;
		}
	}
</style>
