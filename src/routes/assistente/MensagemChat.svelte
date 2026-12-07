<script lang="ts">
	import type { MensagemTela } from '$lib/assistente/historico';

	let { mensagem }: { mensagem: MensagemTela } = $props();
</script>

{#if mensagem.papel === 'pessoa'}
	<li class="balao pessoa"><p>{mensagem.texto}</p></li>
{:else if mensagem.papel === 'erro'}
	<li class="falha">{mensagem.texto}</li>
{:else}
	<li class="balao assistente">
		<p>{mensagem.texto}</p>
		{#if mensagem.tipo === 'resposta' && mensagem.aviso}
			<p class="aviso">{mensagem.aviso}</p>
		{/if}
	</li>
{/if}

<style>
	.balao {
		max-width: min(36rem, 88%);
		padding: var(--esp-3) var(--esp-4);
		border-radius: var(--raio-lg);
		line-height: 1.55;
	}
	.balao p {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.pessoa {
		align-self: flex-end;
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		border-bottom-right-radius: var(--raio-sm);
	}
	.assistente {
		align-self: flex-start;
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-bottom-left-radius: var(--raio-sm);
		box-shadow: inset 3px 0 0 var(--mod-assistente);
	}
	.balao .aviso {
		margin-top: var(--esp-2);
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}
	.falha {
		align-self: center;
		max-width: 100%;
		padding: var(--esp-2) var(--esp-3);
		border-radius: var(--raio);
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
		font-size: var(--texto-sm);
		text-align: center;
	}
</style>
