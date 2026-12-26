<script lang="ts" module>
	export type ItemAba<K extends string = string> = {
		valor: K;
		rotulo: string;
		contagem?: number;
	};
</script>

<script lang="ts" generics="T extends string">
	import { onMount, tick } from 'svelte';
	import { trocarDeLado } from './entrada-de-lado';

	let {
		itens,
		ativa = $bindable<T>(),
		rotuloLista,
		aoTrocar = undefined,
		idBase,
		cheia = false
	}: {
		itens: ReadonlyArray<ItemAba<T>>;
		ativa: T;
		rotuloLista: string;
		aoTrocar?: (valor: T) => void;
		/** Base para gerar ids estáveis de `aria-controls`/`tabpanel`. */
		idBase?: string;
		/** As abas dividem a largura toda, para caberem num celular estreito. */
		cheia?: boolean;
	} = $props();

	let listaEl: HTMLElement | undefined = $state();
	let botoes: Array<HTMLButtonElement | null> = [];
	let x = $state(0);
	let largura = $state(0);
	let pronto = $state(false);

	function medir() {
		const idx = itens.findIndex((i) => i.valor === ativa);
		const btn = botoes[idx];
		if (!btn || !listaEl) {
			largura = 0;
			return;
		}
		x = btn.offsetLeft;
		largura = btn.offsetWidth;
		pronto = true;
	}

	onMount(() => {
		medir();
		if (!listaEl || typeof ResizeObserver === 'undefined') return;
		const obs = new ResizeObserver(medir);
		obs.observe(listaEl);
		return () => obs.disconnect();
	});

	const temAtivo = $derived(itens.some((i) => i.valor === ativa));
	const idxAtivo = $derived(itens.findIndex((i) => i.valor === ativa));

	$effect(() => {
		// Reage à aba ativa e a mudanças nas contagens (que alteram a largura do rótulo).
		ativa;
		itens.map((i) => `${i.valor}:${i.rotulo}:${i.contagem ?? ''}`).join('|');
		tick().then(medir);
	});

	function idAba(valor: T) {
		return idBase ? `${idBase}-aba-${String(valor)}` : undefined;
	}
	function idPainel(valor: T) {
		return idBase ? `${idBase}-painel-${String(valor)}` : undefined;
	}

	function selecionar(valor: T) {
		if (ativa === valor) return;
		ativa = valor;
		aoTrocar?.(valor);
	}

	/** No toque, o conteúdo entra do lado em que a aba está. Pelo teclado (`detail === 0`), na hora. */
	function tocar(e: MouseEvent, valor: T, idx: number) {
		if (e.detail === 0 || !listaEl || valor === ativa) return selecionar(valor);
		trocarDeLado(listaEl, idx > idxAtivo ? 1 : -1, () => selecionar(valor));
	}

	function teclar(e: KeyboardEvent, idx: number) {
		let proximo = -1;
		if (e.key === 'ArrowRight') proximo = (idx + 1) % itens.length;
		else if (e.key === 'ArrowLeft') proximo = (idx - 1 + itens.length) % itens.length;
		else if (e.key === 'Home') proximo = 0;
		else if (e.key === 'End') proximo = itens.length - 1;
		if (proximo === -1) return;
		e.preventDefault();
		e.stopPropagation();
		const alvo = itens[proximo]!;
		selecionar(alvo.valor);
		botoes[proximo]?.focus();
	}
</script>

<div class="abas" class:cheia role="tablist" aria-label={rotuloLista} bind:this={listaEl}>
	{#each itens as item, idx (item.valor)}
		{@const selecionada = ativa === item.valor}
		<button
			bind:this={botoes[idx]}
			type="button"
			role="tab"
			id={idAba(item.valor)}
			class="aba"
			class:ativa={selecionada}
			aria-selected={selecionada}
			aria-controls={idPainel(item.valor)}
			data-aba={item.valor}
			tabindex={selecionada || (!temAtivo && idx === 0) ? 0 : -1}
			onclick={(e) => tocar(e, item.valor, idx)}
			onkeydown={(e) => teclar(e, idx)}
		>
			<span>
				{item.rotulo}{#if item.contagem !== undefined}&nbsp;<span class="contagem"
						>({item.contagem})</span
					>{/if}
			</span>
		</button>
	{/each}
	{#if largura > 0}
		<span
			class="indicador"
			class:animar={pronto}
			aria-hidden="true"
			style="transform: translateX({x}px) scaleX({largura});"
		></span>
	{/if}
</div>

<style>
	.abas {
		position: relative;
		display: flex;
		gap: var(--esp-1);
		border-bottom: 1px solid var(--cor-linha);
		overflow-x: auto;
		scrollbar-width: none;
	}

	.abas::-webkit-scrollbar {
		display: none;
	}

	.aba {
		position: relative;
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		background: transparent;
		border: 0;
		border-radius: var(--raio-sm) var(--raio-sm) 0 0;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		cursor: pointer;
		white-space: nowrap;
		transition:
			color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.cheia .aba {
		flex: 1 0 auto;
		padding: 0 var(--esp-1);
	}

	.aba:active {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.aba:hover {
			color: var(--cor-texto);
			background: var(--cor-superficie-2);
		}
	}

	.aba.ativa {
		color: var(--cor-marca);
	}

	.contagem {
		font-variant-numeric: tabular-nums;
		opacity: 0.82;
	}

	/* Barra de 1px escalada via transform: compositor-only, zero reflow. */
	.indicador {
		position: absolute;
		left: 0;
		bottom: 0;
		width: 1px;
		height: 2px;
		background: var(--cor-marca);
		transform-origin: left center;
		pointer-events: none;
	}

	.indicador.animar {
		transition: transform 220ms var(--ease-saida);
	}

	@media (prefers-reduced-motion: reduce) {
		.indicador.animar {
			transition: none;
		}
		.aba:active {
			transform: none;
		}
	}
</style>
