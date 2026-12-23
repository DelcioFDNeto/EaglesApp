<script lang="ts">
	import { tick } from 'svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Icone from '$ui/Icone.svelte';
	import { api } from '$lib/api';
	import { toasts } from '$lib/toasts.svelte';
	import {
		MAX_NOME_LIVRE,
		montarListaProvidenciar,
		normalizarNomeLivre,
		type CategoriaDoEvento
	} from '$shared/categorias';
	import { precisaDeOutraPessoa } from '$shared/escala';
	import { linkWhatsapp } from '$shared/whatsapp';
	import ChipDaEscala from './ChipDaEscala.svelte';

	let {
		eventoId,
		titulo,
		inicio,
		ehPg,
		categorias,
		podeGerenciar,
		aoMudar
	}: {
		eventoId: string;
		titulo: string;
		inicio: string;
		ehPg: boolean;
		categorias: CategoriaDoEvento[];
		/** Quem gerencia a escala do evento atribui, remove e envia a lista. */
		podeGerenciar: boolean;
		/** Chamado depois de atribuir ou remover, para a página recarregar. */
		aoMudar: () => void;
	} = $props();

	type Escolha = { responsabilidadeId: string; modo: 'pessoa' | 'nome' };

	let aberta = $state<Escolha | null>(null);
	let pessoas = $state<Array<{ id: string; nome: string }> | null>(null);
	let carregandoPessoas = $state(false);
	let busca = $state('');
	let nomeDigitado = $state('');
	let salvando = $state(false);
	let erro = $state<string | undefined>(undefined);

	const textoLista = $derived(
		montarListaProvidenciar({
			titulo,
			inicio,
			ehPg,
			// Quem não pode fica de fora: a linha vazia mostra que falta alguém.
			categorias: categorias.map((c) => ({
				nome: c.nome,
				nomes: c.itens.filter((i) => !precisaDeOutraPessoa(i.situacao)).map((i) => i.nome)
			}))
		})
	);

	const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

	/** Pessoas que ainda não estão na categoria, filtradas pela busca. */
	function pessoasPara(c: CategoriaDoEvento) {
		const termo = semAcento(busca.trim());
		return (pessoas ?? []).filter(
			(p) =>
				!c.itens.some((i) => i.personId === p.id) && (!termo || semAcento(p.nome).includes(termo))
		);
	}

	async function abrir(responsabilidadeId: string, modo: Escolha['modo']) {
		aberta = { responsabilidadeId, modo };
		busca = '';
		nomeDigitado = '';
		erro = undefined;
		await tick();
		document.getElementById(`${modo}-${responsabilidadeId}`)?.focus();
		if (modo === 'pessoa' && pessoas === null) await carregarPessoas();
	}

	function fechar() {
		aberta = null;
		erro = undefined;
	}

	function fecharComEsc(e: KeyboardEvent) {
		if (e.key === 'Escape') fechar();
	}

	async function carregarPessoas() {
		carregandoPessoas = true;
		try {
			const res = await api.get('/api/pessoas');
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				pessoas = (d.pessoas ?? []).map((p: { id: string; nome: string }) => ({
					id: p.id,
					nome: p.nome
				}));
			} else {
				erro = d.erro ?? 'Não foi possível carregar as pessoas.';
			}
		} catch {
			erro = 'Não foi possível carregar as pessoas. Confira a conexão.';
		} finally {
			carregandoPessoas = false;
		}
	}

	async function atribuir(
		responsabilidadeId: string,
		quem: { personId: string } | { nomeLivre: string }
	) {
		salvando = true;
		erro = undefined;
		try {
			const res = await api.post('/api/escalas', { eventoId, responsabilidadeId, ...quem });
			const d = await res.json().catch(() => ({}));
			if (res.ok) {
				fechar();
				aoMudar();
			} else {
				erro = d.erro ?? 'Não foi possível adicionar.';
			}
		} catch {
			erro = 'Não foi possível adicionar. Confira a conexão.';
		} finally {
			salvando = false;
		}
	}

	function adicionarNome(responsabilidadeId: string) {
		const nome = normalizarNomeLivre(nomeDigitado);
		if (!nome) {
			erro = `Digite um nome de 1 a ${MAX_NOME_LIVRE} caracteres.`;
			return;
		}
		atribuir(responsabilidadeId, { nomeLivre: nome });
	}

	async function remover(item: CategoriaDoEvento['itens'][number]) {
		erro = undefined;
		try {
			const res = await api.delete(`/api/escalas/${item.escalaId}`);
			if (res.ok) {
				aoMudar();
			} else {
				const d = await res.json().catch(() => ({}));
				toasts.erro(d.erro ?? 'Não foi possível remover.');
			}
		} catch {
			toasts.erro('Não foi possível remover. Confira a conexão.');
		}
	}

	async function copiarLista() {
		try {
			await navigator.clipboard.writeText(textoLista);
			toasts.sucesso('Lista copiada.');
		} catch {
			toasts.erro('Não foi possível copiar a lista.');
		}
	}
</script>

