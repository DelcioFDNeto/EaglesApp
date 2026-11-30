<script lang="ts">
	import { onMount } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Marca from '$ui/Marca.svelte';
	import { api } from '$lib/api';

	/**
	 * Tarefas — itens de ação das reuniões (Onda 4). Quem cuida do PG cria e
	 * acompanha; o responsável marca quando concluiu. O servidor decide quem vê.
	 */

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

	let tarefas = $state<Tarefa[]>([]);
	let filtro = $state<'aberta' | 'concluida' | 'todas'>('aberta');
	let somenteMinhas = $state(false);
	let podeCriar = $state(false);
	let criaSemGrupo = $state(false);
	let gruposGerenciaveis = $state<string[] | null>(null);
	let carregando = $state(true);
	let erro = $state<string | undefined>();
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

	onMount(async () => {
		await carregar();
		if (podeCriar) {
			const [rp, rg] = await Promise.all([api.get('/api/pessoas'), api.get('/api/grupos')]);
			if (rp.ok)
				pessoas = ((await rp.json()).pessoas ?? []).map((p: any) => ({ id: p.id, nome: p.nome }));
			if (rg.ok) grupos = (await rg.json()).grupos ?? [];
			if (!criaSemGrupo && gruposDoForm.length > 0) novoGrupo = gruposDoForm[0]!.id;
		}
	});

	async function carregar() {
		erro = undefined;
		try {
			const qs = `?status=${filtro}${somenteMinhas ? '&minhas=1' : ''}`;
			const res = await api.get(`/api/tarefas${qs}`);
			const d = await res.json().catch(() => ({}));
			if (!res.ok) {
				erro = d.erro ?? 'Não foi possível carregar as tarefas.';
				return;
			}
			tarefas = d.tarefas ?? [];
			podeCriar = d.podeCriar;
			criaSemGrupo = d.criaSemGrupo;
			gruposGerenciaveis = d.gruposGerenciaveis;
		} catch {
			erro = 'Sem conexão. Não foi possível carregar as tarefas.';
		} finally {
			carregando = false;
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
				mensagem = d.mensagem;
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
		<header>
			<h1>Tarefas</h1>
			<p class="sub">O que ficou combinado nas reuniões e quem cuida de cada coisa.</p>
		</header>

		{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
		{#if mensagem}<Aviso tom="sucesso">{mensagem}</Aviso>{/if}

		<div class="barra">
			<div class="abas" role="group" aria-label="Mostrar">
				{#each [['aberta', 'Abertas'], ['concluida', 'Concluídas'], ['todas', 'Todas']] as [valor, rotulo] (valor)}
					<button
						type="button"
						class="aba"
						aria-pressed={filtro === valor}
						onclick={() => {
							filtro = valor as typeof filtro;
							carregar();
						}}>{rotulo}</button
					>
				{/each}
			</div>
			<label class="check">
				<input type="checkbox" bind:checked={somenteMinhas} onchange={carregar} />
				Só as minhas
			</label>
		</div>

		{#if podeCriar}
			{#if !abrirForm}
				<div>
					<Botao variante="secundario" onclick={() => (abrirForm = true)}>Nova tarefa</Botao>
				</div>
				<p class="sub">
					Dica: no Assistente, "Resumir ata" separa as tarefas da reunião e cria todas de uma vez.
				</p>
			{:else}
				<form class="form" onsubmit={criar}>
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
						<Botao variante="texto" desabilitado={criando} onclick={() => (abrirForm = false)}
							>Cancelar</Botao
						>
					</div>
				</form>
			{/if}
		{/if}

		{#if carregando}
			<div class="estado">
				<Marca tamanho={44} />
				<p>Carregando…</p>
			</div>
		{:else if tarefas.length === 0}
			<p class="vazio">
				{filtro === 'aberta' ? 'Nenhuma tarefa aberta. Tudo em dia.' : 'Nenhuma tarefa aqui.'}
			</p>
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
								{#if t.grupo}· {t.grupo.nome}{/if}
								{#if t.origem === 'ata'}· da ata{/if}
								{#if t.status === 'concluida'}· concluída{:else if t.status === 'cancelada'}·
									cancelada{/if}
							</p>
						</div>
						<div class="acoes">
							{#if t.podeConcluir && t.status === 'aberta'}
								<Botao carregando={salvandoId === t.id} onclick={() => mudar(t, 'concluida')}
									>Concluir</Botao
								>
							{:else if t.podeConcluir && t.status === 'concluida'}
								<Botao
									variante="texto"
									carregando={salvandoId === t.id}
									onclick={() => mudar(t, 'aberta')}>Reabrir</Botao
								>
							{/if}
							{#if t.podeEditar && t.status === 'aberta'}
								<Botao
									variante="texto"
									desabilitado={salvandoId === t.id}
									onclick={() => mudar(t, 'cancelada')}>Cancelar</Botao
								>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>

<style>
	header {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}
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
	.abas {
		display: flex;
		gap: var(--esp-2);
	}
	.aba {
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha-forte);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
	}
	.aba[aria-pressed='true'] {
		background: var(--cor-marca);
		border-color: var(--cor-marca);
		color: var(--cor-sobre-marca);
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
	}
	.check input {
		width: 20px;
		height: 20px;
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
	}
	.campo select,
	.campo textarea {
		min-height: var(--toque-min);
		padding: var(--esp-2) var(--esp-3);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		font-size: 16px;
		font-family: inherit;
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
	.vazio,
	.estado {
		color: var(--cor-texto-2);
		text-align: center;
		padding: var(--esp-6) var(--esp-4);
	}
	.estado {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--esp-3);
	}
</style>
