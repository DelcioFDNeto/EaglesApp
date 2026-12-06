<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Abas from '$ui/Abas.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { buscarFotoUrl } from '$lib/api';
	import { sessao } from '$lib/sessao.svelte';
	import { ErroHall, anosPublicados, listarTrofeus } from '$lib/hall/api';
	import EstanteGeral from '$lib/hall/EstanteGeral.svelte';
	import type { TrofeuApi } from '$shared/hall/tipos';

	type Aba = 'trofeus' | 'premios';
	type Visao = 'geral' | 'detalhe';

	const ABAS: { valor: Aba; rotulo: string }[] = [
		{ valor: 'trofeus', rotulo: 'Troféus' },
		{ valor: 'premios', rotulo: 'Eagles Awards' }
	];
	const VISOES: { valor: Visao; rotulo: string }[] = [
		{ valor: 'geral', rotulo: 'Geral' },
		{ valor: 'detalhe', rotulo: 'Detalhe' }
	];
	const FALHA = 'Não foi possível carregar. Tente de novo.';

	// O estado da tela fica na URL: voltar, recarregar ou compartilhar o link abre no mesmo lugar.
	const aba = $derived<Aba>(page.url.searchParams.get('aba') === 'premios' ? 'premios' : 'trofeus');
	const visao = $derived<Visao>(
		page.url.searchParams.get('visao') === 'detalhe' ? 'detalhe' : 'geral'
	);

	let semAcesso = $state(false);

	let trofeus = $state<TrofeuApi[]>([]);
	// Da `url` da API (autenticada) para a URL local da imagem já baixada.
	const imagens = new SvelteMap<string, string>();
	let podeGerenciarApi = $state<boolean | null>(null);
	let carregandoTrofeus = $state(true);
	let erroTrofeus = $state<string | null>(null);

	let anos = $state<number[]>([]);
	let carregandoAnos = $state(true);
	let erroAnos = $state<string | null>(null);
	// Fora do estado reativo: só evita pedir os anos de novo a cada visita à aba.
	let anosPedidos = false;

	// Só decide o que mostrar; quem decide o que a pessoa pode fazer é o servidor.
	const podeGerenciar = $derived(
		podeGerenciarApi ?? (sessao.dados?.permissoes ?? []).includes('hall.manage')
	);

	/** Troca de aba ou de visão substitui a entrada do histórico; abrir um troféu empilha. */
	function irPara(mudancas: Record<string, string | null>, empilhar = false) {
		const url = new URL(page.url);
		for (const [chave, valor] of Object.entries(mudancas)) {
			if (valor === null) url.searchParams.delete(chave);
			else url.searchParams.set(chave, valor);
		}
		void goto(url, { replaceState: !empilhar, keepFocus: true, noScroll: true });
	}

	function abrirTrofeu(id: string) {
		irPara({ visao: 'detalhe', t: id }, true);
	}

	function trocarAba(nova: Aba) {
		irPara({ aba: nova === 'trofeus' ? null : nova });
	}

	function trocarVisao(nova: Visao) {
		irPara({ visao: nova === 'geral' ? null : nova });
	}

	function mensagemDe(e: unknown): string {
		return e instanceof ErroHall ? e.message : FALHA;
	}

	async function carregarTrofeus() {
		carregandoTrofeus = true;
		erroTrofeus = null;
		try {
			const r = await listarTrofeus();
			trofeus = r.trofeus;
			podeGerenciarApi = r.podeGerenciar;
			carregarImagens(r.trofeus);
		} catch (e) {
			if (e instanceof ErroHall && e.status === 403) semAcesso = true;
			else erroTrofeus = mensagemDe(e);
		} finally {
			carregandoTrofeus = false;
		}
	}

	// As imagens vêm depois da estante: o troféu aparece na hora, e o quadro ganha a arte quando
	// ela chega (até lá, só o passe-partout).
	function carregarImagens(lista: TrofeuApi[]) {
		for (const t of lista) {
			const url = t.arte?.url;
			if (!url || imagens.has(url)) continue;
			void buscarFotoUrl(url).then((local) => {
				if (local) imagens.set(url, local);
			});
		}
	}

	async function carregarAnos() {
		anosPedidos = true;
		carregandoAnos = true;
		erroAnos = null;
		try {
			anos = await anosPublicados();
		} catch (e) {
			if (e instanceof ErroHall && e.status === 403) semAcesso = true;
			else erroAnos = mensagemDe(e);
		} finally {
			carregandoAnos = false;
		}
	}

	onMount(() => {
		void carregarTrofeus();
	});

	$effect(() => {
		if (aba === 'premios' && !anosPedidos) void carregarAnos();
	});