<section class="categorias-secao" aria-labelledby="titulo-categorias">
	<div class="cabecalho">
		<h2 id="titulo-categorias">Categorias do encontro</h2>
		{#if podeGerenciar}
			<div class="acoes-lista">
				<Botao
					variante="secundario"
					tamanho="compacto"
					href={linkWhatsapp(textoLista)}
					target="_blank"
					rel="noopener noreferrer"
				>
					Enviar lista no WhatsApp
				</Botao>
				<Botao variante="texto" tamanho="compacto" onclick={copiarLista}>Copiar lista</Botao>
			</div>
		{/if}
	</div>

	<ul class="lista-categorias">
		{#each categorias as c (c.responsabilidadeId)}
			{@const aqui = aberta?.responsabilidadeId === c.responsabilidadeId ? aberta : null}
			<li class="categoria">
				<div class="linha">
					<strong class="nome-categoria">{c.nome}</strong>
					{#if c.itens.length === 0}
						<span class="a-definir">A definir</span>
					{:else}
						<ul class="atribuidos">
							{#each c.itens as item (item.escalaId)}
								<li class="atribuido">
									<span>{item.nome}</span>
									{#if item.situacao}
										<ChipDaEscala status="confirmada" situacao={item.situacao} tamanho="compacto" />
									{/if}
									{#if podeGerenciar}
										<button
											type="button"
											class="remover"
											aria-label={`Remover ${item.nome}`}
											onclick={() => remover(item)}
										>
											<Icone nome="fechar" tamanho={14} />
										</button>
									{/if}
									{#if item.motivoResposta}
										<span class="motivo">Motivo: {item.motivoResposta}</span>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
				</div>

				{#if podeGerenciar && !aqui}
					<div class="acoes-categoria">
						<Botao
							variante="texto"
							tamanho="compacto"
							onclick={() => abrir(c.responsabilidadeId, 'pessoa')}
						>
							Pessoa do app
						</Botao>
						<Botao
							variante="texto"
							tamanho="compacto"
							onclick={() => abrir(c.responsabilidadeId, 'nome')}
						>
							Digitar nome
						</Botao>
					</div>
				{/if}

				{#if aqui}
					<div class="escolha" role="group" aria-label={`Adicionar em ${c.nome}`}>
						{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
						{#if aqui.modo === 'pessoa'}
							<Campo
								id={`pessoa-${c.responsabilidadeId}`}
								rotulo="Buscar pessoa"
								tipo="search"
								autocomplete="off"
								onkeydown={fecharComEsc}
								bind:valor={busca}
							/>
							{#if carregandoPessoas}
								<p class="dica">Carregando pessoas…</p>
							{:else if pessoas}
								{@const opcoes = pessoasPara(c)}
								{#if opcoes.length === 0}
									<p class="dica">Ninguém encontrado com esse nome.</p>
								{:else}
									<ul class="opcoes-pessoas">
										{#each opcoes as p (p.id)}
											<li>
												<button
													type="button"
													class="opcao-pessoa"
													disabled={salvando}
													onclick={() => atribuir(c.responsabilidadeId, { personId: p.id })}
												>
													{p.nome}
												</button>
											</li>
										{/each}
									</ul>
								{/if}
							{/if}
							<Botao variante="texto" tamanho="compacto" onclick={fechar}>Cancelar</Botao>
						{:else}
							<form
								class="form-nome"
								onsubmit={(e) => {
									e.preventDefault();
									adicionarNome(c.responsabilidadeId);
								}}
							>
								<Campo
									id={`nome-${c.responsabilidadeId}`}
									rotulo="Nome"
									ajuda="Para quem não tem cadastro no app, ou “todos”."
									autocomplete="off"
									maxlength={MAX_NOME_LIVRE}
									onkeydown={fecharComEsc}
									bind:valor={nomeDigitado}
								/>
								<div class="acoes-categoria">
									<Botao tipo="submit" tamanho="compacto" carregando={salvando}>Adicionar</Botao>
									<Botao variante="texto" tamanho="compacto" onclick={fechar}>Cancelar</Botao>
								</div>
							</form>
						{/if}
					</div>
				{/if}
			</li>
		{/each}
	</ul>

	{#if podeGerenciar}
		<a href={`/responsabilidades?eventoId=${eventoId}`} class="link-acao">Gerenciar escala</a>
	{/if}
</section>

<style>
	.categorias-secao {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.cabecalho {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.cabecalho h2 {
		font-size: var(--texto-lg);
	}

	.acoes-lista,
	.acoes-categoria {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.lista-categorias,
	.atribuidos,
	.opcoes-pessoas {
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.lista-categorias {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.categoria {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.linha {
		display: grid;
		grid-template-columns: minmax(8rem, 11rem) 1fr;
		align-items: baseline;
		gap: var(--esp-2) var(--esp-3);
	}

	.nome-categoria {
		font-size: var(--texto-sm);
	}

	.a-definir {
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
		font-style: italic;
	}

	.atribuidos {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-1) var(--esp-2);
	}

	.atribuido {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px var(--esp-1);
		font-size: var(--texto-sm);
	}

	.motivo {
		flex-basis: 100%;
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		overflow-wrap: anywhere;
	}

	.remover {
		display: inline-grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: var(--raio-cheio);
		background: transparent;
		color: var(--cor-texto-3);
		cursor: pointer;
	}

	.remover:hover {
		background: var(--cor-superficie-2);
		color: var(--cor-perigo);
	}

	.remover:focus-visible,
	.opcao-pessoa:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.escolha {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding-top: var(--esp-2);
		border-top: 1px dashed var(--cor-linha);
	}

	.opcoes-pessoas {
		display: flex;
		flex-direction: column;
		max-height: 16rem;
		overflow-y: auto;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-sm);
	}

	.opcoes-pessoas li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.opcao-pessoa {
		width: 100%;
		min-height: var(--toque-min);
		padding: var(--esp-2) var(--esp-3);
		border: 0;
		background: transparent;
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		text-align: left;
		cursor: pointer;
	}

	.opcao-pessoa:hover {
		background: var(--cor-superficie-2);
	}

	.form-nome {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.dica {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.link-acao {
		align-self: flex-start;
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}

	@media (max-width: 420px) {
		.linha {
			grid-template-columns: 1fr;
		}
	}
</style>
