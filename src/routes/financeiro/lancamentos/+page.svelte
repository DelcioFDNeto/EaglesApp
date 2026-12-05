<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import CardKpi from '$ui/CardKpi.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import LancarFlutuante from '$lib/financeiro/LancarFlutuante.svelte';
	import ListaLancamentos from '$lib/financeiro/ListaLancamentos.svelte';
	import {
		baixarCsv,
		buscarCategorias,
		buscarEventos,
		buscarGrupos,
		buscarMovimentacoes,
		type EventoResumo,
		type GrupoResumo,
		type RespostaMovimentacoes
	} from '$lib/financeiro/cliente';
	import { formatarCentavos } from '$shared/financeiro/dinheiro';
	import {
		diaDe,
		ehMes,
		limitesDoMes,
		mesDe,
		rotuloMes,
		somarMeses
	} from '$shared/financeiro/meses';
	import { formatarPrestacaoWhatsapp } from '$shared/financeiro/prestacao';
	import type { CategoriaFinanceira } from '$shared/financeiro/tipos';

	type Filtros = {
		tipo: string;
		categoriaId: string;
		responsavelId: string;
		eventoId: string;
		grupoId: string;
	};
	const SEM_FILTROS: Filtros = {
		tipo: '',
		categoriaId: '',
		responsavelId: '',
		eventoId: '',
		grupoId: ''
	};

	const ESCOPO_ROTULO: Record<string, string> = {
		all: 'Livro-caixa completo dos Eagles',
		group: 'Movimentações do seu grupo e suas contribuições',
		own: 'Suas contribuições registradas'
	};

	const mesAtual = mesDe(new Date());
	const mes = $derived.by(() => {
		const pedido = page.url.searchParams.get('mes');
		return ehMes(pedido) && pedido <= mesAtual ? pedido : mesAtual;
	});
	const anterior = $derived(somarMeses(mes, -1));
	const proximo = $derived(somarMeses(mes, 1));

	/** `Dezembro de 2026` */
	function mesPorExtenso(m: string): string {
		const texto = rotuloMes(m).replace('/', ' de ');
		return texto.charAt(0).toUpperCase() + texto.slice(1);
	}

	let filtros = $state<Filtros>({ ...SEM_FILTROS });
	let rascunho = $state<Filtros>({ ...SEM_FILTROS });
	let filtrosAbertos = $state(false);
	const quantosFiltros = $derived(Object.values(filtros).filter(Boolean).length);

	let resposta = $state<RespostaMovimentacoes | null>(null);
	let erro = $state<string | null>(null);
	let pedidoAtual = 0;

	const permissoes = $derived(resposta?.permissoesFinanceiro ?? null);
	const resumo = $derived(resposta?.resumo ?? null);
	const resultadoCents = $derived(resumo ? resumo.arrecadadoCents - resumo.despesasCents : 0);

	function parametros(): URLSearchParams {
		const { inicio, fim } = limitesDoMes(mes);
		const params = new URLSearchParams({
			de: diaDe(inicio),
			ate: diaDe(new Date(fim.getTime() - 1))
		});
		for (const [chave, valor] of Object.entries(filtros)) if (valor) params.set(chave, valor);
		return params;
	}

	/** `limpar`: mês ou filtro novo mostram o esqueleto; depois de salvar, a lista fica. */
	async function carregar(limpar: boolean) {
		const n = ++pedidoAtual;
		if (limpar) resposta = null;
		erro = null;
		try {
			const r = await buscarMovimentacoes(parametros());
			if (n === pedidoAtual) resposta = r;
		} catch (e) {
			if (n === pedidoAtual) erro = e instanceof Error ? e.message : 'Não foi possível carregar.';
		}
	}

	$effect(() => {
		// Recarrega quando o mês ou um filtro muda.
		void mes;
		void { ...filtros };
		untrack(() => carregar(true));
	});

	// ---- Filtros -------------------------------------------------------------------

	let categorias = $state<CategoriaFinanceira[]>([]);
	let eventos = $state<EventoResumo[]>([]);
	let grupos = $state<GrupoResumo[]>([]);
	let opcoesCarregadas = false;

	async function abrirFiltros() {
		rascunho = { ...filtros };
		filtrosAbertos = true;
		if (opcoesCarregadas) return;
		opcoesCarregadas = true;
		const [c, e, g] = await Promise.all([
			buscarCategorias().catch(() => []),
			buscarEventos().catch(() => []),
			buscarGrupos().catch(() => [])
		]);
		categorias = c;
		eventos = [...e].sort((a, b) => b.startsAt.localeCompare(a.startsAt));
		grupos = g;
	}

	function aplicarFiltros() {
		filtros = { ...rascunho };
		filtrosAbertos = false;
	}

	function limparFiltros() {
		rascunho = { ...SEM_FILTROS };
		filtros = { ...SEM_FILTROS };
		filtrosAbertos = false;
	}

	// ---- Exportar e compartilhar ---------------------------------------------------

	let exportando = $state(false);

	async function exportarCsv() {
		exportando = true;
		try {
			const blob = await baixarCsv(parametros());
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `prestacao-de-contas-eagles-${mes}.csv`;
			a.click();
			URL.revokeObjectURL(url);
			toasts.sucesso('CSV exportado.');
		} catch (e) {
			toasts.erro(e instanceof Error ? e.message : 'Não foi possível exportar o CSV.');
		} finally {
			exportando = false;
		}
	}

	function compartilharWhatsapp() {
		if (!resumo) return;
		const titulo = filtros.eventoId
			? (eventos.find((e) => e.id === filtros.eventoId)?.title ?? 'Eagles')
			: filtros.grupoId
				? (grupos.find((g) => g.id === filtros.grupoId)?.name ?? 'Eagles')
				: 'Eagles';
		const texto = formatarPrestacaoWhatsapp({ titulo, resumo, periodo: rotuloMes(mes) });
		window.open(
			`https://wa.me/?text=${encodeURIComponent(texto)}`,
			'_blank',
			'noopener,noreferrer'
		);
	}