</script>

<svelte:head>
	<title>Hall da Fama · Eagles</title>
</svelte:head>

{#snippet botaoCadastrar()}
	<Botao href="/hall-da-fama/trofeus/novo">Cadastrar troféu</Botao>
{/snippet}

{#snippet botaoCriarPremiacao()}
	<Botao href="/hall-da-fama/premiacoes">Criar premiação</Botao>
{/snippet}

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Hall da Fama</h1>
			<p class="sub">Os troféus da equipe e os destaques do Eagles Awards.</p>
		</header>

		{#if semAcesso}
			<Vazio icone="cadeado" titulo="Você não tem acesso ao Hall da Fama." />
		{:else}
			<Abas itens={ABAS} ativa={aba} rotuloLista="Seções do Hall da Fama" aoTrocar={trocarAba} />

			{#if aba === 'trofeus'}
				<section class="pilha" aria-label="Troféus">
					{#if carregandoTrofeus}
						<Esqueleto variante="cartoes" rotulo="Carregando troféus" />
					{:else if erroTrofeus}
						<Aviso tom="erro">{erroTrofeus}</Aviso>
						<div>
							<Botao variante="secundario" onclick={carregarTrofeus}>Tentar de novo</Botao>
						</div>
					{:else if trofeus.length === 0}
						<Vazio
							aguia={podeGerenciar ? 'mergulho' : 'asas'}
							titulo="A estante ainda está vazia"
							descricao="Quando a equipe ganhar um troféu, ele aparece aqui."
							acao={podeGerenciar ? botaoCadastrar : undefined}
						/>
					{:else}
						<div class="barra">
							<Segmentos
								opcoes={VISOES}
								valor={visao}
								rotuloGrupo="Visão da estante"
								aoTrocar={trocarVisao}
							/>
							{#if podeGerenciar}
								{@render botaoCadastrar()}
							{/if}
						</div>
						{#if visao === 'geral'}
							<EstanteGeral {trofeus} {imagens} aoAbrir={abrirTrofeu} />
						{:else}
							<ul class="lista-simples">
								{#each trofeus as t (t.id)}
									<li>{t.nome} · {t.ano}</li>
								{/each}
							</ul>
						{/if}
					{/if}
				</section>
			{:else}
				<section class="pilha" aria-label="Eagles Awards">
					{#if podeGerenciar}
						<div class="barra barra-fim">
							<a class="link-gerenciar" href="/hall-da-fama/premiacoes">Gerenciar premiações</a>
						</div>
					{/if}
					{#if carregandoAnos}
						<Esqueleto variante="cartoes" rotulo="Carregando premiações" />
					{:else if erroAnos}
						<Aviso tom="erro">{erroAnos}</Aviso>
						<div>
							<Botao variante="secundario" onclick={carregarAnos}>Tentar de novo</Botao>
						</div>
					{:else if anos.length === 0}
						<Vazio
							aguia="asas"
							titulo="Nenhuma premiação publicada"
							descricao="Os vencedores de cada ano aparecem aqui depois da cerimônia."
							acao={podeGerenciar ? botaoCriarPremiacao : undefined}
						/>
					{:else}
						<ul class="lista-simples">
							{#each anos as a (a)}
								<li>Eagles Awards {a}</li>
							{/each}
						</ul>
					{/if}
				</section>
			{/if}
		{/if}
	</div>
</main>

<style>
	.barra {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.barra-fim {
		justify-content: flex-end;
	}

	.link-gerenciar {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
		text-decoration: none;
	}

	.lista-simples {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}
</style>
