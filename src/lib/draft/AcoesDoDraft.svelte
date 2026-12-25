<script lang="ts">
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import Icone from '$ui/Icone.svelte';
	import { enderecoDoApp } from '$lib/endereco';
	import { toasts } from '$lib/toasts.svelte';
	import { mensagemWhatsAppDraft } from '$shared/atributos';
	import { convitePara, linkDoDraft } from '$shared/draft';
	import { linkWhatsapp } from '$shared/whatsapp';
	import type { EstadoDoDraft } from './estado.svelte';
	import type { DraftSalvo } from './tipos';

	/**
	 * O que se faz com um Draft guardado. Todos: rever, mandar os times e abrir na mesa. Quem monta:
	 * apresentar, convidar para a revelação e remover.
	 */
	let {
		draft,
		estado,
		discretas = false,
		aoRevelar,
		aoAbrirNaMesa
	}: {
		draft: DraftSalvo;
		estado: EstadoDoDraft;
		/** Já há um botão principal logo acima. */
		discretas?: boolean;
		aoRevelar: (apresentar: boolean) => void;
		aoAbrirNaMesa: () => void;
	} = $props();

	let removendo = $state(false);
	let confirmar = $state(false);
	let erro = $state<string | undefined>(undefined);

	// Nome completo de todos, menores inclusive: decisão de 10/12/2026 (ADR 0003).
	const texto = $derived(mensagemWhatsAppDraft(draft.titulo, draft.times, draft.observacao));
	const convite = $derived(convitePara(draft.titulo, linkDoDraft(enderecoDoApp(), draft.id)));

	async function copiar() {
		try {
			await navigator.clipboard.writeText(texto);
			toasts.sucesso('Times copiados.');
		} catch {
			toasts.erro('Não foi possível copiar. Use o botão do WhatsApp.');
		}
	}

	async function remover() {
		removendo = true;
		const resposta = await estado.remover(draft.id);
		removendo = false;
		if (!resposta.ok) {
			erro = resposta.erro;
			return;
		}
		confirmar = false;
		toasts.sucesso('Draft removido.');
	}
</script>

<div class="acoes">
	{#if estado.podeSalvar}
		<Botao
			variante={discretas ? 'secundario' : 'primario'}
			href={linkWhatsapp(convite)}
			target="_blank"
			rel="noopener noreferrer"
		>
			Convidar para a revelação
		</Botao>
		<Botao variante="secundario" onclick={() => aoRevelar(true)}>Apresentar</Botao>
	{:else}
		<Botao variante="secundario" onclick={() => aoRevelar(false)}>Rever a revelação</Botao>
	{/if}
	<details>
		<summary>Mais opções <Icone nome="chevron_direita" tamanho={16} /></summary>
		<div class="mais">
			{#if estado.podeSalvar}
				<Botao variante="texto" onclick={() => aoRevelar(false)}>Rever a revelação</Botao>
			{/if}
			<Botao variante="texto" href={linkWhatsapp(texto)} target="_blank" rel="noopener noreferrer">
				Mandar os times no WhatsApp
			</Botao>
			<Botao variante="texto" onclick={copiar}>Copiar os times</Botao>
			<Botao variante="texto" onclick={aoAbrirNaMesa}>Abrir na mesa</Botao>
			{#if estado.podeSalvar}
				<Botao
					variante="destrutivo"
					onclick={() => {
						erro = undefined;
						confirmar = true;
					}}
				>
					Remover
				</Botao>
			{/if}
		</div>
	</details>
</div>

<Confirmacao
	bind:aberta={confirmar}
	titulo="Remover este Draft?"
	rotuloConfirmar="Remover"
	tom="perigo"
	carregando={removendo}
	{erro}
	aoConfirmar={remover}
>
	<p>“{draft.titulo}” some para toda a equipe, e o link do convite deixa de abrir os times.</p>
</Confirmacao>

<style>
	.acoes {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--esp-2);
	}

	details {
		flex: 1 1 auto;
	}

	summary {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		gap: 4px;
		padding-inline: var(--esp-3);
		color: var(--cor-texto-2);
		font-weight: 600;
		cursor: pointer;
	}

	summary :global(svg) {
		transition: transform var(--dur-rapida) var(--ease-saida);
	}

	details[open] summary :global(svg) {
		transform: rotate(90deg);
	}

	.mais {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-1) var(--esp-2);
		padding-top: var(--esp-1);
	}
</style>
