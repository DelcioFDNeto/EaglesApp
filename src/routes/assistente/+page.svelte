<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import Conversa from '$lib/assistente/Conversa.svelte';
	import { conversa } from '$lib/assistente/estado-conversa.svelte';
	import { novoId } from '$lib/assistente/historico';
	import RostoDoAsa from '$lib/assistente/RostoDoAsa.svelte';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import Atalhos, { type Atalho } from './Atalhos.svelte';
	import ConfigurarIa from './ConfigurarIa.svelte';
	import FolhaAnalises from './FolhaAnalises.svelte';
	import FolhaAta from './FolhaAta.svelte';
	import FolhaAviso from './FolhaAviso.svelte';

	/**
	 * Assistente: um chat especialista no app e na Bíblia, que também conhece
	 * os dados da equipe que a pessoa vê nas telas (desenho em
	 * docs/superpowers/specs/2026-12-07-chat-ia-design.md).
	 */

	interface PermissoesIa {
		basico: boolean;
		analitico: boolean;
		financeiro: boolean;
		podeAplicarGrupos: boolean;
	}

	let carregando = $state(true);
	let erro = $state<string | undefined>(undefined);
	let semPermissao = $state(false);
	let iaAtiva = $state(false);
	let ehMaster = $state(false);
	let provedorIa = $state<{
		provedor: string;
		rotulo: string;
		modelo: string;
		ativo: boolean;
	} | null>(null);
	let permissoesIa = $state<PermissoesIa>({
		basico: false,
		analitico: false,
		financeiro: false,
		podeAplicarGrupos: false
	});
	let configurar = $state(false);
	let abriuPeloLink = false;
	let folhaAviso = $state(false);
	let folhaAta = $state(false);
	let folhaAnalises = $state(false);

	const podeConversar = $derived(iaAtiva && permissoesIa.basico);
	const sugestoes = $derived([
		'Quais são os próximos eventos?',
		'Confirmar minha presença',
		'Tenho alguma tarefa pendente?',
		...(provedorIa?.ativo ? ['O que a Bíblia diz sobre ansiedade?'] : []),
		...(permissoesIa.analitico ? ['Quem está sumido?'] : []),
		...(permissoesIa.financeiro ? ['Qual o saldo do caixa?'] : [])
	]);
	/** `silencioso`: recarrega sem trocar a tela pelo esqueleto (depois de configurar). */
	async function carregarStatus(silencioso = false) {
		if (!silencioso) carregando = true;
		erro = undefined;
		semPermissao = false;
		try {
			const res = await api.get('/api/ia/status');
			if (res.status === 403) {
				semPermissao = true;
				return;
			}
			if (!res.ok) {
				const d = await res.json().catch(() => ({}));
				erro = d.erro ?? 'Não foi possível carregar a conversa.';
				return;
			}
			const d = await res.json();
			iaAtiva = Boolean(d.iaAtiva);
			ehMaster = Boolean(d.ehMaster);
			provedorIa = d.provedorIa ?? null;
			permissoesIa = d.permissoesIa ?? permissoesIa;
			// Administração → Integrações leva o Master direto para a configuração.
			if (ehMaster && !abriuPeloLink && page.url.searchParams.get('configurar') === 'ia') {
				abriuPeloLink = true;
				configurar = true;
			}
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? `O ${NOME_DO_ASSISTENTE} precisa de internet para responder.`
					: 'Não foi possível carregar a conversa.';
		} finally {
			carregando = false;
		}
	}

	function abrirAtalho(a: Atalho) {
		if (a === 'aviso') folhaAviso = true;
		else if (a === 'ata') folhaAta = true;
		else if (a === 'analises') folhaAnalises = true;
		else
			conversa.adicionar({
				id: novoId(),
				papel: 'assistente',
				tipo: 'sugestoes',
				texto: 'Sugestões pendentes'
			});
	}

	onMount(() => void carregarStatus());
</script>

<svelte:head>
	<title>{NOME_DO_ASSISTENTE} · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha chat">
		<header class="topo">
			{#if conversa.mensagens.length > 0}
				<span class="rosto surgir"><RostoDoAsa tamanho={48} /></span>
			{/if}
			<div class="nome">
				<h1>{NOME_DO_ASSISTENTE}</h1>
				{#if provedorIa}
					<p class="sub">
						{#if !provedorIa.ativo}
							Respondo com os dados do app.
						{:else if provedorIa.provedor === 'ollama'}
							Respondo sobre o app e a Bíblia. Nada do que você escreve sai do nosso servidor.
						{:else}
							Respondo sobre o app e a Bíblia, com {provedorIa.rotulo}.
						{/if}
					</p>
				{/if}
			</div>
			<div class="acoes-topo">
				{#if ehMaster}
					<Botao variante="secundario" tamanho="compacto" onclick={() => (configurar = true)}>
						Configurar IA
					</Botao>
				{/if}
				{#if conversa.mensagens.length > 0}
					<Botao variante="secundario" tamanho="compacto" onclick={() => conversa.nova()}>
						Nova conversa
					</Botao>
				{/if}
			</div>
		</header>

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}

		{#if carregando}
			<Esqueleto variante="blocos" linhas={3} rotulo="Carregando a conversa" />
		{:else if semPermissao}
			<Vazio
				icone="assistente"
				titulo="Acesso restrito"
				texto="Seu perfil não inclui conversar com o {NOME_DO_ASSISTENTE}."
			/>
		{:else}
			{#if !iaAtiva}
				<Aviso tom="aviso">
					{ehMaster
						? 'O assistente está desligado. Ligue em Configurar IA.'
						: 'O assistente está desligado. A liderança liga em Administração, e o Master em Configurar IA.'}
				</Aviso>
			{/if}

			<Conversa {sugestoes} {podeConversar}>
				{#snippet atalhos()}
					{#if iaAtiva}
						<Atalhos permissoes={permissoesIa} onabrir={abrirAtalho} />
					{/if}
				{/snippet}
			</Conversa>
		{/if}
	</div>
</main>

{#if ehMaster}
	<ConfigurarIa bind:aberta={configurar} onmudou={() => void carregarStatus(true)} />
{/if}

{#if iaAtiva}
	<FolhaAviso bind:aberta={folhaAviso} onresultado={(m) => conversa.adicionar(m)} />
	<FolhaAta bind:aberta={folhaAta} onresultado={(m) => conversa.adicionar(m)} />
	<FolhaAnalises
		bind:aberta={folhaAnalises}
		permissoes={permissoesIa}
		onresultado={(m) => conversa.adicionar(m)}
	/>
{/if}

<style>
	.chat {
		max-width: 46rem;
	}
	.topo {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--esp-3);
		flex-wrap: wrap;
	}
	.rosto {
		display: flex;
		flex: none;
	}
	.nome {
		flex: 1;
		min-width: 12rem;
	}
	.acoes-topo {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}
	.sub {
		margin: var(--esp-1) 0 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
</style>
