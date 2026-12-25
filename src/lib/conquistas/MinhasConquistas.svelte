<!-- As conquistas da pessoa, enquanto a API publicada ainda é a de antes dos emblemas. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { ARTE } from '$ui/arte';
	import type { ChaveConquista, ConquistaGuardada } from '$shared/conquistas';
	import { emblemas } from '$lib/emblemas/estado.svelte';
	import { doAparelho, guardarNoServidor, juntar } from './guardadas';
	import { CONQUISTAS } from './regras';

	let { pessoaId, guardadas }: { pessoaId: string; guardadas: ConquistaGuardada[] } = $props();

	/** O texto do aviso é do momento; este serve para ler meses depois. */
	const FEITO: Record<ChaveConquista, string> = {
		'primeiros-passos': 'Você preparou o app para a equipe.',
		chegada: 'Você completou os primeiros passos no app.',
		presenca: 'Você confirmou presença pelo app pela primeira vez.',
		'ficha-draft': 'Você preencheu altura, peso, lado dominante e camiseta.'
	};
	const dia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });

	const { todas, faltam } = $derived.by(() => {
		// A que sai nesta mesma tela, ao completar a ficha, entra na lista na hora.
		void emblemas.novidade;
		return juntar(guardadas, doAparelho(localStorage, pessoaId));
	});

	onMount(() => {
		if (faltam.length > 0) guardarNoServidor(faltam);
	});
</script>

{#if todas.length > 0}
	<section aria-labelledby="titulo-conquistas">
		<div class="cabecalho">
			<div>
				<h2 id="titulo-conquistas">Conquistas</h2>
				<p class="sub">Só você vê esta lista.</p>
			</div>
			<img src={ARTE.estrela.src} alt="" width="59" height="56" loading="lazy" decoding="async" />
		</div>
		<ul>
			{#each todas as { chave, em } (chave)}
				<li>
					<strong>{CONQUISTAS[chave].titulo}</strong>
					{#if em}
						<time datetime={em}>{dia.format(new Date(em))}</time>
					{/if}
					<span>{FEITO[chave]}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.cabecalho {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.cabecalho div {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	ul {
		list-style: none;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
	}

	li {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: baseline;
		gap: 2px var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
	}

	li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	strong {
		font-size: var(--texto-sm);
		font-weight: 700;
	}

	time,
	li span {
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
	}

	li span {
		grid-column: 1 / -1;
		text-wrap: pretty;
	}
</style>
