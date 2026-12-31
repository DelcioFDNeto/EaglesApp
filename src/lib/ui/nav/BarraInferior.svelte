<script lang="ts">
	import Icone from '../Icone.svelte';
	import { contagemPendente, estaAtivo, type ItemNav, type Pendencias } from '$lib/navegacao';

	/**
	 * Barra inferior do celular: até 4 atalhos e "Menu" (a grade de módulos).
	 *
	 * Uma pílula desliza por baixo do ícone ativo e assume o tom do módulo.
	 * Como as abas têm a mesma largura, a posição é só `translateX(i * 100%)`:
	 * nada a medir, nada de JavaScript por frame.
	 */
	let {
		itens,
		caminho,
		menuAtivo,
		menuAberto,
		pendencias = null,
		aoMenu
	}: {
		itens: ItemNav[];
		caminho: string;
		/** O "Menu" conta como ativo (gaveta aberta ou tela fora da barra). */
		menuAtivo: boolean;
		menuAberto: boolean;
		pendencias?: Pendencias | null;
		aoMenu: (e: MouseEvent) => void;
	} = $props();

	const total = $derived(itens.length + 1);
	const indiceAtivo = $derived.by(() => {
		if (menuAtivo) return itens.length;
		return itens.findIndex((i) => estaAtivo(caminho, i.href));
	});
	const tomAtivo = $derived(
		indiceAtivo >= 0 && indiceAtivo < itens.length ? itens[indiceAtivo]!.tom : 'neutro'
	);
</script>

<nav class="barra-inferior vt-barra" aria-label="Atalhos" style:--n={total}>
	<span
		class="pilula"
		class:visivel={indiceAtivo >= 0}
		aria-hidden="true"
		style:--i={Math.max(indiceAtivo, 0)}
		style:--mod="var(--mod-{tomAtivo})"
	>
		<span class="forma"></span>
	</span>

	{#each itens as item (item.href)}
		{@const ativo = estaAtivo(caminho, item.href) && !menuAtivo}
		{@const pendentes = contagemPendente(item.href, pendencias)}
		<a
			href={item.href}
			class="aba"
			aria-current={ativo ? 'page' : undefined}
			style:--mod="var(--mod-{item.tom})"
		>
			<span class="aba-icone">
				<Icone nome={item.icone} tamanho={21} />
				{#if pendentes > 0}
					<span class="ponto" aria-hidden="true">{pendentes > 9 ? '9+' : pendentes}</span>
				{/if}
			</span>
			<span class="aba-rotulo">
				{item.rotuloCurto}{#if pendentes > 0}<span class="visualmente-oculto"
						>, {pendentes} {pendentes === 1 ? 'pendente' : 'pendentes'}</span
					>{/if}
			</span>
		</a>
	{/each}

	<a
		href="/menu"
		class="aba"
		aria-current={menuAtivo && !menuAberto ? 'page' : undefined}
		aria-expanded={menuAberto}
		aria-haspopup="dialog"
		onclick={aoMenu}
		onkeydown={(e) => {
			if (e.key === ' ') {
				e.preventDefault();
				aoMenu(e as unknown as MouseEvent);
			}
		}}
		style:--mod="var(--mod-neutro)"
	>
		<span class="aba-icone"><Icone nome="grade" tamanho={21} /></span>
		<span class="aba-rotulo">Menu</span>
	</a>
</nav>

<style>
	.barra-inferior {
		--pad-esq: calc(var(--esp-1) + env(safe-area-inset-left, 0px));
		--pad-dir: calc(var(--esp-1) + env(safe-area-inset-right, 0px));
		position: fixed;
		inset: auto var(--tour-lado, 0px) 0 0;
		z-index: 20;
		display: flex;
		height: calc(var(--altura-barra, 64px) + env(safe-area-inset-bottom, 0px));
		padding: 0 var(--pad-dir) env(safe-area-inset-bottom, 0px) var(--pad-esq);
		background: var(--cor-superficie);
		border-top: 1px solid var(--cor-linha-sutil);
	}

	@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.barra-inferior {
			background: color-mix(in srgb, var(--cor-superficie) 90%, transparent);
			-webkit-backdrop-filter: blur(14px) saturate(1.15);
			backdrop-filter: blur(14px) saturate(1.15);
		}
	}

	/* Trilho da pílula: uma "casa" do tamanho de uma aba, deslocada aba a aba. */
	.pilula {
		position: absolute;
		top: 7px;
		left: var(--pad-esq);
		width: calc((100% - var(--pad-esq) - var(--pad-dir)) / var(--n));
		height: 32px;
		display: grid;
		place-items: center;
		pointer-events: none;
		opacity: 0;
		transform: translateX(calc(var(--i) * 100%));
		transition:
			transform var(--dur-indicador) var(--ease-movimento),
			opacity var(--dur-rapida) var(--ease-saida);
	}

	.pilula.visivel {
		opacity: 1;
	}

	.forma {
		width: 56px;
		height: 32px;
		border-radius: var(--raio-cheio);
		background: color-mix(in srgb, var(--mod) calc(var(--mod-mistura) + 4%), var(--cor-superficie));
		transition: background-color var(--dur-indicador) ease;
	}

	.aba {
		position: relative;
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
		padding-top: 7px;
		gap: 3px;
		color: var(--cor-texto-2);
		text-decoration: none;
		transition: color var(--transicao);
	}

	.aba-icone {
		position: relative;
		display: grid;
		place-items: center;
		width: 56px;
		height: 32px;
		transition: transform var(--dur-toque) var(--ease-saida);
	}

	.aba-rotulo {
		font-size: var(--texto-xs);
		font-weight: 600;
		line-height: 1.2;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
	}

	.aba[aria-current='page'] {
		color: var(--cor-texto);
	}

	.aba[aria-current='page'] .aba-icone {
		color: var(--mod);
	}

	.aba[aria-current='page'] .aba-rotulo {
		font-weight: 800;
	}

	.aba:active .aba-icone {
		transform: scale(0.9);
	}

	.ponto {
		position: absolute;
		top: -2px;
		right: 8px;
		min-width: 17px;
		height: 17px;
		padding: 0 4px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--raio-cheio);
		border: 2px solid var(--cor-superficie);
		background: var(--mod);
		color: var(--mod-sobre);
		font-size: 0.625rem;
		font-weight: 800;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	@media (min-width: 960px) {
		.barra-inferior {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.pilula {
			transition:
				opacity 140ms ease,
				transform 0ms;
		}
		.aba:active .aba-icone {
			transform: none;
		}
	}
</style>
