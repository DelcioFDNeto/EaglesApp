<script lang="ts">
	import { onMount, tick, type Component, type Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Abas from '$ui/Abas.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import { quandoParar } from '$ui/quando-parar';
	import { carregamento } from '$lib/carregamento.svelte';
	import Elenco from '$lib/draft/Elenco.svelte';
	import { EstadoDoDraft } from '$lib/draft/estado.svelte';
	import Times from '$lib/draft/Times.svelte';
	import type { DraftSalvo, PessoaDraft } from '$lib/draft/tipos';
	import { toasts } from '$lib/toasts.svelte';

	/**
	 * O Draft: em que time caí, quem é a equipe e a montagem. A primeira aba vem na página; a mesa,
	 * a carta aberta, a comparação, a avaliação e a cena da revelação baixam quando alguém precisa.
	 */
	type Aba = 'times' | 'elenco' | 'montar';

	const estado = new EstadoDoDraft();
	const tela = carregamento({
		buscar: estado.buscar,
		mostrar: estado.mostrar,
		// Com uma carta aberta ou a mesa em uso, quem está nela não troca de lugar.
		podeAtualizar: () => !porCima && aba !== 'montar'
	});
	const itens = $derived([
		{ valor: 'times' as const, rotulo: 'Times' },
		{ valor: 'elenco' as const, rotulo: 'Elenco' },
		{ valor: 'montar' as const, rotulo: 'Montar' }
	]);
	const aba = $derived<Aba>(
		itens.find((i) => i.valor === page.url.searchParams.get('aba'))?.valor ?? 'times'
	);
	/** O Draft do link do convite. */
	const pedido = $derived(page.url.searchParams.get('draft'));

	/** Uma aba só é montada quando alguém entra nela, e daí em diante fica como estava. */
	let visitadas = $state<Record<Aba, boolean>>({ times: false, elenco: false, montar: false });
	$effect(() => {
		visitadas[aba] = true;
	});

	async function irPara(nova: Aba) {
		if (nova === aba) return;
		const url = new URL(page.url);
		if (nova === 'times') url.searchParams.delete('aba');
		else url.searchParams.set('aba', nova);
		await goto(url, { replaceState: true, keepFocus: true, noScroll: true });
	}

	// --- O que abre por cima ---------------------------------------------------------------------

	type Peca = 'carta' | 'comparar' | 'avaliar' | 'cena' | 'montar';
	const baixar: Record<Peca, () => Promise<{ default: Component<any> }>> = {
		carta: () => import('$lib/draft/CartaAberta.svelte'),
		comparar: () => import('$lib/draft/Comparador.svelte'),
		avaliar: () => import('$lib/draft/Avaliar.svelte'),
		cena: () => import('$lib/draft/Palco.svelte'),
		montar: () => import('$lib/draft/Montar.svelte')
	};
	const pecas = $state.raw<Partial<Record<Peca, Component<any>>>>({});
	let porCima = $state.raw<{ peca: Peca; props: Record<string, unknown> } | null>(null);
	let revelando = $state<string | null>(null);
	let elenco: Elenco | undefined = $state();
	let naMesa = $state.raw<DraftSalvo | null>(null);

	async function abrir(peca: Peca, props: Record<string, unknown>) {
		try {
			pecas[peca] ??= (await baixar[peca]()).default;
			porCima = { peca, props };
		} catch {
			toasts.erro('Não foi possível abrir. Confira a internet e tente de novo.');
		}
	}

	const fechar = () => (porCima = null);

	/** Muda a cada "Tentar de novo" na mesa que não baixou. */
	let tentativas = $state(0);

	function abrirCarta(id: string, origem: HTMLElement, ids: string[]) {
		const lista = ids.map((x) => estado.porId.get(x)).filter((p): p is PessoaDraft => Boolean(p));
		void abrir('carta', { lista, inicial: id, origem });
	}

	async function comparar(id: string) {
		fechar();
		await irPara('elenco');
		await tick();
		elenco?.comecarComparacao(id);
	}

	async function revelar(draft: DraftSalvo, apresentar = false) {
		revelando = draft.id;
		await abrir('cena', { draft, apresentar, aoVer: () => estado.marcarVisto(draft.id) });
		revelando = null;
	}

	async function abrirNaMesa(draft: DraftSalvo) {
		// Um objeto novo a cada pedido: abrir o mesmo Draft duas vezes desfaz o que se mexeu.
		naMesa = { ...draft };
		await irPara('montar');
		window.scrollTo({ top: 0 });
	}

	onMount(async () => {
		await tela.carregar();
		// O próximo toque costuma ser numa carta ou na revelação: ficam prontas enquanto se olha.
		const adiantar = () => {
			void baixar.carta().catch(() => {});
			if (estado.salvos.length) void baixar.cena().catch(() => {});
		};
		quandoParar(adiantar);
	});
</script>

<svelte:head>
	<title>Draft · Eagles</title>
</svelte:head>

{#snippet painel(valor: Aba, conteudo: Snippet)}
	<div
		id="draft-painel-{valor}"
		class="pilha"
		role="tabpanel"
		aria-labelledby="draft-aba-{valor}"
		hidden={aba !== valor}
	>
		{#if visitadas[valor] || aba === valor}{@render conteudo()}{/if}
	</div>
{/snippet}

{#snippet abaTimes()}
	<Times
		{estado}
		{pedido}
		{revelando}
		aoRevelar={revelar}
		aoAvaliar={() => abrir('avaliar', { fila: estado.porAvaliar.map((p) => p.id) })}
		aoMontar={() => irPara('montar')}
		aoAbrirCarta={abrirCarta}
		aoAbrirNaMesa={abrirNaMesa}
	/>
{/snippet}

{#snippet abaElenco()}
	<Elenco
		bind:this={elenco}
		{estado}
		aoAbrirCarta={abrirCarta}
		aoComparar={(ids) =>
			abrir('comparar', {
				pessoas: ids.map((id) => estado.porId.get(id)).filter(Boolean)
			})}
	/>
{/snippet}

{#snippet abaMontar()}
	{#key tentativas}
		{#await baixar.montar()}
			<Esqueleto variante="cartoes" linhas={3} rotulo="Abrindo a mesa" />
		{:then { default: Montar }}
			<Montar {estado} draft={naMesa} aoRevelar={revelar} aoVerTimes={() => irPara('times')} />
		{:catch}
			<FalhaAoCarregar
				icone="draft"
				oQue="a mesa"
				motivo="Confira a internet e tente de novo. Se não abrir, recarregue a página."
				aoTentar={async () => (tentativas += 1)}
			/>
		{/await}
	{/key}
{/snippet}

<main class="conteudo largo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Draft</h1>
			<p class="sub">Descubra em que time você caiu e no que cada um da equipe é bom.</p>
		</header>

		<Abas
			{itens}
			ativa={aba}
			rotuloLista="Partes do Draft"
			idBase="draft"
			cheia
			aoTrocar={irPara}
		/>

		{#if tela.erro && tela.carregou}<Aviso tom="erro">{tela.erro}</Aviso>{/if}
		{#if tela.carregando}
			<Esqueleto variante="cartoes" linhas={4} rotulo="Abrindo o Draft" />
		{:else if !tela.carregou}
			<FalhaAoCarregar icone="draft" oQue="o Draft" motivo={tela.erro} aoTentar={tela.carregar} />
		{:else}
			{@render painel('times', abaTimes)}
			{@render painel('elenco', abaElenco)}
			{@render painel('montar', abaMontar)}
		{/if}
	</div>
</main>

{#if porCima}
	{@const { peca, props } = porCima}
	{@const Peca = pecas[peca]}
	{#if peca === 'carta'}
		<Peca
			{...props}
			euId={estado.euId}
			podeAbrirFicha={estado.podeAbrirFicha}
			podeComparar={estado.pessoas.length > 1}
			aoAvaliar={(id: string) => abrir('avaliar', { fila: [id] })}
			aoComparar={comparar}
			aoFechar={() => {
				// Trocada por outra (avaliar, por exemplo), ela já saiu: não fecha a que entrou.
				if (porCima?.peca === 'carta') fechar();
			}}
		/>
	{:else if peca === 'cena'}
		<Peca {...props} pessoas={estado.porId} euId={estado.euId} aoFechar={fechar} />
	{:else if peca === 'avaliar'}
		<Peca {...props} {estado} aoFechar={fechar} />
	{:else}
		<Peca {...props} aoFechar={fechar} />
	{/if}
{/if}

<style>
	/* `.pilha` é flex e venceria o `hidden`. */
	.pilha[hidden] {
		display: none;
	}
</style>
