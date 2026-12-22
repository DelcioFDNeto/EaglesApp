<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { linkDoEvento } from '$lib/endereco';
	import { toasts } from '$lib/toasts.svelte';
	import {
		alcanceDoAviso,
		recadoDaMudanca,
		type MudancaDoEncontro
	} from '$shared/recados-do-encontro';
	import { linkWhatsapp } from '$shared/whatsapp';

	let { mudanca, aoFechar }: { mudanca: MudancaDoEncontro; aoFechar: () => void } = $props();

	let titulo = $state<HTMLHeadingElement>();
	// A mudança foi feita mais abaixo, ou em outra tela: o foco traz a pessoa até aqui.
	onMount(() => titulo?.focus());

	const recado = $derived(recadoDaMudanca(mudanca, linkDoEvento(mudanca.eventoId)));

	async function copiar() {
		try {
			await navigator.clipboard.writeText(recado);
			toasts.sucesso('Recado copiado.');
		} catch {
			toasts.erro('Não foi possível copiar o recado.');
		}
	}
</script>

<section aria-labelledby="titulo-avise">
	<div class="cabecalho">
		<h2 id="titulo-avise" tabindex="-1" bind:this={titulo}>Avise o grupo</h2>
		<button type="button" aria-label="Fechar" onclick={aoFechar}>
			<Icone nome="fechar" tamanho={18} />
		</button>
	</div>
	<p>{alcanceDoAviso(mudanca)} O recado para o grupo está pronto:</p>
	<p class="recado">{recado}</p>
	<div class="acoes">
		<Botao href={linkWhatsapp(recado)} target="_blank" rel="noopener noreferrer">
			Enviar no WhatsApp
		</Botao>
		<Botao variante="secundario" onclick={copiar} aria-label="Copiar recado">Copiar</Botao>
	</div>
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-lg);
	}

	.cabecalho {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	button {
		display: grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		/* A área de toque é maior que o desenho: o "x" fica alinhado à borda do texto. */
		margin: calc(var(--esp-3) * -1);
		margin-left: 0;
		background: none;
		border: 0;
		border-radius: var(--raio);
		color: var(--cor-texto-2);
		cursor: pointer;
	}

	p {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.recado {
		padding: var(--esp-3);
		background: var(--cor-superficie-2);
		border-radius: var(--raio);
		color: var(--cor-texto);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}
</style>
