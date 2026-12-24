<script lang="ts">
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import { sessao } from '$lib/sessao.svelte';
	import Conversa from './Conversa.svelte';
	import { conversa } from './conversa.svelte';
	import { encontroDaRota, sugestoesDaTela } from './na-tela';
	import { painel } from './painel.svelte';

	/** O assistente por cima da tela atual: a mesma conversa da tela dele, sem sair de onde se está. */

	let desligado = $state(false);
	const caminho = $derived(page.url.pathname);
	const sugestoes = $derived(sugestoesDaTela(caminho, sessao.dados?.permissoes ?? []));

	// Abrir é a intenção de perguntar: o servidor já vai carregando o modelo.
	$effect(() => {
		if (painel.aberto) void conferir();
	});
	async function conferir() {
		try {
			const res = await api.get('/api/ia/status');
			if (res.ok) desligado = (await res.json()).iaAtiva === false;
		} catch {
			// Sem conexão: quem enviar uma pergunta recebe o aviso.
		}
	}

	let enviava = false;
	$effect(() => {
		if (enviava && !conversa.enviando) painel.avisarResposta();
		enviava = conversa.enviando;
	});
</script>

<Gaveta bind:aberta={painel.aberto} titulo="Assistente" variante="painel">
	{#snippet acoes()}
		{#if conversa.mensagens.length > 0}
			<button
				type="button"
				class="acao"
				aria-label="Nova conversa"
				title="Nova conversa"
				onclick={() => conversa.nova()}
			>
				<Icone nome="plus" tamanho={18} />
			</button>
		{/if}
		<a class="acao" href="/assistente" aria-label="Abrir em tela cheia" title="Abrir em tela cheia">
			<Icone nome="expandir" tamanho={18} />
		</a>
	{/snippet}

	{#if desligado}
		<Aviso tom="aviso">O assistente foi desligado pela liderança.</Aviso>
	{/if}
	<Conversa
		{sugestoes}
		podeConversar={!desligado}
		encontro={encontroDaRota(caminho) ?? undefined}
		embutida
	/>
</Gaveta>

<style>
	.acao {
		display: inline-grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		border: 0;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto-2);
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao);
	}

	@media (hover: hover) and (pointer: fine) {
		.acao:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}
</style>
