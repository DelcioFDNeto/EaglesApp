<script lang="ts" module>
	export type OpcaoSegmento<K extends string | number = string> = {
		valor: K;
		rotulo: string;
	};
</script>

<script lang="ts" generics="T extends string | number">
	import { onMount, tick } from 'svelte';
	import { trocarDeLado } from './entrada-de-lado';

	let {
		opcoes,
		valor = $bindable<T>(),
		rotuloGrupo,
		papel = 'group',
		desabilitado = false,
		aoTrocar = undefined,
		idBase
	}: {
		opcoes: ReadonlyArray<OpcaoSegmento<T>>;
		valor: T;
		rotuloGrupo: string;
		papel?: 'group' | 'radiogroup';
		/** Trava a escolha por um momento (ex.: enquanto uma foto é enviada). */
		desabilitado?: boolean;
		aoTrocar?: (v: T) => void;
		/** Base para gerar ids estáveis de `aria-controls`/`tabpanel` (modo `group`). */
		idBase?: string;
	} = $props();

	let trilhaEl: HTMLElement | undefined = $state();
	let botoes: Array<HTMLButtonElement | null> = [];
	let x = $state(0);
	let largura = $state(0);
	let pronto = $state(false);

	const temAtivo = $derived(opcoes.some((o) => o.valor === valor));

	function idSegmento(valor: T) {
		return idBase ? `${idBase}-seg-${String(valor)}` : undefined;
	}
	function idPainelSegmento(valor: T) {
		return idBase ? `${idBase}-painel-${String(valor)}` : undefined;
	}

	function medir() {
		const idx = opcoes.findIndex((o) => o.valor === valor);
		const btn = botoes[idx];
		if (!btn || !trilhaEl) {
			largura = 0;
			return;
		}
		x = btn.offsetLeft;
		largura = btn.offsetWidth;
		pronto = true;
	}

	onMount(() => {
		medir();
		if (!trilhaEl || typeof ResizeObserver === 'undefined') return;
		const obs = new ResizeObserver(medir);
		obs.observe(trilhaEl);
		return () => obs.disconnect();
	});

	$effect(() => {
		valor;
		opcoes.map((o) => String(o.valor) + o.rotulo).join('|');
		tick().then(medir);
	});

	function escolher(v: T) {
		if (valor === v) return;
		valor = v;
		aoTrocar?.(v);
	}

	/** No toque, o conteúdo entra do lado em que a opção está. Pelo teclado (`detail === 0`), na hora. */
	function tocar(e: MouseEvent, v: T, idx: number) {
		if (e.detail === 0 || !trilhaEl || v === valor) return escolher(v);
		const antes = opcoes.findIndex((o) => o.valor === valor);
		trocarDeLado(trilhaEl, idx > antes ? 1 : -1, () => escolher(v));
	}

	function teclar(e: KeyboardEvent, idx: number) {
		if (papel !== 'radiogroup') return;
		const passo =
			e.key === 'ArrowRight' || e.key === 'ArrowDown'
				? 1
				: e.key === 'ArrowLeft' || e.key === 'ArrowUp'
					? -1
					: 0;
		if (!passo) return;
		e.preventDefault();
		e.stopPropagation();
		const prox = (idx + passo + opcoes.length) % opcoes.length;
		escolher(opcoes[prox]!.valor);
		botoes[prox]?.focus();
	}
</script>

<div class="segmentos" role={papel} aria-label={rotuloGrupo} bind:this={trilhaEl}>
	{#if largura > 0}
		<span
			class="pilula-ativa"
			class:animar={pronto}
			aria-hidden="true"
			style="width: {largura}px; transform: translateX({x}px);"
		></span>
	{/if}
	{#each opcoes as o, idx (o.valor)}
		{@const ativo = valor === o.valor}
		{#if papel === 'radiogroup'}
			<button
				bind:this={botoes[idx]}
				type="button"
				role="radio"
				class="seg"
				class:ativo
				aria-checked={ativo}
				id={idSegmento(o.valor)}
				aria-controls={idPainelSegmento(o.valor)}
				data-segmento={String(o.valor)}
				tabindex={ativo || (!temAtivo && idx === 0) ? 0 : -1}
				disabled={desabilitado}
				onclick={() => escolher(o.valor)}
				onkeydown={(e) => teclar(e, idx)}
			>
				{o.rotulo}
			</button>
		{:else}
			<button
				bind:this={botoes[idx]}
				type="button"
				class="seg"
				class:ativo
				aria-pressed={ativo}
				id={idSegmento(o.valor)}
				aria-controls={idPainelSegmento(o.valor)}
				data-segmento={String(o.valor)}
				disabled={desabilitado}
				onclick={(e) => tocar(e, o.valor, idx)}
			>
				{o.rotulo}
			</button>
		{/if}
	{/each}
</div>

<style>
	.segmentos {
		position: relative;
		display: inline-flex;
		align-items: center;
		align-self: flex-start;
		gap: 2px;
		padding: 3px;
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		max-width: 100%;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.segmentos::-webkit-scrollbar {
		display: none;
	}

	.pilula-ativa {
		position: absolute;
		top: 3px;
		bottom: 3px;
		left: 0;
		border-radius: calc(var(--raio) - 3px);
		background: var(--cor-superficie);
		box-shadow: var(--sombra-1);
		pointer-events: none;
	}

	.pilula-ativa.animar {
		transition: transform 200ms var(--ease-saida);
	}

	.seg {
		position: relative;
		z-index: 1;
		flex: none;
		min-height: 38px;
		padding: 0 var(--esp-3);
		border: 0;
		border-radius: calc(var(--raio) - 3px);
		background: transparent;
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
		transition:
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	/* Alvo de toque expandido invisivelmente para manter ≥ 44px em telas touch. */
	.seg::before {
		content: '';
		position: absolute;
		inset: -3px 0;
	}

	.seg:active:not(:disabled) {
		transform: scale(0.96);
	}

	.seg:disabled {
		cursor: not-allowed;
		opacity: 0.55;
	}

	@media (hover: hover) and (pointer: fine) {
		.seg:hover:not(.ativo):not(:disabled) {
			color: var(--cor-texto);
		}
	}

	.seg.ativo {
		color: var(--cor-marca);
	}

	@media (prefers-reduced-motion: reduce) {
		.pilula-ativa.animar {
			transition: none;
		}
		.seg:active {
			transform: none;
		}
	}
</style>
