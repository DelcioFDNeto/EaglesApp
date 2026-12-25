<script lang="ts">
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Icone from '$ui/Icone.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { inclinacao3d } from '$lib/hall/efeitos';
	import { movimentoReduzido } from '$lib/transicoes';
	import { toasts } from '$lib/toasts.svelte';
	import { ATRIBUTOS } from '$shared/atributos';
	import {
		filtrarElenco,
		NAIPES,
		naipesDe,
		ORDEM_DOS_NAIPES,
		ordenarElenco,
		type FiltroDoElenco,
		type Naipe,
		type OrdemDoElenco
	} from '$shared/draft';
	import CartaDraft from './CartaDraft.svelte';
	import NaipeIcone from './NaipeIcone.svelte';
	import { corDoNaipe } from './naipes';
	import type { EstadoDoDraft } from './estado.svelte';

	/**
	 * Todo mundo em cartas. A barra de naipes filtra com um toque e ensina o que cada símbolo quer
	 * dizer; tocar numa carta a abre. Em "Comparar", o toque escolhe.
	 */
	let {
		estado,
		aoAbrirCarta,
		aoComparar
	}: {
		estado: EstadoDoDraft;
		/** `lista` é a ordem em que a pessoa está vendo as cartas, para passar de uma à outra. */
		aoAbrirCarta: (id: string, origem: HTMLElement, lista: string[]) => void;
		aoComparar: (ids: string[]) => void;
	} = $props();

	const MAX_COMPARAR = 3;
	/** As que cabem na primeira tela: são as distribuídas ao abrir. */
	const NA_MAO = 12;

	const semNenhum: FiltroDoElenco = { busca: '', grupo: 'todos', soMembros: true, naipe: 'todos' };
	const temMembros = $derived(estado.pessoas.some((p) => p.ehMembro));

	let filtro = $state<FiltroDoElenco>({ ...semNenhum });
	let ordem = $state<OrdemDoElenco>('nome');
	let ajustando = $state(false);
	let escolhendo = $state(false);
	let escolhidos = $state<string[]>([]);
	/** As cartas são distribuídas uma vez; filtrar e voltar à aba mostra na hora. */
	let distribuindo = $state(!movimentoReduzido());

	const real = $derived({ ...filtro, soMembros: filtro.soMembros && temMembros });
	const visiveis = $derived(ordenarElenco(filtrarElenco(estado.pessoas, real), ordem));

	/** Quantos há de cada naipe com o resto do filtro como está. */
	const contagem = $derived.by(() => {
		const n = new Map<Naipe | 'sem', number>();
		for (const p of filtrarElenco(estado.pessoas, { ...real, naipe: 'todos' })) {
			const naipes = naipesDe(p.atributos);
			for (const x of naipes.length ? naipes : (['sem'] as const)) n.set(x, (n.get(x) ?? 0) + 1);
		}
		return n;
	});
	const ajustes = $derived(
		Number(filtro.grupo !== 'todos') + Number(!filtro.soMembros) + Number(ordem !== 'nome')
	);
	const explicacao = $derived.by(() => {
		if (filtro.naipe === 'todos') return '';
		if (filtro.naipe === 'sem') return 'Ainda sem as quatro notas.';
		return NAIPES[filtro.naipe].explica;
	});
	// Avaliada a última que faltava, a lista de "sem avaliação" acaba: volta todo mundo.
	$effect(() => {
		if (filtro.naipe === 'sem' && !contagem.get('sem')) filtro = { ...filtro, naipe: 'todos' };
	});
	const quantas = $derived(`${visiveis.length} ${visiveis.length === 1 ? 'pessoa' : 'pessoas'}`);

	function filtrar(mudanca: Partial<FiltroDoElenco>) {
		distribuindo = false;
		filtro = { ...filtro, ...mudanca };
	}

	function tocar(id: string, origem: HTMLElement) {
		if (!escolhendo) {
			aoAbrirCarta(
				id,
				origem,
				visiveis.map((p) => p.id)
			);
			return;
		}
		if (escolhidos.includes(id)) escolhidos = escolhidos.filter((x) => x !== id);
		else if (escolhidos.length < MAX_COMPARAR) escolhidos = [...escolhidos, id];
		else toasts.aviso(`Dá para comparar até ${MAX_COMPARAR} pessoas de cada vez.`);
	}

	/** Chamado também pela carta aberta: a pessoa dela já entra escolhida. */
	export function comecarComparacao(id?: string) {
		distribuindo = false;
		escolhendo = true;
		if (id && !escolhidos.includes(id)) escolhidos = [...escolhidos, id].slice(-MAX_COMPARAR);
	}

	function pararComparacao() {
		escolhendo = false;
		escolhidos = [];
	}
</script>

