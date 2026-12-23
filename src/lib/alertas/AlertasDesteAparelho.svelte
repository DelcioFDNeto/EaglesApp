<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Confirmacao from '$ui/Confirmacao.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import { desligarEmTodos, desligarNesteAparelho, ligarAlertas } from './aparelho';
	import PassosNoIphone from './PassosNoIphone.svelte';
	import {
		outrosAparelhos,
		situacaoDosAlertas,
		type AlertasDaPessoa,
		type Aparelho
	} from './regras';

	/** Ligar, testar e desligar os alertas neste aparelho. Quem usa carrega os dados e os relê. */
	let {
		aparelho,
		pessoa,
		reler,
		children = undefined
	}: {
		aparelho: Aparelho;
		/** `null` quando o servidor não respondeu. */
		pessoa: AlertasDaPessoa | null;
		reler: () => Promise<void>;
		children?: Snippet;
	} = $props();

	type Acao = 'ligar' | 'testar' | 'desligar' | 'desligar_todos' | 'reler';

	let secao = $state<HTMLElement>();
	let fazendo = $state<Acao | null>(null);
	let erro = $state<string | undefined>(undefined);
	let confirmandoTodos = $state(false);

	const situacao = $derived(pessoa ? situacaoDosAlertas(aparelho, pessoa) : null);
	const outros = $derived(pessoa ? outrosAparelhos(aparelho, pessoa) : 0);

	/** Faz a ação e relê o estado. Se o botão tocado saiu da tela, o foco vai para o que ficou. */
	async function fazer(acao: Acao, tarefa?: () => Promise<string | void>) {
		fazendo = acao;
		erro = undefined;
		try {
			const pronto = await tarefa?.();
			if (pronto) toasts.sucesso(pronto);
		} catch (e) {
			erro = e instanceof Error ? e.message : 'Não foi possível concluir.';
		}
		await reler();
		confirmandoTodos = false;
		fazendo = null;
		await tick();
		if (document.activeElement === document.body) {
			(secao?.querySelector<HTMLElement>('button') ?? secao)?.focus();
		}
	}

	const ligar = () =>
		fazer('ligar', async () => {
			const resposta = await ligarAlertas(pessoa!.chave!);
			if (resposta === 'ligado') return 'Alertas ativados neste aparelho.';
		});

	const testar = () =>
		fazer('testar', async () => {
			const res = await api
				.put('/api/notificacoes/push', { endpoint: aparelho.endpoint })
				.catch(() => null);
			if (!res) throw new Error('Sem conexão. Tente de novo quando a internet voltar.');
			const dados = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(dados.erro ?? 'Não foi possível enviar o alerta de teste.');
			return dados.mensagem ?? 'Alerta de teste enviado.';
		});

	const desligar = () =>
		fazer('desligar', async () => {
			await desligarNesteAparelho();
			return 'Alertas desativados neste aparelho.';
		});

	const desligarTodos = () =>
		fazer('desligar_todos', async () => {
			await desligarEmTodos();
			return 'Alertas desativados em todos os seus aparelhos.';
		});
</script>

<section
	class="alertas"
	id="alertas"
	aria-labelledby="titulo-alertas"
	tabindex="-1"
	bind:this={secao}
>
	<div class="topo">
		<h2 id="titulo-alertas">Alertas neste aparelho</h2>
		{#if situacao === 'ativo'}
			<span class="chip ativo">Ativo</span>
		{:else if situacao === 'inativo' || situacao === 'desligado_nas_preferencias'}
			<span class="chip">Desligado</span>
		{/if}
	</div>

	{#if situacao === 'ativo'}
		<p>
			Os lembretes chegam aqui mesmo com o app fechado. No seu
			<a href="/comunicacao?aba=preferencias">horário de silêncio</a>, eles esperam.
		</p>
	{:else if situacao === 'inativo' && pessoa?.notificacoesLigadas}
		<p>Receba os lembretes de encontros e escalas mesmo com o app fechado.</p>
	{:else if situacao === 'inativo'}
		<p>Quando as notificações forem ligadas, os lembretes chegam aqui mesmo com o app fechado.</p>
	{:else if situacao === 'desligado_nas_preferencias'}
		<p>
			Você desligou os alertas para todos os seus aparelhos. Para voltar a receber, ligue “Alertas
			com o app fechado” em <a href="/comunicacao?aba=preferencias">Preferências</a>.
		</p>
	{:else if situacao === 'instalar_antes'}
		<p>Neste aparelho, os alertas só chegam com o Eagles na tela de início:</p>
		<PassosNoIphone />
		<p>Depois, volte aqui pelo ícone novo para ativar.</p>
	{:else if situacao === 'bloqueado'}
		<p>
			O navegador está bloqueando as notificações deste site. Para receber os alertas, libere nas
			configurações do navegador e abra esta tela de novo.
		</p>
	{:else if situacao === 'sem_chave'}
		<p>
			O envio de alertas aos aparelhos ainda não foi configurado no sistema. As notificações
			continuam chegando aqui dentro do app.
		</p>
	{:else if situacao === 'sem_suporte'}
		<p>
			Este navegador não recebe alertas com o app fechado. As notificações continuam chegando aqui
			dentro do app.
		</p>
	{:else}
		<p>Não deu para conferir os alertas deste aparelho.</p>
		<div class="acoes">
			<Botao variante="secundario" carregando={fazendo === 'reler'} onclick={() => fazer('reler')}>
				Conferir de novo
			</Botao>
		</div>
	{/if}

	{#if situacao === 'ativo'}
		<div class="acoes">
			<Botao variante="secundario" carregando={fazendo === 'testar'} onclick={testar}>
				Enviar alerta de teste
			</Botao>
			<Botao variante="secundario" carregando={fazendo === 'desligar'} onclick={desligar}>
				Desativar neste aparelho
			</Botao>
		</div>
	{:else if situacao === 'inativo'}
		<div class="acoes">
			<Botao carregando={fazendo === 'ligar'} onclick={ligar}>Ativar alertas neste aparelho</Botao>
		</div>
	{/if}

	{#if erro}
		<Aviso tom="erro">{erro}</Aviso>
	{/if}

	{#if outros > 0 && situacao !== 'desligado_nas_preferencias'}
		<div class="outros">
			<p>
				Você {situacao === 'ativo' ? 'também recebe' : 'recebe'} alertas em {outros}
				{outros === 1 ? 'outro aparelho' : 'outros aparelhos'}.
			</p>
			<Botao variante="texto" tamanho="compacto" onclick={() => (confirmandoTodos = true)}>
				Desativar em todos os aparelhos
			</Botao>
		</div>
	{/if}

	{@render children?.()}
</section>

<Confirmacao
	bind:aberta={confirmandoTodos}
	titulo="Desativar em todos os aparelhos?"
	rotuloConfirmar="Desativar em todos"
	carregando={fazendo === 'desligar_todos'}
	aoConfirmar={desligarTodos}
>
	<p>
		Nenhum aparelho seu vai receber alertas, nem este. Para voltar a receber, ative de novo em cada
		um.
	</p>
</Confirmacao>

<style>
	.alertas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		scroll-margin-top: var(--esp-4);
	}

	.topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	p {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		text-wrap: pretty;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-3);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	.chip.ativo {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.acoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.outros {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--esp-3);
		padding-top: var(--esp-2);
		border-top: 1px solid var(--cor-linha);
	}
</style>
