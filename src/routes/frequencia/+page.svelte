<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import BarraProgresso from '$ui/BarraProgresso.svelte';
	import Botao from '$ui/Botao.svelte';
	import CardKpi from '$ui/CardKpi.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import GraficoMensal from '$ui/GraficoMensal.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import { carregamento } from '$lib/carregamento.svelte';
	import { pedir } from '$lib/pedir';
	import type { ParaProcurar } from '$shared/acompanhamento';

	type Periodo = 30 | 90 | 365;
	const PERIODOS = [
		{ valor: 30 as Periodo, rotulo: '30 dias' },
		{ valor: 90 as Periodo, rotulo: '3 meses' },
		{ valor: 365 as Periodo, rotulo: '12 meses' }
	] as const;

	let dados = $state<any>(null);
	let periodo = $state<Periodo>(90);
	let selecao = $state<string>('');

	/** Dos últimos 60 dias, sejam quais forem os filtros. */
	const procurar = $derived<ParaProcurar[]>(dados?.procurar ?? []);
	const A_VISTA = 5;
	let todosParaProcurar = $state(false);

	const tituloEscopo = $derived(
		dados?.escopo === 'subgrupo'
			? (dados?.grupo?.nome ?? 'Subgrupo')
			: (dados?.tipoSelecionado?.nome ?? 'Todos os eventos da equipe')
	);

	const subgruposComEventos = $derived(
		(dados?.porSubgrupo ?? []).filter((g: any) => g.chamadas > 0 || g.semChamada > 0)
	);

	function iso(d: Date) {
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	async function buscar(): Promise<any> {
		const ate = new Date();
		const de = new Date(+ate - periodo * 86_400_000);
		const qs = new URLSearchParams({ de: iso(de), ate: iso(ate) });
		if (selecao.startsWith('grupo:')) qs.set('grupo', selecao.slice(6));
		else if (selecao.startsWith('tipo:')) qs.set('tipo', selecao.slice(5));

		const pedido = api.get(`/api/frequencia?${qs}`);
		const res = await pedido.catch(() => null);
		if (res?.status === 400 && !selecao) {
			// Quem cuida de mais de um subgrupo, sem ver a equipe toda, começa pelo primeiro.
			const { grupos } = await res.clone().json();
			if (grupos?.length) {
				selecao = `grupo:${grupos[0].id}`;
				return buscar();
			}
		}
		return pedir(pedido);
	}

	const tela = carregamento({
		buscar,
		mostrar: (d) => {
			dados = d;
			if (selecao) return;
			if (d.escopo === 'subgrupo' && d.grupo) selecao = `grupo:${d.grupo.id}`;
			else if (d.tipoSelecionado) selecao = `tipo:${d.tipoSelecionado.id}`;
			else selecao = 'tipo:todos';
		}
	});
	onMount(tela.carregar);

	const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
	const num = (v: number | null) =>
		v === null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
	const dataCurta = (s: string | null) =>
		s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : null;

	function situacao({ sinal, vezes, ultima }: ParaProcurar): string {
		const quando = ultima && new Date(ultima);
		const dia = quando
			? quando.toLocaleDateString('pt-BR', {
					day: 'numeric',
					month: 'long',
					year: quando.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
				})
			: null;
		if (sinal === 'visitante_pronto') {
			return `Visitante, veio ${vezes} vezes, a última em ${dia}`;
		}
		return dia ? `Última presença em ${dia}` : 'Nenhuma presença registrada';
	}
</script>

<svelte:head>
	<title>Frequência · Eagles</title>
</svelte:head>

<main class="conteudo largo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Frequência</h1>
			<p class="sub">
				Para cuidar de quem está se afastando, não para cobrar. Nos PGs e encontros abertos, contam
				os membros ativos dos Eagles; não responder nunca conta como falta.
			</p>
		</header>

		{#if procurar.length > 0}
			<section class="bloco" aria-labelledby="titulo-procurar">
				<h2 id="titulo-procurar">Vale procurar</h2>
				<p class="legenda">
					Visitantes que vieram 3 vezes ou mais e quem não veio nenhuma vez, nos últimos 60 dias.
				</p>
				<ul class="procurar">
					{#each todosParaProcurar ? procurar : procurar.slice(0, A_VISTA) as p (p.id)}
						<li>
							<div class="linha-nome"><a href={`/pessoas/${p.id}`}>{p.nome}</a></div>
							<span class="detalhe">{situacao(p)}</span>
						</li>
					{/each}
				</ul>
				{#if procurar.length > A_VISTA}
					<div class="ver-mais">
						<Botao
							variante="texto"
							onclick={() => (todosParaProcurar = !todosParaProcurar)}
							aria-expanded={todosParaProcurar}
						>
							{todosParaProcurar ? 'Ver menos' : `Ver mais ${procurar.length - A_VISTA}`}
						</Botao>
					</div>
				{/if}
			</section>
		{/if}

		{#if tela.carregou}
			<div class="filtros" role="group" aria-label="Filtros">
				{#if dados?.podeVerEquipe || (dados?.grupos?.length ?? 0) > 1}
					<label class="filtro-escopo">
						<span class="visualmente-oculto">Encontros</span>
						<select bind:value={selecao} onchange={tela.carregar}>
							{#if dados?.podeVerEquipe}
								<optgroup label="Equipe toda (membros ativos)">
									{#each dados?.tipos ?? [] as t (t.id)}
										<option value={`tipo:${t.id}`}>{t.nome}</option>
									{/each}
									<option value="tipo:todos">Todos os eventos da equipe</option>
								</optgroup>
							{/if}
							{#if (dados?.grupos?.length ?? 0) > 0}
								<optgroup label="Subgrupos">
									{#each dados?.grupos ?? [] as g (g.id)}
										<option value={`grupo:${g.id}`}>{g.nome}</option>
									{/each}
								</optgroup>
							{/if}
						</select>
					</label>
				{/if}

				<Segmentos
					papel="radiogroup"
					opcoes={PERIODOS}
					valor={periodo}
					rotuloGrupo="Período"
					aoTrocar={(v) => {
						periodo = v;
						void tela.carregar();
					}}
				/>
			</div>
		{/if}

		{#if tela.erro && tela.carregou}<Aviso tom="erro">{tela.erro}</Aviso>{/if}

		{#if tela.carregando}
			<Esqueleto variante="inicio" rotulo="Carregando frequência" />
		{:else if !tela.carregou}
			<FalhaAoCarregar
				icone="frequencia"
				oQue="a frequência"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if dados?.escopo === 'equipe' || dados?.escopo === 'subgrupo'}
			{@const c = dados.confirmacao}
			<section
				class="indicadores"
				aria-label="Resumo de {tituloEscopo}"
				class:recarregando={tela.pedindo}
			>
				<CardKpi
					rotulo="Presença"
					valor={pct(dados.taxaPresenca)}
					detalhe={dados.escopo === 'subgrupo' ? 'de quem era do subgrupo' : 'dos membros ativos'}
				/>
				<CardKpi
					rotulo="Chamadas feitas"
					valor={dados.chamadas}
					detalhe={dados.semChamada > 0
						? `${dados.semChamada} encontro(s) sem chamada`
						: 'em todos os encontros'}
				/>
				<CardKpi
					rotulo="Por encontro"
					valor={num(dados.presencaMedia)}
					detalhe="pessoas em média"
				/>
				<CardKpi
					rotulo="Confirmou e veio"
					valor={c.confirmaram > 0 ? `${c.confirmaramEVieram} de ${c.confirmaram}` : '—'}
					detalhe={c.vieramSemConfirmar > 0
						? `${c.vieramSemConfirmar} vieram sem confirmar`
						: 'ninguém veio sem confirmar'}
				/>
			</section>

			{#if dados.chamadas === 0}
				<Vazio
					icone="frequencia"
					titulo="Nenhuma chamada neste período"
					texto={`A frequência aparece depois que alguém registrar quem veio aos encontros de ${tituloEscopo}. Abra o encontro e use a lista de chamada.`}
				/>
			{:else}
				<div class="duas-colunas">
					<section class="bloco">
						<GraficoMensal
							titulo="Presença por mês"
							pontos={dados.evolucao.map((e: any) => ({
								mes: e.mes,
								taxa: e.taxa,
								chamadas: e.chamadas
							}))}
						/>
					</section>

					<section class="bloco" aria-labelledby="titulo-pessoas">
						<h2 id="titulo-pessoas">
							{dados.escopo === 'subgrupo' ? 'Integrantes' : 'Membros ativos'}
						</h2>
						<p class="legenda">Em ordem alfabética. Toque no nome para ver a caminhada.</p>
						<ul class="medidores">
							{#each dados.pessoas as p (p.id)}
								<li>
									<div class="linha-nome">
										<a href={`/pessoas/${p.id}`}>{p.nome}</a>
										<span class="numero tabular">{p.presencas} de {p.esperados}</span>
									</div>
									<BarraProgresso
										valor={p.taxa ?? 0}
										rotulo={`Presença de ${p.nome}`}
										papel="meter"
									/>
									{#if p.faltasSeguidas >= 2}
										<span class="atencao">
											<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
												<circle
													cx="8"
													cy="8"
													r="6.5"
													fill="none"
													stroke="currentColor"
													stroke-width="1.4"
												/>
												<path
													d="M8 4.8v3.6M8 10.8v.4"
													stroke="currentColor"
													stroke-width="1.6"
													stroke-linecap="round"
												/>
											</svg>
											{`Não veio nos últimos ${p.faltasSeguidas} encontros`}{p.ultimaPresenca
												? ` · veio pela última vez em ${dataCurta(p.ultimaPresenca)}`
												: ''}
										</span>
									{:else if p.faltasAvisadas > 0}
										<span class="detalhe">
											{p.faltasAvisadas}
											{p.faltasAvisadas === 1 ? 'falta' : 'faltas'} com resposta "não vou" ou "talvez"
										</span>
									{/if}
								</li>
							{/each}
						</ul>
					</section>
				</div>
			{/if}

			{#if dados.escopo === 'equipe' && dados.eventosDaEquipe?.length > 0}
				<section class="bloco" aria-labelledby="titulo-outros">
					<h2 id="titulo-outros">Outros eventos da equipe</h2>
					<p class="legenda">
						Resumo dos demais tipos de encontro no período. Escolha o tipo no filtro acima para ver
						em detalhe.
					</p>
					<div class="tabela-wrap">
						<table>
							<thead>
								<tr>
									<th scope="col">Tipo</th>
									<th scope="col">Eventos</th>
									<th scope="col">Com chamada</th>
									<th scope="col">Pessoas por evento</th>
								</tr>
							</thead>
							<tbody>
								{#each dados.eventosDaEquipe as t (t.tipo)}
									<tr>
										<td>{t.tipo}</td>
										<td class="tabular">{t.eventos}</td>
										<td class="tabular">{t.chamadas}</td>
										<td class="tabular">{num(t.presencaMedia)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</section>
			{/if}

			{#if dados.escopo === 'equipe' && subgruposComEventos.length > 0}
				<section class="bloco" aria-labelledby="titulo-subgrupos" class:recarregando={tela.pedindo}>
					<h2 id="titulo-subgrupos">Encontros por subgrupo</h2>
					<ul class="medidores">
						{#each subgruposComEventos as g (g.grupo.id)}
							<li>
								<div class="linha-nome">
									<button
										type="button"
										class="link"
										onclick={() => ((selecao = `grupo:${g.grupo.id}`), tela.carregar())}
									>
										{g.grupo.nome}
									</button>
									<span class="numero tabular">{pct(g.taxaPresenca)}</span>
								</div>
								<BarraProgresso
									valor={g.taxaPresenca ?? 0}
									rotulo={`Presença em ${g.grupo.nome}`}
									papel="meter"
								/>
								<span class="detalhe">
									{g.chamadas}
									{g.chamadas === 1 ? 'chamada' : 'chamadas'}{#if g.presencaMedia !== null}
										· {num(g.presencaMedia)} pessoas por encontro{/if}{#if g.semChamada > 0}
										· {g.semChamada} sem chamada{/if}
								</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		{/if}
	</div>
</main>

<style>
	.legenda {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		max-width: 70ch;
	}

	.filtros {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-3);
	}

	.filtro-escopo select {
		width: auto;
		min-width: 220px;
	}

	/* --- Indicadores --- */

	.indicadores {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-2);
	}

	@media (min-width: 760px) {
		.indicadores {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	.detalhe {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.recarregando {
		opacity: 0.55;
		transition: opacity var(--transicao);
	}

	/* --- Blocos --- */

	.duas-colunas {
		display: flex;
		flex-direction: column;
		gap: var(--esp-6);
	}

	@media (min-width: 1180px) {
		.duas-colunas {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-items: start;
		}
	}

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.bloco h2 {
		font-size: var(--texto-lg);
	}

	/* --- Vale procurar e lista de medidores --- */

	.procurar,
	.medidores {
		list-style: none;
		padding: 0;
		margin-top: var(--esp-2);
	}

	.procurar {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
		gap: var(--esp-3) var(--esp-6);
	}

	/* O botão só tem texto: sem o recuo dele, alinha com os nomes. */
	.ver-mais :global(.botao) {
		margin-left: calc(-1 * var(--esp-3));
	}

	.medidores {
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
	}

	.procurar li,
	.medidores li {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.linha-nome {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--esp-3);
	}

	.linha-nome a,
	.link {
		font-weight: 600;
		color: var(--cor-texto);
		text-decoration: underline;
		text-decoration-color: var(--cor-linha-forte);
		text-underline-offset: 3px;
		overflow-wrap: anywhere;
		transition:
			transform var(--dur-toque) var(--ease-saida),
			color var(--transicao),
			text-decoration-color var(--transicao);
	}

	.linha-nome a:active:not(:disabled),
	.link:active:not(:disabled) {
		transform: scale(0.97);
	}

	@media (hover: hover) and (pointer: fine) {
		.linha-nome a:hover,
		.link:hover {
			color: var(--cor-marca);
			text-decoration-color: var(--cor-marca);
			opacity: 1;
		}
	}

	.link {
		background: none;
		border: 0;
		padding: 0;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		text-align: left;
	}

	.numero {
		flex: none;
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.atencao {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-1);
		font-size: var(--texto-xs);
		font-weight: 600;
		color: var(--cor-aviso);
	}

	.atencao svg {
		flex: none;
	}

	.tabela-wrap {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--texto-sm);
	}

	th,
	td {
		text-align: left;
		padding: var(--esp-2) var(--esp-2);
		border-bottom: 1px solid var(--cor-linha);
	}

	th {
		color: var(--cor-texto-2);
		font-weight: 600;
	}

	@media (prefers-reduced-motion: reduce) {
		.linha-nome a:active,
		.link:active {
			transform: none;
		}
	}
</style>
