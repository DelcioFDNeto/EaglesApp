<!-- Um emblema de perto: o desenho grande, como se ganha e, em quem já tem, quando veio e por quê. -->
<script lang="ts">
	import type { Emblema as Dados, EmblemaGanho } from '$shared/emblemas';
	import Emblema from './Emblema.svelte';

	let { emblema, apagado = false }: { emblema: Dados | EmblemaGanho; apagado?: boolean } = $props();

	const dia = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' });
	const ganho = $derived('daLideranca' in emblema ? emblema : null);
	const quando = $derived.by(() => {
		if (!ganho) return null;
		const em = ganho.em ? ` em ${dia.format(new Date(ganho.em))}` : '';
		if (ganho.daLideranca) return `Entregue pela liderança${em}.`;
		return em ? `Ganho${em}.` : null;
	});
</script>

<div>
	<Emblema {emblema} tamanho={120} {apagado} />
	<p>{emblema.descricao}</p>
	{#if ganho?.motivo}<blockquote>{ganho.motivo}</blockquote>{/if}
	{#if quando}<p class="quando">{quando}</p>{/if}
</div>

<style>
	div {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-2);
		color: var(--cor-texto-2);
		text-align: center;
	}

	p,
	blockquote {
		max-width: 40ch;
		margin: 0;
		text-wrap: pretty;
		overflow-wrap: anywhere;
	}

	p:first-of-type {
		margin-top: var(--esp-2);
		color: var(--cor-texto);
	}

	blockquote {
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto);
	}

	.quando {
		font-size: var(--texto-sm);
	}
</style>
