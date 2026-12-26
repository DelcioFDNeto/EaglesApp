<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Interruptor from '$ui/Interruptor.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { soOUltimo } from '$lib/ordem-dos-pedidos';
	import { pedir } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';

	let grupos: any[] = $state([]);
	let podeGerenciar = $state(false);
	/** A lista na tela é a que foi pedida: com os arquivados, ou sem eles. */
	let carregou = $state(false);
	let erro = $state<string | undefined>(undefined);
	const carregando = $derived(!carregou && !erro);
	let mensagem = $state<string | undefined>(undefined);
	let criando = $state(false);
	let novoNome = $state('');
	let novaDescricao = $state('');
	let mostrarArquivados = $state(false);

	onMount(() => {
		carregarGrupos();
	});

	function filtrar() {
		carregou = false;
		erro = undefined;
		void carregarGrupos();
	}

	const pedirLista = soOUltimo();

	async function carregarGrupos() {
		const vale = pedirLista();
		try {
			const data = await pedir<any>(
				api.get(`/api/grupos${mostrarArquivados ? '?arquivados=1' : ''}`)
			);
			if (!vale()) return;
			grupos = data.grupos ?? [];
			podeGerenciar = Boolean(data.podeGerenciar);
			carregou = true;
			erro = undefined;
		} catch (e) {
			if (vale()) erro = (e as Error).message;
		}
	}

	async function criarGrupo() {
		if (!novoNome.trim()) return;
		const base =
			novoNome
				.trim()
				.normalize('NFD')
				.replace(/[\u0300-\u036f]/g, '')
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-+|-+$/g, '')
				.slice(0, 45) || 'subgrupo';
		let slug = base;
		for (let n = 2; grupos.some((g) => g.slug === slug); n++) slug = `${base}-${n}`;
		criando = true;
		erro = undefined;
		mensagem = undefined;

		try {
			const res = await api.post('/api/grupos', {
				name: novoNome.trim(),
				slug,
				description: novaDescricao.trim() || undefined
			});
			const data = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = 'Subgrupo criado.';
				toasts.sucesso('Subgrupo criado.');
				novoNome = '';
				novaDescricao = '';
				await carregarGrupos();
			} else {
				erro = data.erro ?? 'Não foi possível criar o subgrupo.';
			}
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Você está offline. Tente novamente quando houver conexão.'
					: 'Não foi possível criar o subgrupo.';
		} finally {
			criando = false;
		}
	}
</script>

<svelte:head>
	<title>Subgrupos · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Subgrupos</h1>
			<p class="sub">
				Cada membro participa de um subgrupo por vez. Toque em um subgrupo para ver os integrantes.
			</p>
		</header>

		{#if erro && carregou}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}
		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}

		{#if podeGerenciar}
			<div class="filtro-arquivados">
				<Interruptor
					bind:ligado={mostrarArquivados}
					rotulo="Mostrar subgrupos arquivados"
					aoAlternar={filtrar}
				/>
			</div>
		{/if}

		{#if carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando subgrupos" />
		{:else if !carregou}
			<FalhaAoCarregar icone="grupos" oQue="os subgrupos" motivo={erro} aoTentar={carregarGrupos} />
		{:else}
			{#if grupos.length === 0}
				<Vazio
					aguia="mergulho"
					icone="grupos"
					titulo="Ainda não há subgrupos"
					texto={podeGerenciar
						? 'Crie o primeiro subgrupo abaixo para organizar a equipe.'
						: 'Nenhum subgrupo foi cadastrado ainda.'}
				/>
			{:else}
				<ul class="lista-grupos">
					{#each grupos as g (g.id)}
						<li>
							<a class="grupo-item" href={`/grupos/${g.id}`}>
								<div class="grupo-info">
									<div class="topo-grupo">
										<strong>{g.name}</strong>
										{#if g.archivedAt}<span class="arquivado">Arquivado</span>{/if}
									</div>
									{#if g.description}
										<p class="descricao">{g.description}</p>
									{/if}
									<p class="contagem tabular">
										{g.membroCount}
										{g.membroCount === 1 ? 'membro' : 'membros'}
									</p>
								</div>
								<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
							</a>
						</li>
					{/each}
				</ul>
			{/if}

			{#if podeGerenciar}
				<section class="criar-grupo">
					<h2>Criar novo subgrupo</h2>
					<form
						onsubmit={(e) => {
							e.preventDefault();
							criarGrupo();
						}}
					>
						<Campo id="nome" rotulo="Nome do subgrupo" bind:valor={novoNome} obrigatorio />
						<Campo id="descricao" rotulo="Descrição" bind:valor={novaDescricao} />
						<Botao tipo="submit" largura="cheia" carregando={criando}>Criar subgrupo</Botao>
					</form>
				</section>
			{/if}
		{/if}
	</div>
</main>

<style>
	.filtro-arquivados {
		display: flex;
		align-items: center;
	}

	.arquivado {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		border: 1px solid var(--cor-linha);
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.lista-grupos {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.grupo-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		text-decoration: none;
		color: var(--cor-texto);
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.grupo-item:active {
		transform: scale(0.985);
	}

	@media (hover: hover) and (pointer: fine) {
		.grupo-item:hover {
			border-color: var(--cor-marca-borda);
			background: var(--cor-superficie-2);
			opacity: 1;
		}
	}

	.grupo-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		min-width: 0;
	}

	.topo-grupo {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.topo-grupo strong {
		font-size: var(--texto-base);
		font-weight: 700;
	}

	.descricao {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		margin: 0;
	}

	.contagem {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
		font-weight: 600;
	}

	.criar-grupo {
		margin-top: var(--esp-3);
		padding-top: var(--esp-4);
		border-top: 1px solid var(--cor-linha);
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.criar-grupo h2 {
		font-size: var(--texto-lg);
	}

	@media (prefers-reduced-motion: reduce) {
		.grupo-item:active {
			transform: none;
		}
	}
</style>
