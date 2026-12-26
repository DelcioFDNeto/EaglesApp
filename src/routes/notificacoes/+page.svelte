<script lang="ts">
	import { onMount } from 'svelte';
	import Abas from '$ui/Abas.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import AlertasDesteAparelho from '$lib/alertas/AlertasDesteAparelho.svelte';
	import { buscarAlertasDaPessoa, lerAparelho } from '$lib/alertas/aparelho';
	import { situacaoDosAlertas, type AlertasDaPessoa, type Aparelho } from '$lib/alertas/regras';
	import { soOUltimo } from '$lib/ordem-dos-pedidos';
	import { pedir } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';

	type ItemNotificacao = {
		id: string;
		kind:
			'evento' | 'rsvp' | 'escala' | 'anuncio' | 'financeiro' | 'grupo' | 'sistema' | 'aniversario';
		title: string;
		body: string;
		href: string | null;
		readAt: string | null;
		createdAt: string;
	};

	type Filtro = 'todas' | 'nao_lidas';
	type FiltroTipo = 'todos' | ItemNotificacao['kind'];

	let filtro = $state<Filtro>('todas');
	let filtroTipo = $state<FiltroTipo>('todos');
	let busca = $state('');
	let carregando = $state(true);
	/** A lista na tela é a do filtro escolhido. */
	let carregou = $state(false);
	let erro = $state<string | undefined>(undefined);
	const falhou = $derived(Boolean(erro) && !carregou);
	let mensagem = $state<string | undefined>(undefined);

	// `undefined`: o servidor ainda não disse.
	let notificacoesAtivasNoSistema = $state<boolean | undefined>(undefined);
	let podeGerarLembretes = $state(false);
	let whatsappDisponivel = $state(false);
	let naoLidas = $state<number | undefined>(undefined);
	let notificacoes = $state<ItemNotificacao[]>([]);

	let marcandoTodas = $state(false);
	let marcandoId = $state<string | null>(null);
	let removendoId = $state<string | null>(null);
	let limpandoLidas = $state(false);
	let gerandoLembretes = $state(false);

	// Alertas com o app fechado: o que este aparelho conta e o que o servidor sabe.
	let aparelho = $state<Aparelho | null>(null);
	let alertasDaPessoa = $state<AlertasDaPessoa | null>(null);
	const recebeAqui = $derived(
		aparelho && alertasDaPessoa ? situacaoDosAlertas(aparelho, alertasDaPessoa) === 'ativo' : null
	);

	const podeAbrirAdmin = $derived(
		(sessao.dados?.permissoes ?? []).some((p) => p === 'settings.manage' || p === 'rbac.manage')
	);

	const itensFiltro = $derived([
		{ valor: 'todas' as const, rotulo: 'Todas' },
		{ valor: 'nao_lidas' as const, rotulo: 'Não lidas', contagem: naoLidas }
	]);

	const ROTULO_TIPO: Record<ItemNotificacao['kind'], string> = {
		evento: 'Encontro',
		rsvp: 'Presença',
		escala: 'Escala',
		anuncio: 'Aviso',
		financeiro: 'Financeiro',
		grupo: 'Subgrupo',
		sistema: 'Sistema',
		aniversario: 'Aniversário'
	};

	const TIPOS_FILTRO: ReadonlyArray<{ valor: FiltroTipo; rotulo: string }> = [
		{ valor: 'todos', rotulo: 'Todos' },
		{ valor: 'evento', rotulo: 'Encontros' },
		{ valor: 'rsvp', rotulo: 'Presença' },
		{ valor: 'escala', rotulo: 'Escalas e tarefas' },
		{ valor: 'anuncio', rotulo: 'Avisos' },
		{ valor: 'financeiro', rotulo: 'Financeiro' },
		{ valor: 'aniversario', rotulo: 'Aniversários' },
		{ valor: 'sistema', rotulo: 'Sistema' }
	];

	const temLidas = $derived(notificacoes.some((n) => Boolean(n.readAt)));

	const normalizarBusca = (s: string) =>
		s
			.toLocaleLowerCase('pt-BR')
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '');

	const notificacoesVisiveis = $derived.by(() => {
		const termo = normalizarBusca(busca.trim());
		return notificacoes.filter((n) => {
			if (filtroTipo !== 'todos' && n.kind !== filtroTipo) return false;
			if (!termo) return true;
			return normalizarBusca(n.title).includes(termo) || normalizarBusca(n.body).includes(termo);
		});
	});

	const formatadorData = new Intl.DateTimeFormat('pt-BR', {
		day: '2-digit',
		month: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	});

	onMount(carregarTudo);

	const pedirLista = soOUltimo();

	async function carregarNotificacoes() {
		const vale = pedirLista();
		const query = filtro === 'nao_lidas' ? '?apenasNaoLidas=1' : '';
		try {
			const d = await pedir<any>(api.get(`/api/notificacoes${query}`));
			if (!vale()) return;
			notificacoesAtivasNoSistema = Boolean(d.notificacoesAtivasNoSistema);
			podeGerarLembretes = Boolean(d.podeGerarLembretes);
			whatsappDisponivel = Boolean(d.whatsappDisponivel);
			naoLidas = d.naoLidas ?? 0;
			notificacoes = d.notificacoes ?? [];
			sessao.setNotificacoesNaoLidas(d.naoLidas ?? 0);
			carregou = true;
			erro = undefined;
		} catch (e) {
			if (vale()) erro = (e as Error).message;
		}
	}

	async function carregarAlertas() {
		[aparelho, alertasDaPessoa] = await Promise.all([lerAparelho(), buscarAlertasDaPessoa()]);
	}

	async function carregarTudo() {
		await Promise.all([carregarNotificacoes(), carregarAlertas()]);
		carregando = false;
	}

	function trocarFiltro(novo: Filtro) {
		if (filtro === novo) return;
		filtro = novo;
		carregou = false;
		erro = undefined;
		void carregarNotificacoes();
	}

	async function marcarComoLida(id: string) {
		marcandoId = id;
		erro = undefined;
		try {
			const res = await api.patch('/api/notificacoes', { id });
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = d.erro ?? 'Não foi possível marcar a notificação como lida.';
				return;
			}
			const agoraIso = new Date().toISOString();
			if (filtro === 'nao_lidas') {
				notificacoes = notificacoes.filter((n) => n.id !== id);
			} else {
				notificacoes = notificacoes.map((n) => (n.id === id ? { ...n, readAt: agoraIso } : n));
			}
			const restam = typeof d.naoLidas === 'number' ? d.naoLidas : Math.max(0, (naoLidas ?? 0) - 1);
			naoLidas = restam;
			sessao.setNotificacoesNaoLidas(restam);
		} catch {
			erro = 'Erro ao atualizar a notificação.';
		} finally {
			marcandoId = null;
		}
	}

	async function marcarTodasComoLidas() {
		marcandoTodas = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch('/api/notificacoes', { todas: true });
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = d.erro ?? 'Não foi possível marcar todas como lidas.';
				return;
			}
			const agoraIso = new Date().toISOString();
			if (filtro === 'nao_lidas') {
				notificacoes = [];
			} else {
				notificacoes = notificacoes.map((n) => (n.readAt ? n : { ...n, readAt: agoraIso }));
			}
			naoLidas = 0;
			sessao.setNotificacoesNaoLidas(0);
			mensagem = 'Todas as notificações foram marcadas como lidas.';
			toasts.sucesso('Todas marcadas como lidas.');
		} catch {
			erro = 'Erro ao atualizar as notificações.';
		} finally {
			marcandoTodas = false;
		}
	}

	async function gerarLembretesAgora() {
		gerandoLembretes = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/notificacoes/gerar', {});
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = d.erro ?? 'Não foi possível gerar os lembretes.';
				return;
			}
			const okMsg = d.mensagem ?? 'Verificação de lembretes concluída.';
			mensagem = okMsg;
			toasts.sucesso(okMsg);
			await carregarNotificacoes();
		} catch {
			erro = 'Erro ao disparar lembretes.';
		} finally {
			gerandoLembretes = false;
		}
	}

	async function removerNotificacao(id: string) {
		removendoId = id;
		erro = undefined;
		try {
			const res = await api.delete(`/api/notificacoes?id=${encodeURIComponent(id)}`);
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = d.erro ?? 'Não foi possível remover a notificação.';
				return;
			}
			notificacoes = notificacoes.filter((n) => n.id !== id);
			if (typeof d.naoLidas === 'number') {
				naoLidas = d.naoLidas;
				sessao.setNotificacoesNaoLidas(d.naoLidas);
			}
		} catch {
			erro = 'Erro ao remover a notificação.';
		} finally {
			removendoId = null;
		}
	}

	async function limparLidas() {
		limpandoLidas = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.delete('/api/notificacoes?lidas=1');
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = d.erro ?? 'Não foi possível limpar as notificações lidas.';
				return;
			}
			notificacoes = notificacoes.filter((n) => !n.readAt);
			const removidas = Number(d.removidas ?? 0);
			const okMsg =
				removidas === 0
					? 'Nenhuma notificação lida para remover.'
					: `${removidas} ${removidas === 1 ? 'notificação removida' : 'notificações removidas'}.`;
			mensagem = okMsg;
			toasts.sucesso(okMsg);
		} catch {
			erro = 'Erro ao limpar notificações.';
		} finally {
			limpandoLidas = false;
		}
	}

	function aoAbrirDestino(item: ItemNotificacao) {
		if (!item.readAt) {
			void marcarComoLida(item.id);
		}
	}
