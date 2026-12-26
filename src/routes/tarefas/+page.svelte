<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { emblemas } from '$lib/emblemas/estado.svelte';
	import { aoMudar } from '$lib/mudancas';
	import { soOUltimo } from '$lib/ordem-dos-pedidos';
	import { pedir, pedirSePuder } from '$lib/pedir';
	import { sessao } from '$lib/sessao.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';

	type Tarefa = {
		id: string;
		titulo: string;
		descricao: string | null;
		status: 'aberta' | 'concluida' | 'cancelada';
		origem: 'ata' | 'manual';
		prazo: string | null;
		responsavel: { id: string; nome: string } | null;
		evento: { id: string; titulo: string | null } | null;
		grupo: { id: string; nome: string | null } | null;
		podeEditar: boolean;
		podeConcluir: boolean;
	};

	const OPCOES_FILTRO = [
		{ valor: 'aberta' as const, rotulo: 'Abertas' },
		{ valor: 'concluida' as const, rotulo: 'Concluídas' },
		{ valor: 'todas' as const, rotulo: 'Todas' }
	] as const;

	let tarefas = $state<Tarefa[]>([]);
	let filtro = $state<'aberta' | 'concluida' | 'todas'>('aberta');
	let somenteMinhas = $state(false);
	let podeCriar = $state(false);
	let criaSemGrupo = $state(false);
	let gruposGerenciaveis = $state<string[] | null>(null);
	/** A lista na tela é a do filtro escolhido. */
	let carregou = $state(false);
	let erro = $state<string | undefined>();
	const carregando = $derived(!carregou && !erro && tarefas.length === 0);
	let mensagem = $state<string | undefined>();
	let salvandoId = $state<string | null>(null);

	let pessoas = $state<Array<{ id: string; nome: string }>>([]);
	let grupos = $state<Array<{ id: string; name: string }>>([]);
	let criando = $state(false);
	let abrirForm = $state(false);
	let novoTitulo = $state('');
	let novoDescricao = $state('');
	let novoResponsavel = $state('');
	let novoPrazo = $state('');
	let novoGrupo = $state('');

	const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
	const gruposDoForm = $derived(
		gruposGerenciaveis === null ? grupos : grupos.filter((g) => gruposGerenciaveis!.includes(g.id))
	);

	onMount(() => {
		void abrir();
		return aoMudar(() => {
			void sessao.atualizar();
			void carregar();
		});
	});

	async function abrir() {
		await carregar();
		if (!podeCriar) return;
		try {
			const [dp, dg] = await Promise.all([
				pedirSePuder<{ pessoas: typeof pessoas }>(api.get('/api/pessoas')),
				pedirSePuder<{ grupos: typeof grupos }>(api.get('/api/grupos'))
			]);
			pessoas = (dp?.pessoas ?? []).map((p) => ({ id: p.id, nome: p.nome }));
			grupos = dg?.grupos ?? [];
			if (!criaSemGrupo && gruposDoForm.length > 0) novoGrupo = gruposDoForm[0]!.id;
		} catch (e) {
			erro = `As pessoas e os subgrupos de "Nova tarefa" não vieram. ${(e as Error).message}`;
		}
	}

	function filtrar() {
		carregou = false;
		erro = undefined;
		void carregar();
	}

	const pedirLista = soOUltimo();

	async function carregar() {
		const vale = pedirLista();
		try {
			const d = await pedir<{
				tarefas: Tarefa[];
				podeCriar: boolean;
				criaSemGrupo: boolean;
				gruposGerenciaveis: string[] | null;
			}>(api.get(`/api/tarefas?status=${filtro}${somenteMinhas ? '&minhas=1' : ''}`));
			if (!vale()) return;
			tarefas = d.tarefas ?? [];
			podeCriar = d.podeCriar;
			criaSemGrupo = d.criaSemGrupo;
			gruposGerenciaveis = d.gruposGerenciaveis;
			carregou = true;
			erro = undefined;
		} catch (e) {
			if (vale()) erro = (e as Error).message;
		}
	}

	async function mudar(t: Tarefa, status: Tarefa['status']) {
		salvandoId = t.id;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch(`/api/tarefas/${t.id}`, { status });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				if (d.mensagem) toasts.sucesso(d.mensagem);
				if (status === 'concluida') emblemas.fez();
				await carregar();
			} else {
				erro = d.erro ?? 'Não foi possível atualizar a tarefa.';
			}
		} catch {
			erro = 'Sem conexão. Nada mudou.';
		} finally {
			salvandoId = null;
		}
	}

	async function criar(e: SubmitEvent) {
		e.preventDefault();
		criando = true;
		erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/tarefas', {
				titulo: novoTitulo.trim(),
				descricao: novoDescricao.trim() || null,
				responsavelId: novoResponsavel || null,
				prazo: novoPrazo || null,
				grupoId: novoGrupo || null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				const okMsg = d.mensagem ?? 'Tarefa criada.';
				mensagem = okMsg;
				toasts.sucesso(okMsg);
				novoTitulo = '';
				novoDescricao = '';
				novoResponsavel = '';
				novoPrazo = '';
				abrirForm = false;
				await carregar();
			} else {
				erro = d.erro ?? 'Não foi possível criar a tarefa.';
			}
		} catch {
			erro = 'Sem conexão. A tarefa não foi criada.';
		} finally {
			criando = false;
		}
	}

	function data(iso: string) {
		return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', {
			day: '2-digit',
			month: 'short'
		});
	}
</script>

