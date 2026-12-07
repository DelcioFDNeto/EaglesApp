<script lang="ts" module>
	export type Atalho = 'aviso' | 'ata' | 'analises' | 'sugestoes';
</script>

<script lang="ts">
	/**
	 * As funções de sempre do Assistente, numa fileira acima do campo de
	 * mensagem. Cada uma aparece só com a permissão de hoje.
	 */
	let {
		permissoes,
		onabrir
	}: {
		permissoes: { basico: boolean; analitico: boolean; financeiro: boolean };
		onabrir: (a: Atalho) => void;
	} = $props();

	const itens = $derived<Array<{ valor: Atalho; rotulo: string }>>([
		...(permissoes.basico
			? [
					{ valor: 'aviso' as const, rotulo: 'Redigir aviso' },
					{ valor: 'ata' as const, rotulo: 'Resumir ata' }
				]
			: []),
		...(permissoes.analitico || permissoes.financeiro
			? [
					{ valor: 'analises' as const, rotulo: 'Análises' },
					{ valor: 'sugestoes' as const, rotulo: 'Sugestões pendentes' }
				]
			: [])
	]);
</script>

{#if itens.length > 0}
	<div class="atalhos" role="group" aria-label="Atalhos">
		{#each itens as item (item.valor)}
			<button type="button" class="atalho" onclick={() => onabrir(item.valor)}>
				{item.rotulo}
			</button>
		{/each}
	</div>
{/if}

<style>
	.atalhos {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}
	.atalho {
		min-height: var(--toque-min);
		padding: var(--esp-1) var(--esp-3);
		border-radius: var(--raio);
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		transition: border-color var(--dur-rapida) var(--ease-movimento);
	}
	.atalho:hover {
		border-color: var(--mod-assistente);
	}
	.atalho:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
</style>
