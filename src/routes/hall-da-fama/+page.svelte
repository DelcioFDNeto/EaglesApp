<script lang="ts">
	import { onMount, untrack, type Component } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Abas from '$ui/Abas.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { buscarFotoUrl } from '$lib/api';
	import { sessao } from '$lib/sessao.svelte';
	import { ErroHall, anosPublicados, buscarResultado, listarTrofeus } from '$lib/hall/api';
	import CardsResultados from '$lib/hall/CardsResultados.svelte';
	import { compartilharLink } from '$lib/hall/compartilhar';
	import DetalheTrofeu from '$lib/hall/DetalheTrofeu.svelte';
	import EstanteGeral from '$lib/hall/EstanteGeral.svelte';
	import EstudioVisual from '$lib/hall/EstudioVisual.svelte';
	import { criarVisualEdicao, visualHall } from '$lib/hall/visual.svelte';
	import type { EdicaoApi, TrofeuApi } from '$shared/hall/tipos';
	import type { ConfigVisualHall } from '$shared/hall/visual';

	type Aba = 'trofeus' | 'premios' | 'lideres';
	type Visao = 'geral' | 'detalhe';

	const ABAS: { valor: Aba; rotulo: string }[] = [
		{ valor: 'trofeus', rotulo: 'Troféus' },
		{ valor: 'premios', rotulo: 'Eagles Awards' },
		{ valor: 'lideres', rotulo: 'Líderes' }
	];
	const VISOES: { valor: Visao; rotulo: string }[] = [
		{ valor: 'geral', rotulo: 'Geral' },
		{ valor: 'detalhe', rotulo: 'Detalhe' }
	];
	const FALHA = 'Não foi possível carregar. Tente de novo.';

	// O estado da tela fica na URL: voltar, recarregar ou compartilhar o link abre no mesmo lugar.
	const aba = $derived<Aba>(
		ABAS.find((a) => a.valor === page.url.searchParams.get('aba'))?.valor ?? 'trofeus'
	);
	const visao = $derived<Visao>(
		page.url.searchParams.get('visao') === 'detalhe' ? 'detalhe' : 'geral'
	);

	let semAcesso = $state(false);
	let estudioAberto = $state(false);

	let trofeus = $state<TrofeuApi[]>([]);
	let visuaisTrofeus = $state<Record<string, ConfigVisualHall>>({});
	let anoTrofeuManual = $state<number | null>(null);
	// Da `url` da API (autenticada) para a URL local da imagem já baixada.
	const imagens = new SvelteMap<string, string>();
	let podeGerenciarApi = $state<boolean | null>(null);
	let carregandoTrofeus = $state(true);
	let erroTrofeus = $state<string | null>(null);

	const anosTrofeus = $derived([...new Set(trofeus.map((t) => t.ano))].sort((a, b) => b - a));
	const visualTrofeuAno = criarVisualEdicao((anoSalvo, visual) => {
		const proximo = { ...visuaisTrofeus };
		if (visual) proximo[String(anoSalvo)] = visual;
		else delete proximo[String(anoSalvo)];
		visuaisTrofeus = proximo;
	}, 'trofeus');

	let anos = $state<number[]>([]);
	let carregandoAnos = $state(true);
	let erroAnos = $state<string | null>(null);
	// Fora do estado reativo: só evita pedir os anos de novo a cada visita à aba.
	let anosPedidos = false;

	let edicao = $state.raw<EdicaoApi | null>(null);
	let erroEdicao = $state<string | null>(null);
	// Só a resposta do último ano pedido vale: trocar de ano rápido não mostra o anterior.
	let pedidoEdicao = 0;

	// Visual isolado da edição aberta no Eagles Awards: anos com tema próprio (ex.: Star Wars 2026)
	// continuam no tema daquele ano mesmo quando alguém altera o Estúdio 3D global.
	const visualEdicao = criarVisualEdicao((anoSalvo, visual) => {
		if (edicao && edicao.ano === anoSalvo) {
			edicao = { ...edicao, visual };
		}
	});

	// O ano da URL, se ele foi publicado; senão, o mais recente.
	const anoEscolhido = $derived.by(() => {
		const daUrl = Number(page.url.searchParams.get('ano'));
		return anos.includes(daUrl) ? daUrl : (anos[0] ?? null);
	});

	// Só decide o que mostrar; quem decide o que a pessoa pode fazer é o servidor.
	const podeGerenciar = $derived(
		podeGerenciarApi ?? (sessao.dados?.permissoes ?? []).includes('hall.manage')
	);

	const resumoTrofeus = $derived.by(() => {
		const n = trofeus.length;
		const totalAnos = new Set(trofeus.map((t) => t.ano)).size;
		const tLabel = n === 1 ? 'troféu' : 'troféus';
		const aLabel = totalAnos === 1 ? 'ano' : 'anos';
		return `${n} ${tLabel} · ${totalAnos} ${aLabel}`;
	});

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
	const trofeuAtualDetalhe = $derived(trofeus[indiceDetalhe] ?? null);
	const anoTrofeuFoco = $derived.by(() => {
		if (visao === 'detalhe' && trofeuAtualDetalhe) return trofeuAtualDetalhe.ano;
		if (anoTrofeuManual !== null && anosTrofeus.includes(anoTrofeuManual)) return anoTrofeuManual;
		return anosTrofeus[0] ?? null;
	});

	$effect(() => {
		const alvo = anoTrofeuFoco;
		const salvo = alvo !== null ? (visuaisTrofeus[String(alvo)] ?? null) : null;
		untrack(() => {
			if (visualTrofeuAno.anoEdicao !== alvo) {
				visualTrofeuAno.sincronizarEdicao(alvo, salvo);
			} else if (!visualTrofeuAno.temAjusteLocal) {
				visualTrofeuAno.visualServidor = salvo;
			}
		});
	});

	const rascunhoTrofeuEstante = $derived(
		visualTrofeuAno.anoEdicao !== null && visualTrofeuAno.rascunhoLocal
			? { ano: visualTrofeuAno.anoEdicao, config: visualTrofeuAno.rascunhoLocal }
			: null
	);
	const detalheTrofeuConfig = $derived.by(() => {
		if (!trofeuAtualDetalhe) return visualHall.config;
		if (visualTrofeuAno.anoEdicao === trofeuAtualDetalhe.ano) return visualTrofeuAno.config;
		return visuaisTrofeus[String(trofeuAtualDetalhe.ano)] ?? visualHall.config;
	});
	const detalheTrofeuTemaProprio = $derived(
		trofeuAtualDetalhe !== null &&
			(Boolean(visuaisTrofeus[String(trofeuAtualDetalhe.ano)]) ||
				(visualTrofeuAno.anoEdicao === trofeuAtualDetalhe.ano && visualTrofeuAno.temAjusteLocal))
	);

	function selecionarAnoTrofeuEstudio(alvo: number) {
		anoTrofeuManual = alvo;
		if (visao === 'detalhe') {
			const primeiroDoAno = trofeus.find((t) => t.ano === alvo);
			if (primeiroDoAno && primeiroDoAno.id !== trofeuAtualDetalhe?.id) {
				irPara({ t: primeiroDoAno.id });
			}
		}
	}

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

	// O mural baixa na primeira visita à aba e, daí em diante, fica montado como estava.
	let Mural = $state.raw<Component | null>(null);
	let erroMural = $state(false);

	async function baixarMural() {
		erroMural = false;
		try {
			Mural = (await import('$lib/hall/lideres/HallDosLideres.svelte')).default;
		} catch {
			erroMural = true;
		}
	}

	$effect(() => {
		if (aba === 'lideres') untrack(() => Mural ?? void baixarMural());
	});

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
			visuaisTrofeus = r.visuaisPorAno ?? {};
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
		// Pré-carrega também as fotos dos vizinhos imediatos para a troca ficar instantânea.
		const vizinhos = [
			trofeus[indiceDetalhe],
			trofeus[indiceDetalhe + 1],
			trofeus[indiceDetalhe - 1]
		];
		const fotos = vizinhos.flatMap((t) => t?.fotos.map((f) => f.url) ?? []);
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
			visualEdicao.sincronizarEdicao(e.ano, e.visual);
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

	function compartilharPremiacao() {
		if (anoEscolhido === null || typeof window === 'undefined') return;
		const url = new URL(window.location.href);
		url.searchParams.set('aba', 'premios');
		url.searchParams.set('ano', String(anoEscolhido));
		url.searchParams.delete('visao');
		url.searchParams.delete('t');
		void compartilharLink(`Eagles Awards ${anoEscolhido} · Hall da Fama Eagles`, url.toString());
	}

	onMount(() => {
		void carregarTrofeus();
		void visualHall.sincronizarServidor();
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

<main class="conteudo" style={visualHall.estiloCss}>
	<div class="pilha">
		<header class="cabecalho-tela cabecalho-hall">
			<div>
				<h1>Hall da Fama</h1>
				<p class="sub">Os troféus, os premiados do Eagles Awards e quem já liderou a equipe.</p>
			</div>
			{#if !semAcesso}
				<button
					type="button"
					class="acao-discreta botao-estudio"
					aria-expanded={estudioAberto}
					onclick={() => (estudioAberto = !estudioAberto)}
				>
					<Icone nome="paleta" tamanho={16} />
					<span>Estúdio 3D</span>
				</button>
			{/if}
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
							<div class="barra-esquerda">
								<Segmentos
									opcoes={VISOES}
									valor={visao}
									rotuloGrupo="Visão da estante"
									aoTrocar={trocarVisao}
								/>
								<span class="resumo">{resumoTrofeus}</span>
							</div>
							{#if podeGerenciar}
								{@render botaoCadastrar()}
							{/if}
						</div>
						{#if visao === 'geral'}
							<EstanteGeral
								{trofeus}
								{imagens}
								visuaisPorAno={visuaisTrofeus}
								rascunhoAno={rascunhoTrofeuEstante}
								aoAbrir={abrirTrofeu}
							/>
						{:else}
							<DetalheTrofeu
								{trofeus}
								bind:indice={() => indiceDetalhe, mostrarTrofeu}
								{imagens}
								config={detalheTrofeuConfig}
								temaProprio={detalheTrofeuTemaProprio}
								{podeGerenciar}
								aoApagado={depoisDeApagar}
							/>
						{/if}
					{/if}
				</section>
			{:else if aba === 'premios'}
				<section class="pilha" aria-label="Eagles Awards">
					{#if anos.length > 0}
						<div class="barra">
							<div class="barra-esquerda">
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
								<button
									type="button"
									class="acao-discreta"
									onclick={compartilharPremiacao}
									aria-label="Compartilhar Eagles Awards {anoEscolhido}"
								>
									<Icone nome="compartilhar" tamanho={16} />
									<span>Compartilhar</span>
								</button>
							</div>
							{#if podeGerenciar}
								<div class="acoes-gestao">
									{#if anoEscolhido !== null}
										<a class="link-gerenciar" href="/hall-da-fama/cerimonia/{anoEscolhido}">
											Abrir cerimônia
										</a>
									{/if}
									<a class="link-gerenciar" href="/hall-da-fama/premiacoes">Gerenciar premiações</a>
								</div>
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
						<CardsResultados
							{edicao}
							{imagens}
							config={visualEdicao.config}
							meuPessoaId={sessao.dados?.pessoaId ?? null}
						/>
					{/if}
				</section>
			{:else if erroMural}
				<Aviso tom="erro">{FALHA}</Aviso>
				<div>
					<Botao variante="secundario" onclick={baixarMural}>Tentar de novo</Botao>
				</div>
			{:else if !Mural}
				<Esqueleto variante="cartoes" rotulo="Carregando o mural" />
			{/if}
			{#if Mural}
				<div hidden={aba !== 'lideres'}><Mural /></div>
			{/if}
		{/if}
	</div>
	<EstudioVisual
		bind:aberto={estudioAberto}
		{podeGerenciar}
		contexto="hall"
		controladorEdicao={aba === 'premios'
			? edicao && edicao.ano === anoEscolhido
				? visualEdicao
				: null
			: aba === 'trofeus' && anoTrofeuFoco !== null
				? visualTrofeuAno
				: null}
		escopoInicial={aba === 'premios'
			? 'edicao'
			: aba === 'trofeus' &&
				  visao === 'detalhe' &&
				  anoTrofeuFoco !== null &&
				  Boolean(visuaisTrofeus[String(anoTrofeuFoco)])
				? 'edicao'
				: 'global'}
		anosDisponiveis={aba === 'trofeus'
			? anosTrofeus.map((a) => ({ ano: a, fixo: Boolean(visuaisTrofeus[String(a)]) }))
			: []}
		aoSelecionarAno={aba === 'trofeus' ? selecionarAnoTrofeuEstudio : undefined}
	/>
</main>

<style>
	.barra {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.cabecalho-hall {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--esp-3);
	}

	.botao-estudio {
		border-color: color-mix(in srgb, var(--mod-hall) 42%, var(--cor-linha));
	}

	.barra-esquerda,
	.acoes-gestao {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-3);
	}

	.resumo {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		font-variant-numeric: tabular-nums;
	}

	.acao-discreta {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		touch-action: manipulation;
		transition:
			background-color 150ms var(--ease-saida),
			border-color 150ms var(--ease-saida),
			transform var(--dur-toque) var(--ease-saida);
	}

	@media (hover: hover) {
		.acao-discreta:hover {
			background: var(--cor-superficie-2);
			border-color: var(--cor-linha-forte);
		}
	}

	.acao-discreta:active {
		transform: scale(0.97);
	}

	.acao-discreta:focus-visible {
		outline: 2px solid var(--cor-foco);
		outline-offset: 2px;
	}

	.link-gerenciar {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
		color: var(--cor-marca);
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-thickness: 1.5px;
		transition: opacity 150ms var(--ease-saida);
	}

	@media (hover: hover) {
		.link-gerenciar:hover {
			text-decoration: underline;
			opacity: 0.88;
		}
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
