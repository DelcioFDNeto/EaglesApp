<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import { pedirSeExistir, pedirSePuder } from '$lib/pedir';
	import { toasts } from '$lib/toasts.svelte';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';

	const grupoId = page.params.id ?? '';

	let grupo = $state<any>(null);
	let membros: any[] = $state([]);
	let movimentacao: any[] = $state([]);
	let permissoes = $state({
		podeEditar: false,
		podeArquivar: false,
		podeTransferir: false,
		podeTirarDeTodos: false,
		podeVerPessoas: false
	});
	let naoExiste = $state(false);
	let mensagem = $state<string | undefined>(undefined);

	// Editar
	let editando = $state(false);
	let edNome = $state('');
	let edDescricao = $state('');
	let salvando = $state(false);

	// Arquivar
	let confirmandoArquivo = $state(false);
	let arquivando = $state(false);

	// Mover integrantes
	let selecionados = $state<string[]>([]);
	let destinos = $state<Array<{ id: string; name: string }>>([]);
	let destino = $state('');
	let motivo = $state('');
	let movendo = $state(false);

	const STATUS_ROTULO: Record<string, string> = {
		visitante: 'Visitante',
		recorrente: 'Recorrente',
		membro: 'Membro',
		conselheiro: 'Membro',
		lider: 'Membro'
	};

	/** Valor do seletor que significa "tirar de todos os PGs". */
	const SEM_PG = '__sem_pg__';

	const tela = carregamento({
		buscar: async () => {
			const data = await pedirSeExistir<any>(api.get(`/api/grupos/${grupoId}`));
			if (!data) return null;
			const todos = data.permissoes?.podeTransferir
				? await pedirSePuder<any>(api.get('/api/grupos'))
				: null;
			return { ...data, todos: todos?.grupos ?? [] };
		},
		mostrar: (data) => {
			naoExiste = !data;
			if (!data) return;
			grupo = data.grupo;
			membros = data.membros ?? [];
			movimentacao = data.movimentacao ?? [];
			permissoes = data.permissoes ?? permissoes;
			selecionados = selecionados.filter((id) => membros.some((m) => m.id === id));
			destinos = data.todos.filter((g: any) => g.id !== grupoId);
		}
	});
	onMount(tela.carregar);

	function rotuloStatus(s: string | null | undefined) {
		return STATUS_ROTULO[s ?? 'visitante'] ?? s ?? 'Visitante';
	}

	function abrirEdicao() {
		edNome = grupo.name;
		edDescricao = grupo.description ?? '';
		mensagem = undefined;
		editando = true;
	}

	async function salvarEdicao(e: SubmitEvent) {
		e.preventDefault();
		if (!edNome.trim()) {
			tela.erro = 'Dê um nome ao subgrupo.';
			return;
		}
		const novo = { name: edNome.trim(), description: edDescricao.trim() || null };
		salvando = true;
		tela.erro = undefined;
		try {
			const res = await api.patch(`/api/grupos/${grupoId}`, novo);
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				if (d.mensagem) toasts.sucesso(d.mensagem);
				editando = false;
				// Já aparece: a releitura pode demorar.
				grupo = { ...grupo, ...novo };
				void tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível salvar.';
			}
		} catch {
			tela.erro = 'Sem conexão. Nada foi salvo.';
		} finally {
			salvando = false;
		}
	}

	async function alternarArquivo(arquivar: boolean) {
		arquivando = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.patch(`/api/grupos/${grupoId}`, { arquivado: arquivar });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				confirmandoArquivo = false;
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível mudar o subgrupo.';
			}
		} catch {
			tela.erro = 'Sem conexão. Nada mudou.';
		} finally {
			arquivando = false;
		}
	}

	function alternarSelecao(id: string) {
		selecionados = selecionados.includes(id)
			? selecionados.filter((x) => x !== id)
			: [...selecionados, id];
	}

	async function mover() {
		if (selecionados.length === 0 || !destino) return;
		movendo = true;
		tela.erro = undefined;
		mensagem = undefined;
		try {
			const res = await api.post('/api/grupos/transferencias', {
				pessoas: selecionados,
				paraGrupoId: destino === SEM_PG ? null : destino,
				motivo: motivo.trim() || null
			});
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				mensagem = d.mensagem;
				if (d.mensagem) toasts.sucesso(d.mensagem);
				selecionados = [];
				destino = '';
				motivo = '';
				await tela.carregar();
			} else {
				tela.erro = d.erro ?? 'Não foi possível mover.';
			}
		} catch {
			tela.erro = 'Sem conexão. Ninguém foi movido.';
		} finally {
			movendo = false;
		}
	}

	function data(iso: string) {
		return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
	}

	function descreverMovimento(mv: any) {
		if (mv.tipo === 'chegou') return mv.outroGrupo ? `chegou de ${mv.outroGrupo}` : 'chegou';
		return mv.outroGrupo ? `foi para ${mv.outroGrupo}` : 'saiu dos subgrupos';
	}
