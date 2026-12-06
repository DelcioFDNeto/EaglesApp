<script lang="ts">
	import { onMount, untrack } from 'svelte';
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
	import { ErroHall, anosPublicados, buscarResultado, listarTrofeus } from '$lib/hall/api';
	import CardsResultados from '$lib/hall/CardsResultados.svelte';
	import DetalheTrofeu from '$lib/hall/DetalheTrofeu.svelte';
	import EstanteGeral from '$lib/hall/EstanteGeral.svelte';
	import type { EdicaoApi, TrofeuApi } from '$shared/hall/tipos';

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

	let edicao = $state.raw<EdicaoApi | null>(null);
	let erroEdicao = $state<string | null>(null);
	// Só a resposta do último ano pedido vale: trocar de ano rápido não mostra o anterior.
	let pedidoEdicao = 0;

	// O ano da URL, se ele foi publicado; senão, o mais recente.
	const anoEscolhido = $derived.by(() => {
		const daUrl = Number(page.url.searchParams.get('ano'));
		return anos.includes(daUrl) ? daUrl : (anos[0] ?? null);
	});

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

	// O detalhe abre no troféu `t` da URL; sem ele (ou se ele sumiu), no primeiro da estante.
	const indiceDetalhe = $derived(
		Math.max(
			0,
			trofeus.findIndex((t) => t.id === page.url.searchParams.get('t'))
		)
	);

	function mostrarTrofeu(i: number) {
		const id = trofeus[i]?.id;
		if (id) irPara({ t: id });
	}

	// Depois de apagar, fica no troféu que tomou o lugar do apagado (ou volta à estante vazia).
	async function depoisDeApagar() {
		const antes = indiceDetalhe;
		await carregarTrofeus(true);
		const vizinho = trofeus[Math.min(antes, trofeus.length - 1)];
		irPara(vizinho ? { t: vizinho.id } : { t: null, visao: null });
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

	/** `silencioso`: recarrega sem trocar a tela pelo esqueleto (depois de apagar). */
	async function carregarTrofeus(silencioso = false) {
		if (!silencioso) carregandoTrofeus = true;
		erroTrofeus = null;
		try {
			const r = await listarTrofeus();
			trofeus = r.trofeus;
			podeGerenciarApi = r.podeGerenciar;
			carregarImagens(r.trofeus.flatMap((t) => (t.arte ? [t.arte.url] : [])));
		} catch (e) {
			if (e instanceof ErroHall && e.status === 403) semAcesso = true;
			else erroTrofeus = mensagemDe(e);
		} finally {
			carregandoTrofeus = false;
		}
	}

	// As imagens vêm depois da estante: o troféu aparece na hora, e o quadro ganha a arte quando
	// ela chega (até lá, só o passe-partout). As artes vêm todas; as fotos, só as do troféu
	// aberto no detalhe.
	function carregarImagens(urls: string[]) {
		for (const url of urls) {
			if (imagens.has(url)) continue;
			void buscarFotoUrl(url).then((local) => {
				if (local) imagens.set(url, local);
			});
		}
	}

	$effect(() => {
		if (aba !== 'trofeus' || visao !== 'detalhe') return;
		const fotos = trofeus[indiceDetalhe]?.fotos.map((f) => f.url) ?? [];
		untrack(() => carregarImagens(fotos));
	});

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

	async function carregarEdicao(ano: number) {
		const pedido = ++pedidoEdicao;
		erroEdicao = null;
		try {
			const e = await buscarResultado(ano);
			if (pedido !== pedidoEdicao) return;
			edicao = e;
			carregarImagens(
				e.categorias.flatMap((c) =>
					c.registros.flatMap((r) => r.membros.flatMap((m) => (m.fotoUrl ? [m.fotoUrl] : [])))
				)
			);
		} catch (e) {
			if (pedido !== pedidoEdicao) return;
			if (e instanceof ErroHall && e.status === 403) semAcesso = true;
			else erroEdicao = mensagemDe(e);
		}
	}

	function trocarAno(ano: number) {
		irPara({ ano: String(ano) });
	}

	onMount(() => {
		void carregarTrofeus();
	});

	$effect(() => {
		if (aba === 'premios' && !anosPedidos) void carregarAnos();
	});

	$effect(() => {
		if (aba !== 'premios' || anoEscolhido === null) return;
		const ano = anoEscolhido;
		untrack(() => {
			if (edicao?.ano !== ano) void carregarEdicao(ano);
		});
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
							<Botao variante="secundario" onclick={() => carregarTrofeus()}>Tentar de novo</Botao>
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
							<DetalheTrofeu
								{trofeus}
								bind:indice={() => indiceDetalhe, mostrarTrofeu}
								{imagens}
								{podeGerenciar}
								aoApagado={depoisDeApagar}
							/>
						{/if}
					{/if}
				</section>
			{:else}
				<section class="pilha" aria-label="Eagles Awards">
					{#if podeGerenciar || anos.length > 0}
						<div class="barra" class:barra-fim={anos.length === 0}>
							{#if anos.length > 0}
								<label class="campo-ano">
									<span>Ano</span>
									<select
										value={String(anoEscolhido)}
										onchange={(e) => trocarAno(Number(e.currentTarget.value))}
									>
										{#each anos as a (a)}
											<option value={String(a)}>{a}</option>
										{/each}
									</select>
								</label>
							{/if}
							{#if podeGerenciar}
								<a class="link-gerenciar" href="/hall-da-fama/premiacoes">Gerenciar premiações</a>
							{/if}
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
					{:else if erroEdicao}
						<Aviso tom="erro">{erroEdicao}</Aviso>
						<div>
							<Botao
								variante="secundario"
								onclick={() => anoEscolhido !== null && carregarEdicao(anoEscolhido)}
								>Tentar de novo</Botao
							>
						</div>
					{:else if !edicao || edicao.ano !== anoEscolhido}
						<Esqueleto variante="cartoes" rotulo="Carregando os resultados" />
					{:else}
						<CardsResultados {edicao} {imagens} />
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

	.campo-ano {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.campo-ano select {
		width: auto;
		min-width: 7.5rem;
	}
</style>