<div class="naipes" role="group" aria-label="Filtrar por naipe">
	{#each ORDEM_DOS_NAIPES as naipe (naipe)}
		{@const ligado = filtro.naipe === naipe}
		<button
			type="button"
			class="naipe"
			style="--cor: {corDoNaipe(naipe)}"
			aria-pressed={ligado}
			onclick={() => filtrar({ naipe: ligado ? 'todos' : naipe })}
		>
			<NaipeIcone {naipe} tamanho="22px" />
			<span>{NAIPES[naipe].rotulo}</span>
			<strong>{contagem.get(naipe) ?? 0}</strong>
		</button>
	{/each}
</div>

<Campo
	id="busca-elenco"
	tipo="search"
	rotulo="Buscar por nome, apelido ou ponto forte"
	placeholder="Ex.: Ana, corrida, memória"
	limpavel
	autocomplete="off"
	bind:valor={() => filtro.busca, (busca) => filtrar({ busca })}
/>

<div class="linha">
	<button
		type="button"
		class="ajustar"
		aria-expanded={ajustando}
		aria-controls="ajustes-do-elenco"
		onclick={() => (ajustando = !ajustando)}
	>
		Filtrar e ordenar
		{#if ajustes}<span class="marca">{ajustes}</span>{/if}
		<Icone nome="chevron_direita" tamanho={16} />
	</button>
	{#if !escolhendo && estado.pessoas.length > 1}
		<Botao variante="secundario" tamanho="compacto" onclick={() => comecarComparacao()}>
			Comparar
		</Botao>
	{/if}
</div>

<div id="ajustes-do-elenco" hidden={!ajustando}>
	<div class="campos">
		<div class="campo">
			<label for="elenco-quem">Mostrar</label>
			<select
				id="elenco-quem"
				value={filtro.soMembros ? 'membros' : 'todos'}
				onchange={(e) => filtrar({ soMembros: e.currentTarget.value === 'membros' })}
			>
				<option value="membros">Só membros</option>
				<option value="todos">Todos, com recorrentes e visitantes</option>
			</select>
		</div>
		{#if estado.subgrupos.length}
			<div class="campo">
				<label for="elenco-grupo">Subgrupo</label>
				<select
					id="elenco-grupo"
					value={filtro.grupo}
					onchange={(e) => filtrar({ grupo: e.currentTarget.value })}
				>
					<option value="todos">Todos os subgrupos</option>
					{#each estado.subgrupos as g (g.id)}<option value={g.id}>{g.nome}</option>{/each}
					<option value="sem">Sem subgrupo</option>
				</select>
			</div>
		{/if}
		<div class="campo">
			<label for="elenco-ordem">Ordem</label>
			<select
				id="elenco-ordem"
				value={ordem}
				onchange={(e) => {
					distribuindo = false;
					ordem = e.currentTarget.value as OrdemDoElenco;
				}}
			>
				<option value="nome">Alfabética</option>
				<option value="media">Média, da maior para a menor</option>
				{#each ATRIBUTOS as a (a.chave)}<option value={a.chave}>{a.rotulo}</option>{/each}
			</select>
		</div>
	</div>
</div>

<p class="quantas" role="status">
	<strong>{quantas}</strong>
	{explicacao}
	{#if filtro.naipe === 'todos' && contagem.get('sem')}
		<button type="button" class="link" onclick={() => filtrar({ naipe: 'sem' })}>
			{contagem.get('sem')} sem avaliação
		</button>
	{:else if filtro.naipe !== 'todos'}
		<button type="button" class="link" onclick={() => filtrar({ naipe: 'todos' })}>
			Ver todos os naipes
		</button>
	{/if}
</p>

{#if visiveis.length === 0}
	<Vazio
		icone="busca"
		titulo="Ninguém com esses filtros"
		texto="Tente outro nome ou volte a ver todo mundo."
	>
		<Botao variante="secundario" onclick={() => filtrar({ ...semNenhum, soMembros: false })}>
			Limpar filtros
		</Botao>
	</Vazio>
{:else}
	<ul class="cartas tema-escuro" class:distribuindo>
		{#each visiveis as p, i (p.id)}
			{@const posicao = escolhidos.indexOf(p.id)}
			<li
				style:--i={distribuindo && i < NA_MAO ? i : undefined}
				class:na-mao={distribuindo && i < NA_MAO}
				onanimationend={(e) => {
					// A foto da carta também termina a sua animação e avisa até aqui.
					if (e.target !== e.currentTarget) return;
					if (i === Math.min(NA_MAO, visiveis.length) - 1) distribuindo = false;
				}}
			>
				<button
					type="button"
					class="carta-botao"
					class:apagada={escolhendo && posicao === -1 && escolhidos.length === MAX_COMPARAR}
					aria-pressed={escolhendo ? posicao !== -1 : undefined}
					use:inclinacao3d={{ maxGrausX: 8 }}
					onclick={(e) => tocar(p.id, e.currentTarget)}
				>
					<CartaDraft pessoa={p} />
					<span class="brilho" aria-hidden="true"></span>
					{#if posicao !== -1}
						<span class="escolhida" aria-hidden="true"><Icone nome="check" tamanho={16} /></span>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
{/if}

{#if escolhendo}
	<div class="bandeja" data-no-rodape>
		<p role="status">
			{#if escolhidos.length < 2}
				Toque em {escolhidos.length ? 'mais uma ou duas cartas' : 'duas ou três cartas'}.
			{:else}
				{escolhidos.length} cartas escolhidas.
			{/if}
		</p>
		<Botao
			tamanho="compacto"
			desabilitado={escolhidos.length < 2}
			onclick={() => aoComparar(escolhidos)}
		>
			Comparar
		</Botao>
		<Botao variante="texto" tamanho="compacto" onclick={pararComparacao}>Cancelar</Botao>
	</div>
{/if}

<style>
	.naipes {
		display: grid;
		/* A quarta é "Coordenação", a palavra mais comprida. */
		grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.32fr) minmax(0, 1fr);
		gap: 6px;
	}

	.naipe {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 3px;
		min-width: 0;
		padding: 10px 2px 8px;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto);
		font: inherit;
		line-height: 1.15;
		cursor: pointer;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			background-color var(--transicao),
			border-color var(--transicao);
	}

	.naipe span {
		max-width: 100%;
		color: var(--cor-texto-2);
		font-size: clamp(0.625rem, 2.9vw, var(--texto-sm));
		hyphens: auto;
	}

	.naipe strong {
		font-size: var(--texto-base);
	}

	.naipe:active {
		transform: scale(0.96);
	}

	.naipe[aria-pressed='true'] {
		border-color: var(--cor);
		background: color-mix(in srgb, var(--cor) 16%, var(--cor-superficie));
	}

	.naipe[aria-pressed='true'] span {
		color: var(--cor-texto);
		font-weight: 600;
	}

	.ajustar {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--toque-min);
		padding: 0;
		border: 0;
		background: none;
		color: var(--cor-texto-2);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.ajustar :global(svg) {
		transition: transform var(--dur-rapida) var(--ease-saida);
	}

	.ajustar[aria-expanded='true'] :global(svg) {
		transform: rotate(90deg);
	}

	.marca {
		min-width: 22px;
		padding: 1px 6px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		color: var(--cor-texto);
		font-size: var(--texto-xs);
		text-align: center;
	}

	.campos {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
		gap: var(--esp-3);
		padding-block: var(--esp-1) var(--esp-3);
	}

	.campo {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.campo label {
		font-size: var(--texto-sm);
		font-weight: 600;
	}

	.linha {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		min-height: var(--toque-min);
	}

	.quantas,
	.bandeja p {
		margin: 0;
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
	}

	.quantas strong {
		color: var(--cor-texto);
	}

	.link {
		padding: 6px 2px;
		border: 0;
		background: none;
		color: var(--cor-marca);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	.cartas {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
		gap: var(--esp-3) var(--esp-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (min-width: 720px) {
		.cartas {
			grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
			gap: var(--esp-4);
		}
	}

	/* As que estão longe da tela não custam nada até chegarem perto. A folga em volta é para a
	   carta que inclina com o mouse não ser cortada na borda. */
	.cartas li {
		content-visibility: auto;
		contain-intrinsic-size: auto 160px;
		margin: -6px;
		padding: 6px;
	}

	.na-mao {
		content-visibility: visible;
		animation: distribuir 420ms var(--ease-saida) calc(var(--i) * 30ms) backwards;
	}

	@keyframes distribuir {
		from {
			opacity: 0;
			transform: translateY(56px) rotate(5deg) scale(0.92);
		}
	}

	.carta-botao {
		position: relative;
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: 7% / 5%;
		background: none;
		cursor: pointer;
		transform: perspective(700px) rotateX(var(--tilt-rx, 0deg)) rotateY(var(--tilt-ry, 0deg))
			scale(var(--tilt-escala, 1));
		transition:
			transform var(--tilt-dur, var(--dur-toque)) var(--ease-saida),
			opacity var(--transicao);
	}

	.carta-botao:active {
		transform: scale(0.96);
	}

	.carta-botao[aria-pressed='true'] {
		outline: 3px solid var(--cor-marca);
		outline-offset: 1px;
	}

	.apagada {
		opacity: 0.45;
	}

	/* O reflexo anda com o mouse. */
	.brilho {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: radial-gradient(
			circle at var(--brilho-x, 50%) var(--brilho-y, 30%),
			rgb(255 255 255 / 0.28),
			transparent 46%
		);
		opacity: var(--tilt-ativo, 0);
		transition: opacity 200ms ease;
		pointer-events: none;
	}

	.escolhida {
		position: absolute;
		right: 6px;
		bottom: 6px;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--cor-marca);
		color: var(--cor-sobre-marca);
	}

	.bandeja {
		position: sticky;
		z-index: 6;
		bottom: calc(var(--altura-barra, 0px) + env(safe-area-inset-bottom, 0px) + var(--esp-3));
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		padding: var(--esp-2) var(--esp-2) var(--esp-2) var(--esp-4);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie-elevada);
		box-shadow: var(--sombra-3);
		animation: surgir var(--dur-entrada) var(--ease-saida) both;
	}

	.bandeja p {
		flex: 1;
	}

	@media (prefers-reduced-motion: reduce) {
		.na-mao {
			animation: none;
		}

		.bandeja {
			animation: surgir-opacidade 140ms ease both;
		}
	}
</style>