<svelte:head>
	<title>Tarefas · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Tarefas</h1>
			<p class="sub">O que ficou combinado nas reuniões e quem cuida de cada coisa.</p>
		</header>

		{#if erro && carregou}<Aviso tom="erro">{erro}</Aviso>{/if}
		{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

		<div class="barra">
			<Segmentos
				opcoes={OPCOES_FILTRO}
				valor={filtro}
				rotuloGrupo="Mostrar"
				aoTrocar={(v) => {
					filtro = v;
					filtrar();
				}}
			/>
			<Interruptor bind:ligado={somenteMinhas} rotulo="Só as minhas" aoAlternar={filtrar} />
		</div>

		{#if podeCriar}
			{#if !abrirForm}
				<div>
					<Botao variante="secundario" onclick={() => (abrirForm = true)}>Nova tarefa</Botao>
				</div>
				<p class="sub">
					Dica: na tela do {NOME_DO_ASSISTENTE}, "Resumir ata" separa as tarefas da reunião e cria
					todas de uma vez.
				</p>
			{:else}
				<form class="form surgir" onsubmit={criar}>
					<Campo
						id="tarefa-titulo"
						rotulo="O que precisa ser feito"
						bind:valor={novoTitulo}
						obrigatorio
						maxlength="200"
					/>
					<div class="campo">
						<label for="tarefa-desc">Detalhes (opcional)</label>
						<textarea id="tarefa-desc" rows="2" maxlength="2000" bind:value={novoDescricao}
						></textarea>
					</div>
					<div class="grade">
						<div class="campo">
							<label for="tarefa-resp">Responsável</label>
							<select id="tarefa-resp" bind:value={novoResponsavel}>
								<option value="">Ninguém ainda</option>
								{#each pessoas as p (p.id)}
									<option value={p.id}>{p.nome}</option>
								{/each}
							</select>
						</div>
						<Campo id="tarefa-prazo" tipo="date" rotulo="Prazo (opcional)" bind:valor={novoPrazo} />
						<div class="campo">
							<label for="tarefa-grupo">Subgrupo</label>
							<select id="tarefa-grupo" bind:value={novoGrupo}>
								{#if criaSemGrupo}<option value="">Equipe toda</option>{/if}
								{#each gruposDoForm as g (g.id)}
									<option value={g.id}>{g.name}</option>
								{/each}
							</select>
						</div>
					</div>
					<div class="acoes">
						<Botao tipo="submit" carregando={criando}>Criar tarefa</Botao>
						<Botao variante="texto" desabilitado={criando} onclick={() => (abrirForm = false)}>
							Cancelar
						</Botao>
					</div>
				</form>
			{/if}
		{/if}

		{#if carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando tarefas" />
		{:else if erro && !carregou}
			<FalhaAoCarregar icone="tarefas" oQue="as tarefas" motivo={erro} aoTentar={abrir} />
		{:else if tarefas.length === 0}
			<Vazio
				aguia={filtro === 'aberta' ? 'asas' : undefined}
				icone="tarefas"
				titulo={filtro === 'aberta' ? 'Nenhuma tarefa aberta' : 'Nenhuma tarefa aqui'}
				texto={filtro === 'aberta'
					? 'Tudo em dia por aqui.'
					: 'Tente trocar o filtro acima para ver outras tarefas.'}
			/>
		{:else}
			<ul class="lista">
				{#each tarefas as t (t.id)}
					{@const atrasada = t.status === 'aberta' && t.prazo !== null && t.prazo < hoje}
					<li class="item" class:feita={t.status !== 'aberta'}>
						<div class="info">
							<strong>{t.titulo}</strong>
							{#if t.descricao}<p class="sub">{t.descricao}</p>{/if}
							<p class="meta">
								{t.responsavel ? t.responsavel.nome : 'Sem responsável'}
								{#if t.prazo}
									· <span class:atrasada>{atrasada ? 'Atrasada — ' : 'Prazo '}{data(t.prazo)}</span>
								{/if}
								{#if t.grupo}
									· {t.grupo.nome}{/if}
								{#if t.origem === 'ata'}
									· da ata{/if}
								{#if t.status === 'concluida'}
									· concluída{:else if t.status === 'cancelada'}
									· cancelada{/if}
							</p>
						</div>
						<div class="acoes">
							{#if t.podeConcluir && t.status === 'aberta'}
								<Botao
									tamanho="compacto"
									carregando={salvandoId === t.id}
									onclick={() => mudar(t, 'concluida')}
								>
									Concluir
								</Botao>
							{:else if t.podeConcluir && t.status === 'concluida'}
								<Botao
									variante="texto"
									tamanho="compacto"
									carregando={salvandoId === t.id}
									onclick={() => mudar(t, 'aberta')}
								>
									Reabrir
								</Botao>
							{/if}
							{#if t.podeEditar && t.status === 'aberta'}
								<Botao
									variante="texto"
									tamanho="compacto"
									desabilitado={salvandoId === t.id}
									onclick={() => mudar(t, 'cancelada')}
								>
									Cancelar
								</Botao>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>

<style>
	.sub,
	.meta {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}
	.barra {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--esp-3);
		flex-wrap: wrap;
	}
	.form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
	}
	.grade {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: var(--esp-3);
	}
	.campo {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.campo label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}
	.acoes {
		display: flex;
		gap: var(--esp-2);
		flex-wrap: wrap;
		align-items: center;
	}
	.lista {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
	.item {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--esp-3);
		flex-wrap: wrap;
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}
	.item.feita strong {
		text-decoration: line-through;
		color: var(--cor-texto-2);
	}
	.info {
		flex: 1;
		min-width: 200px;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.atrasada {
		color: var(--cor-erro);
		font-weight: 700;
	}
</style>
