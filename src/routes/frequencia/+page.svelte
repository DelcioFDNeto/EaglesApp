<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import GraficoMensal from '$ui/GraficoMensal.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';

	type Periodo = 30 | 90 | 365;
	const PERIODOS = [
		{ valor: 30 as Periodo, rotulo: '30 dias' },
		{ valor: 90 as Periodo, rotulo: '3 meses' },
		{ valor: 365 as Periodo, rotulo: '12 meses' }
	] as const;

	let dados = $state<any>(null);
	let carregando = $state(true);
	let erro = $state<string | undefined>(undefined);
	let periodo = $state<Periodo>(90);
	let selecao = $state<string>('');

	const tituloEscopo = $derived(
		dados?.escopo === 'subgrupo'
			? (dados?.grupo?.nome ?? 'Subgrupo')
			: (dados?.tipoSelecionado?.nome ?? 'Todos os eventos da equipe')
	);

	const subgruposComEventos = $derived(
		(dados?.porSubgrupo ?? []).filter((g: any) => g.chamadas > 0 || g.semChamada > 0)
	);

	onMount(carregar);

	function iso(d: Date) {
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	async function carregar() {
		carregando = true;
		erro = undefined;
		const ate = new Date();
		const de = new Date(+ate - periodo * 86_400_000);
		const qs = new URLSearchParams({ de: iso(de), ate: iso(ate) });
		if (selecao.startsWith('grupo:')) qs.set('grupo', selecao.slice(6));
		else if (selecao.startsWith('tipo:')) qs.set('tipo', selecao.slice(5));

		try {
			const res = await api.get(`/api/frequencia?${qs}`);
			const d = await res.json().catch(() => ({}));
			if (!res.ok && !d.grupos) {
				erro = d.erro ?? 'Não foi possível carregar a frequência.';
				return;
			}
			dados = d;
			if (!res.ok) {
				if (!selecao && d.grupos?.length) {
					selecao = `grupo:${d.grupos[0].id}`;
					return carregar();
				}
				erro = d.erro;
			} else if (!selecao) {
				if (d.escopo === 'subgrupo' && d.grupo) selecao = `grupo:${d.grupo.id}`;
				else if (d.tipoSelecionado) selecao = `tipo:${d.tipoSelecionado.id}`;
				else selecao = 'tipo:todos';
			}
		} catch {
			erro = 'Sem conexão. Não foi possível carregar a frequência.';
		} finally {
			carregando = false;
		}
	}

	const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
	const num = (v: number | null) =>
		v === null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
	const dataCurta = (s: string | null) =>
		s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : null;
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

		<div class="filtros" role="group" aria-label="Filtros">
			{#if dados?.podeVerEquipe || (dados?.grupos?.length ?? 0) > 1}
				<label class="filtro-escopo">
					<span class="visualmente-oculto">Encontros</span>
					<select bind:value={selecao} onchange={carregar}>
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
					carregar();
				}}
			/>
		</div>

		{#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}

		{#if carregando && !dados}
			<Esqueleto variante="inicio" rotulo="Carregando frequência" />
		{:else if dados?.escopo === 'equipe' || dados?.escopo === 'subgrupo'}
			{@const c = dados.confirmacao}
			<section
				class="indicadores"
				aria-label="Resumo de {tituloEscopo}"
				class:recarregando={carregando}
			>
				<div class="indicador">
					<span class="rotulo">Presença</span>
					<strong class="tabular">{pct(dados.taxaPresenca)}</strong>
					<span class="detalhe">
						{dados.escopo === 'subgrupo' ? 'de quem era do subgrupo' : 'dos membros ativos'}
					</span>
				</div>
				<div class="indicador">
					<span class="rotulo">Chamadas feitas</span>
					<strong class="tabular">{dados.chamadas}</strong>
					<span class="detalhe">
						{dados.semChamada > 0
							? `${dados.semChamada} encontro(s) sem chamada`
							: 'em todos os encontros'}
					</span>
				</div>
				<div class="indicador">
					<span class="rotulo">Por encontro</span>
					<strong class="tabular">{num(dados.presencaMedia)}</strong>
					<span class="detalhe">pessoas em média</span>
				</div>
				<div class="indicador">
					<span class="rotulo">Confirmou e veio</span>
					<strong class="tabular">
						{c.confirmaram > 0 ? `${c.confirmaramEVieram} de ${c.confirmaram}` : '—'}
					</strong>
					<span class="detalhe">
						{c.vieramSemConfirmar > 0
							? `${c.vieramSemConfirmar} vieram sem confirmar`
							: 'ninguém veio sem confirmar'}
					</span>
				</div>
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
									<div
										class="trilho"
										role="meter"
										aria-valuemin="0"
										aria-valuemax="100"
										aria-valuenow={p.taxa ?? 0}
										aria-label="Presença de {p.nome}"
									>
										<div class="preenchido" style="transform: scaleX({(p.taxa ?? 0) / 100});"></div>
									</div>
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
				<section class="bloco" aria-labelledby="titulo-subgrupos" class:recarregando={carregando}>
					<h2 id="titulo-subgrupos">Encontros por subgrupo</h2>
					<ul class="medidores">
						{#each subgruposComEventos as g (g.grupo.id)}
							<li>
								<div class="linha-nome">
									<button
										type="button"
										class="link"
										onclick={() => ((selecao = `grupo:${g.grupo.id}`), carregar())}
									>
										{g.grupo.nome}
									</button>
									<span class="numero tabular">{pct(g.taxaPresenca)}</span>
								</div>
								<div
									class="trilho"
									role="meter"
									aria-valuemin="0"
									aria-valuemax="100"
									aria-valuenow={g.taxaPresenca ?? 0}
									aria-label="Presença em {g.grupo.nome}"
								>
									<div
										class="preenchido"
										style="transform: scaleX({(g.taxaPresenca ?? 0) / 100});"
									></div>
								</div>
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

	.indicador {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
	}

	.indicador .rotulo {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		font-weight: 600;
	}

	.indicador strong {
		font-family: var(--fonte-titulo);
		font-size: var(--texto-2xl);
		font-weight: 800;
		line-height: 1.2;
		letter-spacing: -0.02em;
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

	/* --- Lista de medidores --- */

	.medidores {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-4);
		margin-top: var(--esp-2);
	}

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

	.trilho {
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca-suave);
		overflow: hidden;
	}

	.preenchido {
		width: 100%;
		height: 100%;
		background: var(--cor-marca);
		transform-origin: left center;
		transition: transform 280ms var(--ease-saida);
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
		.preenchido {
			transition: none;
		}
		.linha-nome a:active,
		.link:active {
			transform: none;
		}
	}
</style>
