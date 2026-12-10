<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { conversa } from '$lib/assistente/conversa.svelte';
	import { novoId, podeEnviar } from '$lib/assistente/historico';
	import { MAX_MENSAGEM } from '$shared/conversa-ia';
	import Atalhos, { type Atalho } from './Atalhos.svelte';
	import ConfigurarIa from './ConfigurarIa.svelte';
	import FolhaAnalises from './FolhaAnalises.svelte';
	import FolhaAta from './FolhaAta.svelte';
	import FolhaAviso from './FolhaAviso.svelte';
	import MensagemChat from './MensagemChat.svelte';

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
	let texto = $state('');
	let compositor: HTMLElement | undefined = $state();
	let configurar = $state(false);
	let abriuPeloLink = false;
	let folhaAviso = $state(false);
	let folhaAta = $state(false);
	let folhaAnalises = $state(false);

	const podeConversar = $derived(iaAtiva && permissoesIa.basico);
	const sugestoes = $derived([
		'Quais são os próximos eventos?',
		'Tenho alguma tarefa pendente?',
		...(provedorIa?.ativo ? ['O que a Bíblia diz sobre ansiedade?'] : []),
		...(permissoesIa.analitico ? ['Quem está sumido?'] : []),
		...(permissoesIa.financeiro ? ['Qual o saldo do caixa?'] : [])
	]);
	const avisoRestantes = $derived.by(() => {
		const n = conversa.restantes;
		if (n === null || n > 5) return null;
		if (n === 0) return 'Acabaram as mensagens de hoje. Volte amanhã.';
		return n === 1 ? 'Resta 1 mensagem hoje.' : `Restam ${n} mensagens hoje.`;
	});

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
				erro = d.erro ?? 'Não foi possível carregar o assistente.';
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
					? 'O assistente de IA exige conexão com a internet.'
					: 'Não foi possível carregar o assistente.';
		} finally {
			carregando = false;
		}
	}

	async function enviar(mensagem: string) {
		if (!podeConversar || !podeEnviar(mensagem, conversa.enviando)) return;
		texto = '';
		await conversa.enviar(mensagem);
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

	function aoTeclar(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
			e.preventDefault();
			void enviar(texto);
		}
	}

	// A última mensagem (ou o "Pensando…") fica à vista, logo acima do campo.
	$effect(() => {
		void conversa.mensagens.length;
		void conversa.enviando;
		if (conversa.mensagens.length === 0) return;
		const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
		void tick().then(() =>
			compositor?.scrollIntoView({ block: 'nearest', behavior: suave ? 'smooth' : 'auto' })
		);
	});

	onMount(() => void carregarStatus());
</script>

<svelte:head>
	<title>Assistente · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha chat">
		<header class="topo">
			<div>
				<h1>Assistente</h1>
				{#if provedorIa}
					<p class="sub">
						{provedorIa.ativo
							? `Especialista no app e na Bíblia · ${provedorIa.rotulo}`
							: 'Sem IA externa: respondo com os dados do app.'}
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
			<Esqueleto variante="blocos" linhas={3} rotulo="Carregando assistente" />
		{:else if semPermissao}
			<Vazio
				icone="assistente"
				titulo="Acesso restrito"
				texto="Seu perfil atual não inclui permissões para o assistente de IA."
			/>
		{:else}
			{#if !iaAtiva}
				<Aviso tom="aviso">
					{ehMaster
						? 'O assistente está desligado. Ligue em Configurar IA.'
						: 'O assistente está desligado. A liderança liga em Administração, e o Master em Configurar IA.'}
				</Aviso>
			{/if}

			<div class="area-conversa" aria-live="polite" aria-relevant="additions">
				{#if conversa.mensagens.length === 0}
					<Vazio
						aguia="mergulho"
						titulo="Como posso ajudar?"
						texto="Pergunte sobre o app, a Bíblia ou a equipe."
					/>
					{#if podeConversar}
						<ul class="sugestoes" aria-label="Sugestões de pergunta">
							{#each sugestoes as s (s)}
								<li>
									<button type="button" class="sugestao" onclick={() => enviar(s)}>{s}</button>
								</li>
							{/each}
						</ul>
					{/if}
				{:else}
					<ol class="mensagens" aria-label="Conversa com o assistente">
						{#each conversa.mensagens as m (m.id)}
							<MensagemChat mensagem={m} />
						{/each}
						{#if conversa.enviando}
							<li class="pensando"><span class="pontos" aria-hidden="true"></span>Pensando…</li>
						{/if}
					</ol>
				{/if}
			</div>

			{#if iaAtiva}
				<Atalhos permissoes={permissoesIa} onabrir={abrirAtalho} />
			{/if}

			{#if avisoRestantes}
				<p class="restantes" role="status" aria-live="polite">{avisoRestantes}</p>
			{/if}

			<form
				class="compositor"
				bind:this={compositor}
				onsubmit={(e) => {
					e.preventDefault();
					void enviar(texto);
				}}
			>
				<textarea
					aria-label="Mensagem"
					placeholder="Escreva sua mensagem"
					rows="1"
					maxlength={MAX_MENSAGEM}
					bind:value={texto}
					onkeydown={aoTeclar}
					disabled={!podeConversar}
				></textarea>
				<Botao
					tipo="submit"
					desabilitado={!podeConversar || !podeEnviar(texto, conversa.enviando)}
					carregando={conversa.enviando}
				>
					Enviar
				</Botao>
			</form>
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
	.sugestoes {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--esp-2);
	}
	.sugestao {
		min-height: var(--toque-min);
		padding: var(--esp-2) var(--esp-4);
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha-forte);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		cursor: pointer;
		transition:
			background var(--dur-rapida) var(--ease-movimento),
			border-color var(--dur-rapida) var(--ease-movimento);
	}
	.sugestao:hover {
		border-color: var(--cor-marca-borda);
		background: var(--cor-marca-suave);
	}
	.sugestao:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}
	.mensagens {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}
	.pensando {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.pontos {
		width: 1.5rem;
		height: 0.5rem;
		background: radial-gradient(circle, var(--mod-assistente) 2px, transparent 3px) 0 50% / 0.5rem
			0.5rem repeat-x;
		animation: pulsar 1.2s ease-in-out infinite;
	}
	@keyframes pulsar {
		50% {
			opacity: 0.35;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pontos {
			animation: none;
		}
	}
	.restantes {
		margin: 0;
		text-align: center;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.compositor {
		display: flex;
		align-items: flex-end;
		gap: var(--esp-2);
		padding: var(--esp-2);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-lg);
	}
	.compositor:focus-within {
		border-color: var(--cor-foco);
	}
	.compositor textarea {
		flex: 1;
		min-width: 0;
		min-height: var(--toque-min);
		max-height: 10rem;
		padding: var(--esp-2);
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		resize: none;
		field-sizing: content;
	}
	.compositor textarea:focus {
		outline: none;
	}

	@media (forced-colors: active) {
		.compositor textarea:focus {
			outline: 1px solid CanvasText;
			outline-offset: 0;
		}
	}
</style>
