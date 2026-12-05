<!--
	A data em bloco do ingresso (QUA / 09 / DEZ). Decorativa: a data por extenso
	continua no texto do cartão, para o leitor de tela.

	A cor (do tipo do evento) fica na faixa, no fundo e na borda; o texto usa as
	cores de texto do tema, porque a cor do tipo é livre e pode ser clara demais
	para letras.
-->
<script lang="ts">
	import { partesDaData } from './bloco-data';

	let {
		iso,
		cor = undefined,
		compacto = false
	}: { iso: string; cor?: string; compacto?: boolean } = $props();

	const partes = $derived(partesDaData(iso));
</script>

{#if partes}
	<span class="bloco-data" class:compacto style:--bloco-cor={cor} aria-hidden="true">
		<span class="dia-da-semana">{partes.semana}</span>
		<span class="dia">{partes.dia}</span>
		<span class="mes">{partes.mes}</span>
	</span>
{/if}

<style>
	.bloco-data {
		--tom: var(--bloco-cor, var(--cor-marca));
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 52px;
		padding: 5px 0 6px;
		border: 1px solid color-mix(in srgb, var(--tom) 30%, var(--cor-linha));
		border-top: 3px solid var(--tom);
		border-radius: var(--raio);
		background: color-mix(in srgb, var(--tom) 9%, var(--cor-superficie));
		line-height: 1;
		text-align: center;
	}

	.dia-da-semana,
	.mes {
		font-size: 0.625rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		color: var(--cor-texto-2);
	}

	.dia {
		margin: 3px 0 2px;
		font-family: var(--fonte-titulo);
		font-size: var(--texto-xl);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.02em;
		color: var(--cor-texto);
	}

	.compacto {
		width: 42px;
		padding: 4px 0 5px;
	}

	.compacto .dia {
		font-size: var(--texto-lg);
	}
</style>
