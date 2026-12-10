<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icone, { type NomeIcone } from './Icone.svelte';

	/**
	 * Selo de status unificado (pessoas, eventos, mandatos, financeiro, tarefas).
	 * Comunica sempre por texto + contraste semântico (WCAG 2.1 AA).
	 */
	export type TomBadge = 'neutro' | 'marca' | 'sucesso' | 'aviso' | 'erro' | 'perigo' | 'info';

	let {
		texto = undefined,
		tom = 'neutro',
		tamanho = 'padrao',
		ponto = false,
		icone = undefined,
		cor = null,
		class: classe = '',
		children = undefined
	}: {
		texto?: string;
		tom?: TomBadge;
		tamanho?: 'padrao' | 'compacto';
		ponto?: boolean;
		icone?: NomeIcone;
		/** Cor personalizada (ex.: cor do tipo de evento), aplicada via color-mix. */
		cor?: string | null;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<span
	class={`badge-status tom-${tom} tam-${tamanho} ${classe}`.trim()}
	class:personalizada={Boolean(cor)}
	style:--cor-badge={cor || undefined}
>
	{#if icone}
		<Icone nome={icone} tamanho={tamanho === 'compacto' ? 11 : 12} />
	{:else if ponto}
		<span class="ponto" aria-hidden="true"></span>
	{/if}
	<span class="texto">
		{#if texto !== undefined}
			{texto}
		{:else if children}
			{@render children()}
		{/if}
	</span>
</span>

<style>
	.badge-status {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		flex: none;
		max-width: 100%;
		border-radius: var(--raio-cheio);
		font-weight: 700;
		line-height: 1.25;
		white-space: nowrap;
	}

	.tam-padrao {
		padding: 3px 10px;
		font-size: var(--texto-xs);
	}

	.tam-compacto {
		padding: 2px 8px;
		font-size: 0.7rem;
	}

	.ponto {
		width: 6px;
		height: 6px;
		border-radius: var(--raio-cheio);
		background: currentColor;
		flex: none;
	}

	.texto {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.tom-neutro {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.tom-marca {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.tom-sucesso {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.tom-aviso {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
	}

	.tom-erro {
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
	}

	.tom-perigo {
		background: var(--cor-perigo-suave);
		color: var(--cor-perigo);
	}

	.tom-info {
		background: color-mix(in srgb, var(--mod-comunicacao) 14%, transparent);
		color: var(--mod-comunicacao);
	}

	.personalizada {
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-badge);
		box-shadow: inset 0 0 0 1px var(--cor-badge);
	}
</style>
