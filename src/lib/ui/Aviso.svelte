<script lang="ts">
	import type { Snippet } from 'svelte';

	type Tom = 'info' | 'sucesso' | 'aviso' | 'erro';

	let {
		tom = 'info',
		titulo = undefined,
		aoVivo = undefined,
		class: classeExtra = '',
		children,
		...resto
	}: {
		tom?: Tom;
		titulo?: string;
		/** Anuncia como região viva (padrão: ativo para erro/sucesso; opcional para avisos estáticos). */
		aoVivo?: boolean;
		class?: string;
		children: Snippet;
		[key: string]: unknown;
	} = $props();

	const papel = $derived(
		tom === 'erro'
			? 'alert'
			: aoVivo === false
				? undefined
				: aoVivo === true || tom === 'sucesso'
					? 'status'
					: undefined
	);

	const caminhos: Record<Tom, string> = {
		info: 'M10 6.2v.6M10 9v5',
		sucesso: 'M6 10.5l2.6 2.6L14 7.8',
		aviso: 'M10 6v5M10 13.4v.6',
		erro: 'M7 7l6 6M13 7l-6 6'
	};
</script>

<div class="caixa tom-{tom} {classeExtra}" role={papel} {...resto}>
	<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
		<circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" stroke-width="1.45" />
		<path
			d={caminhos[tom]}
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	</svg>

	<div class="corpo">
		{#if titulo}<strong>{titulo}</strong>{/if}
		<div>{@render children()}</div>
	</div>
</div>

<style>
	.caixa {
		display: flex;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		border: 1px solid;
		border-radius: var(--raio);
		font-size: var(--texto-sm);
		line-height: 1.5;
		opacity: 1;
		transform: translateY(0);
		transition:
			opacity var(--dur-entrada) var(--ease-saida),
			transform var(--dur-entrada) var(--ease-saida);

		@starting-style {
			opacity: 0;
			transform: translateY(4px);
		}
	}

	.caixa svg {
		flex: none;
		margin-top: 2px;
	}

	.corpo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		min-width: 0;
	}

	strong {
		font-weight: 700;
	}

	.tom-info {
		background: var(--cor-superficie-2);
		border-color: var(--cor-linha);
		color: var(--cor-texto-2);
	}

	.tom-sucesso {
		background: var(--cor-sucesso-suave);
		border-color: color-mix(in srgb, var(--cor-sucesso) 45%, transparent);
		color: var(--cor-sucesso);
	}

	.tom-aviso {
		background: var(--cor-aviso-suave);
		border-color: color-mix(in srgb, var(--cor-aviso) 45%, transparent);
		color: var(--cor-aviso);
	}

	.tom-erro {
		background: var(--cor-erro-suave);
		border-color: color-mix(in srgb, var(--cor-erro) 45%, transparent);
		color: var(--cor-erro);
	}

	@media (prefers-reduced-motion: reduce) {
		.caixa {
			transform: none;
			@starting-style {
				opacity: 0;
				transform: none;
			}
		}
	}
</style>
