<!--
	O [+] do financeiro: fica em todas as telas do módulo e abre a folha de lançamento.
	As telas abrem a folha já preenchida por `abrir(...)` (com `bind:this`).
	Quem não lança nem pede reembolso não vê nada.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import Icone from '$ui/Icone.svelte';
	import type { PermissoesFinanceiro } from '$shared/financeiro/tipos';
	import FolhaLancamento from './FolhaLancamento.svelte';
	import { buscarPermissoes } from './cliente';
	import type { EstadoFolha } from './formulario';

	let { aoSalvar = undefined }: { aoSalvar?: (r: { mensagem: string }) => void } = $props();

	let permissoes = $state<PermissoesFinanceiro | null>(null);
	let aberta = $state(false);
	let inicial = $state<Partial<EstadoFolha> | undefined>(undefined);

	const disponivel = $derived(
		permissoes !== null && (permissoes.podeLancar || permissoes.podePedir)
	);
	const rotulo = $derived(
		permissoes && !permissoes.podeLancar ? 'Pedir reembolso' : 'Novo lançamento'
	);

	onMount(() => {
		buscarPermissoes()
			.then((p) => (permissoes = p))
			.catch(() => {
				// Sem acesso ao financeiro: sem botão.
			});
	});

	/** Abre a folha; `inicial` preenche o que a tela já sabe (pessoa, evento, tipo...). */
	export function abrir(preenchido?: Partial<EstadoFolha>): void {
		if (!disponivel) return;
		inicial = preenchido;
		aberta = true;
	}
</script>

{#if permissoes && disponivel}
	<button type="button" class="lancar" data-no-canto aria-label={rotulo} onclick={() => abrir()}>
		<Icone nome="plus" tamanho={26} />
	</button>
	<FolhaLancamento bind:aberta {permissoes} {inicial} {aoSalvar} />
{/if}

<style>
	.lancar {
		position: fixed;
		right: calc(var(--esp-4) + env(safe-area-inset-right, 0px) + var(--tour-lado, 0px));
		bottom: calc(var(--altura-barra, 64px) + env(safe-area-inset-bottom, 0px) + var(--esp-4));
		z-index: 25;
		display: inline-grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border: 0;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		box-shadow: var(--sombra-3);
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.lancar:active {
		transform: scale(0.94);
	}

	@media (hover: hover) and (pointer: fine) {
		.lancar:hover {
			background: var(--cor-marca-hover);
		}
	}

	.lancar:focus-visible {
		outline: 3px solid color-mix(in srgb, var(--cor-foco) 45%, transparent);
		outline-offset: 2px;
	}

	@media (min-width: 960px) {
		.lancar {
			right: var(--esp-6);
			/* No tour, sobe para não ficar embaixo dos controles dele. */
			bottom: calc(var(--esp-6) + var(--tour-rodape, 0px));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.lancar:active {
			transform: none;
		}
	}
</style>