</script>

<svelte:head>
	<title>{grupo?.name || 'Subgrupo'} · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<a href="/grupos" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Subgrupos</span>
		</a>

		{#if editando}
			<form class="painel" onsubmit={salvarEdicao}>
				<h1>Editar subgrupo</h1>
				<Campo
					id="nome-pg"
					rotulo="Nome do subgrupo"
					bind:valor={edNome}
					obrigatorio
					maxlength="100"
				/>
				<div class="campo-texto">
					<label for="desc-pg">Descrição</label>
					<textarea id="desc-pg" bind:value={edDescricao} rows="3" maxlength="500"></textarea>
				</div>
				<div class="botoes">
					<Botao tipo="submit" carregando={salvando}>Salvar</Botao>
					<Botao variante="texto" desabilitado={salvando} onclick={() => (editando = false)}>
						Cancelar
					</Botao>
				</div>
			</form>
		{:else}
			<header>
				<div class="topo">
					<h1>{grupo?.name ?? (naoExiste ? 'Subgrupo não encontrado' : 'Subgrupo')}</h1>
					{#if grupo?.arquivado}<span class="arquivado">Arquivado</span>{/if}
				</div>
				{#if grupo?.description}<p class="sub">{grupo.description}</p>{/if}
				{#if grupo && (permissoes.podeEditar || permissoes.podeArquivar)}
					<div class="botoes">
						{#if permissoes.podeEditar}
							<Botao variante="secundario" onclick={abrirEdicao}>Editar subgrupo</Botao>
						{/if}
						{#if permissoes.podeArquivar}
							{#if grupo.arquivado}
								<Botao
									variante="secundario"
									carregando={arquivando}
									onclick={() => alternarArquivo(false)}
								>
									Reativar subgrupo
								</Botao>
							{:else if !confirmandoArquivo}
								<Botao variante="texto" onclick={() => (confirmandoArquivo = true)}>
									Arquivar subgrupo
								</Botao>
							{/if}
						{/if}
					</div>
				{/if}
			</header>
		{/if}

		{#if confirmandoArquivo && grupo && !grupo.arquivado}
			<div class="confirmar" role="group" aria-labelledby="titulo-arquivar">
				<h2 id="titulo-arquivar">Arquivar {grupo.name}?</h2>
				<p class="sub">
					O subgrupo sai das listas e não recebe mais ninguém. Os eventos e o histórico de quem
					passou por ele ficam guardados, e você pode reativá-lo depois. Só dá para arquivar um
					subgrupo vazio e sem eventos marcados.
				</p>
				<div class="botoes">
					<Botao
						variante="destrutivo"
						carregando={arquivando}
						onclick={() => alternarArquivo(true)}
					>
						Arquivar
					</Botao>
					<Botao
						variante="texto"
						desabilitado={arquivando}
						onclick={() => (confirmandoArquivo = false)}
					>
						Manter
					</Botao>
				</div>
			</div>
		{/if}

		{#if tela.erro && tela.carregou}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if mensagem}
			<Aviso tom="sucesso">{mensagem}</Aviso>
		{/if}

		{#if naoExiste}
			<p class="sub">
				Confira o endereço ou escolha um na <a href="/grupos">lista de subgrupos</a>.
			</p>
		{:else if tela.carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando subgrupo" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="grupos"
				oQue="o subgrupo"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else}
			<div class="grupo-resumo">
				<p class="contagem tabular">
					{membros.length}
					{membros.length === 1 ? 'integrante' : 'integrantes'}
				</p>
			</div>

			<div class="cabecalho-secao">
				<h2>Integrantes</h2>
				{#if permissoes.podeTransferir && membros.length > 0}
					<span class="dica">Marque quem vai mudar de subgrupo</span>
				{/if}
			</div>

			{#if membros.length === 0}
				<Vazio
					aguia="mergulho"
					icone="grupos"
					titulo="Nenhum integrante ainda"
					texto="Este subgrupo ainda não tem integrantes vinculados."
				/>
			{:else}
				<ul class="lista-membros">
					{#each membros as m (m.id)}
						<li class="membro-item" class:marcado={selecionados.includes(m.id)}>
							{#if permissoes.podeTransferir}
								<input
									type="checkbox"
									class="marcar"
									checked={selecionados.includes(m.id)}
									onchange={() => alternarSelecao(m.id)}
									aria-label={`Selecionar ${m.nome} para mudar de subgrupo`}
								/>
							{/if}
							<div class="membro-info">
								<div class="membro-topo">
									{#if permissoes.podeVerPessoas}
										<a class="nome" href={`/pessoas/${m.id}`}>{m.nome}</a>
									{:else}
										<strong>{m.nome}</strong>
									{/if}
									{#each m.cargos ?? [] as cargo (cargo.chave)}
										<span class="cargo-chip cargo-{cargo.chave}">{cargo.nome}</span>
									{/each}
								</div>
								{#if (!m.cargos || m.cargos.length === 0) && m.funcao && m.funcao !== 'membro' && m.funcao !== 'visitante'}
									<span class="funcao">{m.funcao}</span>
								{/if}
								{#if m.whatsapp}
									<span class="contato">
										<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
											<path
												d="M3.5 2.5h2.2l1 2.8-1.4 1.1a8.5 8.5 0 0 0 4.3 4.3l1.1-1.4 2.8 1v2.2a1 1 0 0 1-1 1A10 10 0 0 1 2.5 3.5a1 1 0 0 1 1-1z"
												fill="none"
												stroke="currentColor"
												stroke-width="1.3"
												stroke-linejoin="round"
											/>
										</svg>
										{m.whatsapp}
									</span>
								{/if}
							</div>
							<span class="status-chip chip-{m.status || 'visitante'}">
								{rotuloStatus(m.status)}
							</span>
						</li>
					{/each}
				</ul>

				{#if selecionados.length > 0}
					<section class="painel mover" data-no-rodape aria-labelledby="titulo-mover">
						<h2 id="titulo-mover">
							Mover {selecionados.length}
							{selecionados.length === 1 ? 'pessoa' : 'pessoas'}
						</h2>
						<div class="campo-texto">
							<label for="destino">Para qual subgrupo</label>
							<select id="destino" bind:value={destino}>
								<option value="" disabled>Escolha o subgrupo</option>
								{#each destinos as g (g.id)}
									<option value={g.id}>{g.name}</option>
								{/each}
								{#if permissoes.podeTirarDeTodos}
									<option value={SEM_PG}>Tirar de todos os subgrupos</option>
								{/if}
							</select>
						</div>
						<div class="campo-texto">
							<label for="motivo-mover">Motivo (opcional, fica no histórico)</label>
							<textarea
								id="motivo-mover"
								bind:value={motivo}
								rows="2"
								maxlength="500"
								placeholder="Ex.: reorganização do semestre"
							></textarea>
						</div>
						<div class="botoes">
							<Botao carregando={movendo} desabilitado={!destino} onclick={mover}>Mover</Botao>
							<Botao variante="texto" desabilitado={movendo} onclick={() => (selecionados = [])}>
								Desmarcar todos
							</Botao>
						</div>
					</section>
				{/if}
			{/if}

			{#if movimentacao.length > 0}
				<h2>Chegadas e saídas recentes</h2>
				<ul class="movimentos">
					{#each movimentacao as mv (mv.id)}
						<li>
							<span class="sinal sinal-{mv.tipo}" aria-hidden="true">
								{mv.tipo === 'chegou' ? '→' : '←'}
							</span>
							<div>
								<span><strong>{mv.pessoa.nome}</strong> {descreverMovimento(mv)}</span>
								<span class="detalhe">
									{data(mv.em)}{#if mv.por}&nbsp;· por {mv.por}{/if}{#if mv.origem === 'ia'}&nbsp;·
										sugestão do {NOME_DO_ASSISTENTE} aceita{/if}
								</span>
								{#if mv.motivo}<span class="motivo">{mv.motivo}</span>{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</div>
</main>

<style>
	header {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.topo {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		margin: 0;
	}

	.arquivado {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		border: 1px solid var(--cor-linha);
	}

	.botoes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
		margin-top: var(--esp-2);
	}

	.painel {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
	}

	/* O painel de mover fica à vista enquanto se marca a lista inteira. */
	.mover {
		border-color: var(--cor-marca);
		position: sticky;
		/* Acima da barra inferior do celular (variável da Moldura; 0 no desktop). */
		bottom: calc(var(--altura-barra, 0px) + env(safe-area-inset-bottom) + var(--esp-3));
		box-shadow: 0 6px 24px color-mix(in srgb, var(--cor-texto) 14%, transparent);
	}

	.confirmar {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
		border: 1px solid var(--cor-erro);
		border-radius: var(--raio-lg);
		background: var(--cor-erro-suave);
	}

	.campo-texto {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-texto label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.grupo-resumo {
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie-2);
		border-radius: var(--raio);
		border: 1px solid var(--cor-linha);
	}

	.contagem {
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto);
	}

	h2 {
		font-size: var(--texto-lg);
	}

	.cabecalho-secao {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.dica {
		font-size: var(--texto-xs);
		color: var(--cor-texto-3);
	}

	.lista-membros {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.membro-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.membro-item.marcado {
		border-color: var(--cor-marca);
		background: var(--cor-marca-suave);
	}

	.marcar {
		flex: none;
		width: 22px;
		height: 22px;
		accent-color: var(--cor-marca);
		cursor: pointer;
	}

	.membro-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.membro-info strong,
	.nome {
		font-size: var(--texto-base);
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.nome {
		color: var(--cor-texto);
		text-decoration: underline;
		text-decoration-color: var(--cor-linha-forte);
		text-underline-offset: 3px;
	}

	.membro-topo {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px 8px;
	}

	.cargo-chip {
		display: inline-flex;
		align-items: center;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
		font-size: 0.6875rem;
		font-weight: 700;
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		border: 1px solid var(--cor-linha);
	}

	.cargo-lider {
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
		border-color: var(--cor-marca);
	}

	.cargo-conselheiro {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		border-color: var(--cor-marca-borda, var(--cor-marca));
	}

	.funcao {
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-marca);
	}

	.contato {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-1);
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.status-chip {
		flex: none;
		padding: 2px 8px;
		border-radius: var(--raio-cheio);
		font-size: var(--texto-xs);
		font-weight: 700;
	}

	.chip-visitante {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		border: 1px solid var(--cor-linha);
	}

	.chip-recorrente {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
		border: 1px solid var(--cor-marca);
	}

	.chip-membro,
	.chip-conselheiro,
	.chip-lider {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
		border: 1px solid var(--cor-sucesso);
	}

	.movimentos {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.movimentos li {
		display: flex;
		gap: var(--esp-3);
		align-items: flex-start;
		font-size: var(--texto-sm);
	}

	.movimentos li > div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.sinal {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--raio-cheio);
		font-weight: 700;
	}

	.sinal-chegou {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.sinal-saiu {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.detalhe {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.motivo {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		font-style: italic;
	}
</style>