</script>

<svelte:head>
	<title>Notificações · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Notificações</h1>
			<p class="sub">
				{#if naoLidas}
					Você tem {naoLidas}
					{naoLidas === 1 ? 'notificação não lida' : 'notificações não lidas'}.
				{:else}
					Lembretes de encontros, presença, escalas e avisos da comunidade.
				{/if}
			</p>
			<div class="acoes">
				<a href="/comunicacao?aba=preferencias" class="link-preferencias">
					Preferências e silêncio (22h–7h)
				</a>
				{#if recebeAqui !== null}
					<a href="#alertas" class="link-preferencias">
						Alertas neste aparelho: {recebeAqui ? 'ligados' : 'desligados'}
					</a>
				{/if}
			</div>
		</header>

		{#if !carregando && notificacoesAtivasNoSistema === false}
			<Aviso tom="aviso" titulo="Notificações automáticas desligadas">
				As notificações automáticas estão desativadas nas configurações dos Eagles.
				{#if podeAbrirAdmin}
					Você pode ativá-las em <a href="/admin">Administração</a>.
				{:else}
					A liderança pode ativá-las em Administração.
				{/if}
			</Aviso>
		{/if}

		{#if erro && carregou}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}

		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}

		{#if carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando notificações" />
		{:else}
			<div class="barra-controles">
				<Abas
					itens={itensFiltro}
					ativa={filtro}
					rotuloLista="Filtrar notificações"
					aoTrocar={trocarFiltro}
				/>

				{#if !falhou}
					<div class="acoes-topo">
						{#if naoLidas}
							<Botao
								variante="secundario"
								onclick={marcarTodasComoLidas}
								carregando={marcandoTodas}
							>
								Marcar todas como lidas
							</Botao>
						{/if}
						{#if temLidas}
							<Botao variante="secundario" onclick={limparLidas} carregando={limpandoLidas}>
								Limpar lidas
							</Botao>
						{/if}
						{#if podeGerarLembretes}
							<Botao
								variante="secundario"
								onclick={gerarLembretesAgora}
								carregando={gerandoLembretes}
								desabilitado={!notificacoesAtivasNoSistema}
							>
								Gerar lembretes agora
							</Botao>
						{/if}
					</div>
				{/if}

				{#if notificacoes.length > 0 && !falhou}
					<div class="filtros-tipo" role="group" aria-label="Filtrar por tipo de notificação">
						{#each TIPOS_FILTRO as t (t.valor)}
							<button
								type="button"
								class="pill-filtro"
								aria-pressed={filtroTipo === t.valor}
								onclick={() => (filtroTipo = t.valor)}
							>
								{t.rotulo}
							</button>
						{/each}
					</div>

					<Campo
						id="busca-notificacoes"
						rotulo="Buscar nas notificações"
						tipo="search"
						bind:valor={busca}
						placeholder="Filtrar por título ou detalhe…"
						autocomplete="off"
					/>
				{/if}
			</div>

			{#if falhou}
				<FalhaAoCarregar
					icone="sino"
					oQue="as notificações"
					motivo={erro}
					aoTentar={carregarTudo}
				/>
			{:else if !carregou && notificacoes.length === 0}
				<Esqueleto variante="lista" linhas={4} rotulo="Carregando notificações" />
			{:else if notificacoesVisiveis.length === 0}
				<Vazio
					aguia={!busca.trim() && filtroTipo === 'todos' ? 'asas' : undefined}
					icone="sino"
					titulo={filtro === 'nao_lidas'
						? 'Nenhuma notificação pendente'
						: busca.trim() || filtroTipo !== 'todos'
							? 'Nenhuma notificação neste filtro'
							: 'Nenhuma notificação ainda'}
					texto={filtro === 'nao_lidas'
						? 'Você já leu tudo por aqui.'
						: busca.trim() || filtroTipo !== 'todos'
							? 'Limpe o filtro ou a busca para ver todas as suas notificações.'
							: 'Quando houver lembretes de encontros, escalas, contribuições ou avisos, eles aparecerão aqui.'}
				/>
			{:else}
				<ul class="lista" aria-label="Lista de notificações">
					{#each notificacoesVisiveis as item (item.id)}
						<li class="item" class:nao-lida={!item.readAt}>
							<div class="item-meta">
								<span class="chip">{ROTULO_TIPO[item.kind]}</span>
								{#if !item.readAt}
									<span class="chip chip-nova">Nova</span>
								{/if}
								<time class="data" datetime={item.createdAt}>
									{formatadorData.format(new Date(item.createdAt))}
								</time>
							</div>

							<strong class="titulo-item">{item.title}</strong>
							<p class="corpo-item">{item.body}</p>

							<div class="acoes-item">
								{#if item.href}
									<a href={item.href} class="link-acao" onclick={() => aoAbrirDestino(item)}>
										Abrir
									</a>
								{/if}
								{#if !item.readAt}
									<Botao
										variante="texto"
										onclick={() => marcarComoLida(item.id)}
										carregando={marcandoId === item.id}
									>
										Marcar como lida
									</Botao>
								{/if}
								<Botao
									variante="texto"
									onclick={() => removerNotificacao(item.id)}
									carregando={removendoId === item.id}
								>
									Remover
								</Botao>
							</div>
						</li>
					{/each}
				</ul>
			{/if}

			{#if aparelho}
				<AlertasDesteAparelho {aparelho} pessoa={alertasDaPessoa} reler={carregarAlertas}>
					{#if whatsappDisponivel}
						<p class="sub">
							Lembretes pelo <strong>WhatsApp</strong> também estão disponíveis para a equipe —
							ajuste em <a href="/comunicacao?aba=preferencias">Comunicação → Preferências</a>.
						</p>
					{/if}
				</AlertasDesteAparelho>
			{/if}
		{/if}
	</div>
</main>

<style>
	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.link-preferencias {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.barra-controles {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.acoes-topo {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.filtros-tipo {
		display: flex;
		gap: var(--esp-2);
		overflow-x: auto;
		scrollbar-width: none;
		padding-bottom: 2px;
	}

	.filtros-tipo::-webkit-scrollbar {
		display: none;
	}

	.pill-filtro {
		flex: none;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.pill-filtro:active {
		transform: scale(0.97);
	}

	.pill-filtro[aria-pressed='true'] {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	@media (hover: hover) and (pointer: fine) {
		.pill-filtro:hover {
			border-color: var(--cor-marca);
			color: var(--cor-texto);
		}
	}

	.lista {
		list-style: none;
		padding: 0;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.item {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
	}

	.item + .item {
		border-top: 1px solid var(--cor-linha);
	}

	.item.nao-lida {
		background: var(--cor-superficie-2);
	}

	.item-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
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

	.chip-nova {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.data {
		margin-left: auto;
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.titulo-item {
		font-size: var(--texto-base);
		font-weight: 700;
		color: var(--cor-texto);
	}

	.corpo-item {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.acoes-item {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
		margin-top: var(--esp-1);
	}

	.link-acao {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: none;
		transition:
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.link-acao:active {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.link-acao:hover {
			border-color: var(--cor-marca);
			color: var(--cor-marca);
			opacity: 1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.link-acao:active,
		.pill-filtro:active {
			transform: none;
		}
	}
</style>
