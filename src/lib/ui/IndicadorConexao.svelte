<script lang="ts">
	import { onMount } from 'svelte';
	import { aoMudarConexao, estaOnline, sincronizarEspecialidades } from '$lib/cache/sync';

	let online = $state(estaOnline());
	let sincronizando = $state(false);

	onMount(() => {
		const remover = aoMudarConexao((ehOnline) => {
			online = ehOnline;
		});

		const aoVoltarOnline = async () => {
			sincronizando = true;
			try {
				await sincronizarEspecialidades();
			} finally {
				sincronizando = false;
			}
		};

		window.addEventListener('online', aoVoltarOnline);
		return () => {
			remover();
			window.removeEventListener('online', aoVoltarOnline);
		};
	});
</script>

{#if !online}
	<div class="conexao offline" role="status" aria-live="polite">
		<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
			<path
				d="M2.2 2.2l11.6 11.6M4.8 8.7a4.6 4.6 0 0 1 2.7-1.2M10.5 7.9c.6.3 1.1.7 1.5 1.2M2.5 6.3a8.2 8.2 0 0 1 3-1.6M9.6 4.5a8.2 8.2 0 0 1 3.9 1.8"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
				stroke-linecap="round"
			/>
			<circle cx="8" cy="12" r="1" fill="currentColor" />
		</svg>
		<span>Você está offline. Os dados salvos no aparelho seguem disponíveis.</span>
		<button type="button" class="recarregar" onclick={() => window.location.reload()}>
			Atualizar
		</button>
	</div>
{:else if sincronizando}
	<div class="conexao sincronizando" role="status" aria-live="polite">
		<span class="giro-mini" aria-hidden="true"></span>
		<span>Sincronizando dados em segundo plano…</span>
	</div>
{/if}

<style>
	.conexao {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
		padding: calc(var(--esp-2) + env(safe-area-inset-top, 0px))
			calc(var(--esp-3) + env(safe-area-inset-right, 0px)) var(--esp-2)
			calc(var(--esp-3) + env(safe-area-inset-left, 0px));
		font-size: var(--texto-sm);
		font-weight: 600;
		text-align: center;
		width: 100%;
		opacity: 1;
		transform: translateY(0);
		transition:
			opacity var(--dur-entrada) var(--ease-saida),
			transform var(--dur-entrada) var(--ease-saida);

		@starting-style {
			opacity: 0;
			transform: translateY(-6px);
		}
	}

	.offline {
		background: var(--cor-aviso-suave);
		color: var(--cor-aviso);
		border-bottom: 1px solid color-mix(in srgb, var(--cor-aviso) 35%, transparent);
	}

	.sincronizando {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		border-bottom: 1px solid var(--cor-marca-borda);
	}

	.recarregar {
		padding: 2px 10px;
		min-height: 30px;
		border-radius: var(--raio-cheio);
		border: 1px solid currentColor;
		background: transparent;
		color: inherit;
		font-size: var(--texto-xs);
		font-weight: 700;
		cursor: pointer;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			opacity var(--transicao);
	}

	.recarregar:active {
		transform: scale(0.96);
	}

	.giro-mini {
		width: 13px;
		height: 13px;
		flex: none;
		border: 2px solid currentColor;
		border-top-color: transparent;
		border-radius: 50%;
		animation: girar-conn 650ms linear infinite;
	}

	@keyframes girar-conn {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.conexao {
			transform: none;
			@starting-style {
				opacity: 0;
				transform: none;
			}
		}
		.giro-mini {
			animation: none;
		}
	}
</style>
