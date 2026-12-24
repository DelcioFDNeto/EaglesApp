<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import RespostaDaEscala from '$lib/eventos/RespostaDaEscala.svelte';
	import { BOTAO_DA_ACAO } from '$shared/acoes-ia';
	import { faltaNaAcao } from './acao';
	import AsaInteiro, { prepararJoinha } from './AsaInteiro.svelte';
	import CamposDaAcao from './CamposDaAcao.svelte';
	import { conversa } from './estado-conversa.svelte';
	import type { MensagemAcao } from './historico';

	/** O que o Asa preencheu, para a pessoa conferir, corrigir e gravar. */
	let { mensagem }: { mensagem: MensagemAcao } = $props();

	const gravando = $derived(mensagem.situacao === 'gravando');
	const botao = $derived(BOTAO_DA_ACAO[mensagem.acao.tipo]);
	let raiz = $state<HTMLElement>();
	let pronto = $state(true);
	let tentou = $state(false);
	const falta = $derived(tentou ? faltaNaAcao(mensagem.acao) : null);
	const erro = $derived(falta?.texto ?? mensagem.erro);

	onMount(() => {
		if (mensagem.situacao === 'aberta') prepararJoinha();
	});

	async function gravar() {
		tentou = true;
		await tick();
		if (falta) {
			// Nas pílulas, o que recebe o foco é a escolhida, ou a primeira.
			const campo = raiz?.querySelector(`[data-campo="${falta.campo}"]`);
			campo?.querySelector<HTMLElement>('input, select, button:not([tabindex="-1"])')?.focus();
			return;
		}
		await conversa.gravar(mensagem.id);
		await devolverFoco();
	}

	function dispensar() {
		conversa.dispensar(mensagem.id);
		void devolverFoco();
	}

	/** O botão tocado saiu da tela: o foco vai para o texto que entrou no lugar do cartão. */
	async function devolverFoco() {
		await tick();
		if (document.activeElement && document.activeElement !== document.body) return;
		raiz?.querySelector<HTMLElement>('p[tabindex]')?.focus();
	}
</script>

<div class="cartao" bind:this={raiz}>
	{#if mensagem.situacao === 'feita'}
		<div class="feito">
			<p tabindex="-1">{mensagem.texto}</p>
			<!-- `tentou`: foi nesta tela, agora. Quem volta à conversa depois não vê o braço subir de novo. -->
			<div class="figura"><AsaInteiro gesto="joinha" parado={!tentou} /></div>
		</div>
		{#each mensagem.funcoes ?? [] as funcao (funcao.escalaId)}
			<RespostaDaEscala {funcao} aoResponder={(f) => conversa.respondeuFuncao(mensagem.id, f)} />
		{/each}
		{#if mensagem.atalhos?.length}
			<div class="botoes">
				{#each mensagem.atalhos as a (a.href)}
					<Botao variante="secundario" tamanho="compacto" href={a.href}>{a.rotulo}</Botao>
				{/each}
			</div>
		{/if}
	{:else if mensagem.situacao === 'dispensada'}
		<p tabindex="-1">{mensagem.texto}</p>
	{:else}
		<p>{mensagem.texto}</p>
		{#if mensagem.aviso}<p class="aviso">{mensagem.aviso}</p>{/if}

		<!--
			Não é um <form>: "Enter" no teclado do celular gravaria antes de a pessoa conferir o resto.
			Quem usa leitor de tela ouve o texto acima, não a lista inteira de campos.
		-->
		<div class="pedido" role="group" aria-label={botao} aria-live="off">
			<fieldset disabled={gravando}>
				<CamposDaAcao acao={mensagem.acao} bind:pronto />
			</fieldset>
			{#if erro}<p class="erro" role="alert">{erro}</p>{/if}
			<div class="botoes">
				<Botao carregando={gravando} desabilitado={!pronto} onclick={gravar}>{botao}</Botao>
				<Botao variante="texto" desabilitado={gravando} onclick={dispensar}>Agora não</Botao>
			</div>
		</div>
	{/if}
</div>

<style>
	.cartao,
	.pedido {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	p:focus {
		outline: none;
	}
	.aviso {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}
	.erro {
		font-size: var(--texto-sm);
		font-weight: 500;
		color: var(--cor-erro);
	}
	.botoes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}
	/* Ele olha para o texto. */
	.feito {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
	}
	.feito p {
		flex: 1;
		min-width: 0;
	}
	.figura {
		flex: none;
		width: 80px;
	}
</style>