</script>

<svelte:head>
	<title>Lançamentos · Financeiro · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha tela-lancamentos">
		<a href="/financeiro" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Financeiro</span>
		</a>

		<header class="cabecalho-tela">
			<h1>Lançamentos</h1>
			{#if resposta}<p class="sub">{ESCOPO_ROTULO[resposta.escopoVisibilidade]}</p>{/if}
		</header>

		<nav class="mes-nav" aria-label="Mês dos lançamentos">
			<a
				class="seta"
				href={`?mes=${anterior}`}
				aria-label={`Mês anterior: ${mesPorExtenso(anterior)}`}
				data-sveltekit-replacestate
				data-sveltekit-noscroll
			>
				<Icone nome="chevron_esquerda" tamanho={20} />
			</a>
			<h2 class="mes-rotulo">{mesPorExtenso(mes)}</h2>
			{#if proximo <= mesAtual}
				<a
					class="seta"
					href={`?mes=${proximo}`}
					aria-label={`Próximo mês: ${mesPorExtenso(proximo)}`}
					data-sveltekit-replacestate
					data-sveltekit-noscroll
				>
					<Icone nome="chevron_direita" tamanho={20} />
				</a>
			{:else}
				<span class="seta inativa" aria-hidden="true">
					<Icone nome="chevron_direita" tamanho={20} />
				</span>
			{/if}
		</nav>

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{:else if !resposta || !resumo}
			<Esqueleto variante="lista" linhas={5} rotulo="Carregando os lançamentos" />
		{:else}
			<section class="totais" aria-label="Totais do mês">
				<CardKpi rotulo="Entrou" valor={formatarCentavos(resumo.arrecadadoCents)} tom="sucesso" />
				<CardKpi
					rotulo="Saiu"
					valor={formatarCentavos(resumo.despesasCents)}
					detalhe={resumo.pendentesAprovacaoCents > 0
						? `${formatarCentavos(resumo.pendentesAprovacaoCents)} aguardando aprovação`
						: undefined}
				/>
				<CardKpi
					rotulo="Resultado"
					valor={formatarCentavos(resultadoCents)}
					tom={resultadoCents < 0 ? 'negativo' : 'padrao'}
					class="resultado"
				/>
			</section>

			<div class="ferramentas">
				<Botao variante="secundario" tamanho="compacto" onclick={abrirFiltros}>
					{quantosFiltros > 0 ? `Filtros (${quantosFiltros})` : 'Filtros'}
				</Botao>
				{#if permissoes?.veTudo}
					<!-- A prestação de contas é da equipe: só quem vê tudo a compartilha. -->
					<Botao variante="texto" tamanho="compacto" onclick={compartilharWhatsapp}>
						Resumo para o WhatsApp
					</Botao>
				{/if}
				<Botao variante="texto" tamanho="compacto" carregando={exportando} onclick={exportarCsv}>
					Exportar CSV
				</Botao>
			</div>

			{#if resposta.movimentacoes.length === 0}
				<Vazio
					aguia="asas"
					titulo={quantosFiltros > 0
						? 'Nenhum lançamento com estes filtros'
						: `Nenhum lançamento em ${rotuloMes(mes).replace('/', ' de ')}`}
					descricao={quantosFiltros > 0
						? 'Tire um filtro ou veja outro mês.'
						: 'O que entrar ou sair neste mês aparece aqui.'}
				/>
			{:else}
				<ListaLancamentos
					movimentacoes={resposta.movimentacoes}
					podeEstornar={!!permissoes?.podeEstornar}
					aoMudar={() => carregar(false)}
				/>
			{/if}
		{/if}
	</div>
</main>

<Gaveta bind:aberta={filtrosAbertos} titulo="Filtros">
	<div class="filtros">
		<div class="campo-select">
			<label for="filtro-tipo">Tipo</label>
			<select id="filtro-tipo" bind:value={rascunho.tipo}>
				<option value="">Entradas e saídas</option>
				<option value="entrada">Só entradas</option>
				<option value="saida">Só saídas</option>
			</select>
		</div>
		<div class="campo-select">
			<label for="filtro-categoria">Categoria</label>
			<select id="filtro-categoria" bind:value={rascunho.categoriaId}>
				<option value="">Todas</option>
				{#each categorias as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
			</select>
		</div>
		<div class="campo-select">
			<label for="filtro-responsavel">Responsável</label>
			<select id="filtro-responsavel" bind:value={rascunho.responsavelId}>
				<option value="">Todos</option>
				{#each resposta?.responsaveis ?? [] as r (r.id)}<option value={r.id}>{r.nome}</option
					>{/each}
			</select>
		</div>
		<div class="campo-select">
			<label for="filtro-evento">Evento</label>
			<select id="filtro-evento" bind:value={rascunho.eventoId}>
				<option value="">Todos</option>
				{#each eventos as e (e.id)}<option value={e.id}>{e.title}</option>{/each}
			</select>
		</div>
		{#if grupos.length > 0}
			<div class="campo-select">
				<label for="filtro-grupo">Subgrupo</label>
				<select id="filtro-grupo" bind:value={rascunho.grupoId}>
					<option value="">Todos</option>
					{#each grupos as g (g.id)}<option value={g.id}>{g.name}</option>{/each}
				</select>
			</div>
		{/if}
		<div class="acoes-filtros">
			<Botao largura="cheia" onclick={aplicarFiltros}>Aplicar</Botao>
			<Botao variante="texto" largura="cheia" onclick={limparFiltros}>Limpar filtros</Botao>
		</div>
	</div>
</Gaveta>

<LancarFlutuante aoSalvar={() => carregar(false)} />

<style>
	/* Espaço para o [+] não cobrir o último lançamento. */
	.tela-lancamentos {
		padding-bottom: 88px;
	}

	.mes-nav {
		display: grid;
		grid-template-columns: var(--toque-min) 1fr var(--toque-min);
		align-items: center;
		gap: var(--esp-2);
	}

	.mes-rotulo {
		text-align: center;
		font-size: var(--texto-lg);
		font-weight: 700;
	}

	.seta {
		display: inline-grid;
		place-items: center;
		width: var(--toque-min);
		height: var(--toque-min);
		border-radius: var(--raio);
		color: var(--cor-texto-2);
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.seta:active {
		transform: scale(0.93);
	}

	@media (hover: hover) and (pointer: fine) {
		a.seta:hover {
			background: var(--cor-superficie-2);
			color: var(--cor-texto);
		}
	}

	.seta.inativa {
		opacity: 0.3;
	}

	.totais {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-2);
	}

	.totais :global(.resultado) {
		grid-column: 1 / -1;
	}

	@media (min-width: 720px) {
		.totais {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.totais :global(.resultado) {
			grid-column: auto;
		}
	}

	.ferramentas {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.filtros {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.campo-select {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.campo-select label {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.acoes-filtros {
		display: grid;
		gap: var(--esp-2);
		padding-top: var(--esp-2);
	}
</style>
