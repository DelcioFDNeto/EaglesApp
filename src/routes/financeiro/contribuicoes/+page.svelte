<!--
	Contribuições (spec do painel, seção 3): quem está em dia no mês, a grade do ano e,
	para quem gerencia, a lista de quem contribui. Tocar numa pessoa abre a folha já com
	ela, o mês e a categoria da contribuição mensal.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import Botao from '$ui/Botao.svelte';
	import Campo from '$ui/Campo.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import Gaveta from '$ui/Gaveta.svelte';
	import Icone from '$ui/Icone.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { carregamento } from '$lib/carregamento.svelte';
	import { toasts } from '$lib/toasts.svelte';
	import LancarFlutuante from '$lib/financeiro/LancarFlutuante.svelte';
	import {
		atualizarContribuinte,
		buscarContribuicoes,
		buscarPessoas,
		incluirContribuinte,
		type PessoaResumo
	} from '$lib/financeiro/cliente';
	import { formatarCentavos } from '$shared/financeiro/dinheiro';
	import {
		ehMes,
		mesDe,
		mesesDoAno,
		rotuloMes,
		rotuloMesCurto,
		somarMeses
	} from '$shared/financeiro/meses';
	import type {
		CelulaMes,
		ContribuicoesDoMes,
		LinhaContribuinte,
		Mes,
		SituacaoMes
	} from '$shared/financeiro/tipos';

	const mesAtual = mesDe(new Date());
	/** Dá para olhar até um ano à frente (a folha deixa pagar até 12 meses adiante). */
	const ultimoMes = somarMeses(mesAtual, 12);
	const mes = $derived.by(() => {
		const pedido = page.url.searchParams.get('mes');
		return ehMes(pedido) && pedido <= ultimoMes ? pedido : mesAtual;
	});

	let vista = $state<'mes' | 'ano'>('mes');
	const passo = $derived(vista === 'mes' ? 1 : 12);
	const anterior = $derived(somarMeses(mes, -passo));
	const proximo = $derived(somarMeses(mes, passo));
	const ano = $derived(Number(mes.slice(0, 4)));
	const mesesAno = $derived(mesesDoAno(ano));

	/** `Dezembro de 2026` */
	function mesPorExtenso(m: Mes): string {
		const texto = rotuloMes(m).replace('/', ' de ');
		return texto.charAt(0).toUpperCase() + texto.slice(1);
	}

	let dados = $state<ContribuicoesDoMes | null>(null);
	const tela = carregamento({
		buscar: () => buscarContribuicoes(mes),
		mostrar: (novos) => (dados = novos)
	});

	$effect(() => {
		// O ano vem junto com o mês: trocar de mês recarrega.
		void mes;
		untrack(() => {
			dados = null;
			void tela.recomecar();
		});
	});

	const linhasDoMes = $derived(dados?.linhas.filter((l) => l.situacao !== 'fora') ?? []);

	// ---- Situação --------------------------------------------------------------

	function rotuloSituacao(l: LinhaContribuinte): string {
		if (l.situacao === 'pago') return 'Pago';
		if (l.situacao === 'parcial') return `Parcial · falta ${formatarCentavos(l.faltaCents)}`;
		return 'Falta';
	}

	function tomSituacao(s: SituacaoMes, m: Mes): 'sucesso' | 'aviso' | 'erro' | 'neutro' {
		if (s === 'pago') return 'sucesso';
		if (s === 'parcial') return 'aviso';
		// O mês atual (ou um adiante) ainda está correndo: "falta" não é atraso.
		return s === 'falta' && m < mesAtual ? 'erro' : 'neutro';
	}

	const atrasados = (n: number) => (n === 1 ? '1 mês atrasado' : `${n} meses atrasados`);

	function rotuloCelula(c: CelulaMes | undefined): string {
		if (!c || c.situacao === 'fora') return 'fora da lista';
		if (c.situacao === 'parcial') return `parcial, ${formatarCentavos(c.pagoCents)}`;
		return c.situacao;
	}

	const SIMBOLO: Record<SituacaoMes, string> = { pago: '✓', parcial: '◐', falta: '·', fora: '' };

	let grade = $state<HTMLDivElement>();

	$effect(() => {
		// Na grade, o mês escolhido aparece sem rolar de lado (no celular, dezembro ficava escondido).
		if (vista !== 'ano' || !dados || !grade) return;
		const alvo = grade.querySelector<HTMLElement>(`th[data-mes="${mes}"]`);
		if (!alvo) return;
		grade.scrollLeft = Math.max(0, alvo.offsetLeft - (grade.clientWidth - alvo.offsetWidth) / 2);
	});

	// ---- Lançar ----------------------------------------------------------------

	let lancador = $state<ReturnType<typeof LancarFlutuante>>();

	function registrar(l: LinhaContribuinte) {
		if (!dados?.config) return;
		lancador?.abrir({
			tipo: 'entrada',
			categoriaId: dados.config.categoriaId,
			pessoaId: l.personId,
			meses: [mes]
		});
	}

	// ---- Lista de quem contribui (quem gerencia) -------------------------------

	type Acao =
		| { tipo: 'incluir' }
		| { tipo: 'inicio'; linha: LinhaContribuinte }
		| { tipo: 'tirar'; linha: LinhaContribuinte };

	let acao = $state<Acao | null>(null);
	let gavetaAberta = $state(false);
	let mesEscolhido = $state(mesAtual);
	let pessoaEscolhida = $state('');
	let pessoas = $state<PessoaResumo[]>([]);
	let salvando = $state(false);
	let erroAcao = $state<string | null>(null);
	let incluindoId = $state<string | null>(null);

	const tituloGaveta = $derived(
		acao?.tipo === 'incluir'
			? 'Incluir pessoa'
			: acao?.tipo === 'inicio'
				? `Mudar início de ${acao.linha.nome}`
				: acao?.tipo === 'tirar'
					? `Tirar ${acao.linha.nome} da lista`
					: ''
	);

	/** Quem já está na lista sem data para sair não aparece para incluir de novo. */
	const pessoasParaIncluir = $derived.by(() => {
		const naLista = new Set(
			(dados?.linhas ?? []).filter((l) => l.fim === null).map((l) => l.personId)
		);
		return pessoas.filter((p) => !naLista.has(p.id));
	});

	async function abrirAcao(nova: Acao) {
		acao = nova;
		erroAcao = null;
		mesEscolhido =
			nova.tipo === 'inicio' ? nova.linha.inicio : nova.tipo === 'tirar' ? mesAtual : mesAtual;
		gavetaAberta = true;
		if (nova.tipo === 'incluir' && pessoas.length === 0) {
			try {
				pessoas = await buscarPessoas();
			} catch (e) {
				erroAcao = e instanceof Error ? e.message : 'Não foi possível carregar as pessoas.';
			}
		}
	}

	async function confirmarAcao() {
		if (!acao) return;
		if (!ehMes(mesEscolhido)) {
			erroAcao = 'Informe o mês.';
			return;
		}
		salvando = true;
		erroAcao = null;
		try {
			if (acao.tipo === 'incluir') {
				if (!pessoaEscolhida) {
					erroAcao = 'Escolha a pessoa.';
					return;
				}
				await incluirContribuinte({ personId: pessoaEscolhida, inicio: mesEscolhido });
				const nome = pessoas.find((p) => p.id === pessoaEscolhida)?.nome ?? 'A pessoa';
				toasts.sucesso(`${nome} entrou na lista a partir de ${rotuloMes(mesEscolhido)}.`);
				pessoaEscolhida = '';
			} else if (acao.tipo === 'inicio') {
				await atualizarContribuinte(acao.linha.contribuinteId, { inicio: mesEscolhido });
				toasts.sucesso('Início atualizado.');
			} else {
				// Sair antes do início é sair desde o começo: nenhum mês conta.
				const saida = mesEscolhido < acao.linha.inicio ? acao.linha.inicio : mesEscolhido;
				await atualizarContribuinte(acao.linha.contribuinteId, { fim: somarMeses(saida, -1) });
				toasts.sucesso(`${acao.linha.nome} sai da lista a partir de ${rotuloMes(saida)}.`);
			}
			gavetaAberta = false;
			await tela.carregar();
		} catch (e) {
			erroAcao = e instanceof Error ? e.message : 'Não foi possível salvar.';
		} finally {
			salvando = false;
		}
	}

	async function incluirSugerido(p: { personId: string; nome: string }) {
		incluindoId = p.personId;
		try {
			await incluirContribuinte({ personId: p.personId });
			toasts.sucesso(`${p.nome} entrou na lista.`);
			await tela.carregar();
		} catch (e) {
			toasts.erro(e instanceof Error ? e.message : 'Não foi possível incluir.');
		} finally {
			incluindoId = null;
		}
	}
</script>

{#snippet situacaoDaLinha(l: LinhaContribuinte)}
	<span class="nome">{l.nome}</span>
	<span class="situacao">
		<BadgeStatus texto={rotuloSituacao(l)} tom={tomSituacao(l.situacao, mes)} tamanho="compacto" />
		{#if l.mesesAtrasados > 0}
			<span class="atrasados">{atrasados(l.mesesAtrasados)}</span>
		{/if}
	</span>
{/snippet}

<svelte:head>
	<title>Contribuições · Financeiro · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha tela-contribuicoes">
		<a href="/financeiro" class="voltar">
			<Icone nome="seta_esquerda" tamanho={16} />
			<span>Financeiro</span>
		</a>

		<header class="cabecalho-tela topo">
			<h1>Contribuições</h1>
			{#if dados?.config && dados.podeGerenciar}
				<Botao
					variante="secundario"
					tamanho="compacto"
					onclick={() => abrirAcao({ tipo: 'incluir' })}
				>
					Incluir pessoa
				</Botao>
			{/if}
		</header>

		<nav class="mes-nav" aria-label={vista === 'mes' ? 'Mês' : 'Ano'}>
			<a
				class="seta"
				href={`?mes=${anterior}`}
				aria-label={vista === 'mes'
					? `Mês anterior: ${mesPorExtenso(anterior)}`
					: `Ano anterior: ${anterior.slice(0, 4)}`}
				data-sveltekit-replacestate
				data-sveltekit-noscroll
			>
				<Icone nome="chevron_esquerda" tamanho={20} />
			</a>
			<h2 class="mes-rotulo">{vista === 'mes' ? mesPorExtenso(mes) : ano}</h2>
			{#if proximo <= ultimoMes}
				<a
					class="seta"
					href={`?mes=${proximo}`}
					aria-label={vista === 'mes'
						? `Próximo mês: ${mesPorExtenso(proximo)}`
						: `Próximo ano: ${proximo.slice(0, 4)}`}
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

		<Segmentos
			rotuloGrupo="Ver"
			opcoes={[
				{ valor: 'mes', rotulo: 'Mês' },
				{ valor: 'ano', rotulo: 'Ano' }
			]}
			bind:valor={vista}
		/>

		{#if tela.erro && dados}
			<Aviso tom="erro">{tela.erro}</Aviso>
		{/if}
		{#if tela.erro && !dados}
			<FalhaAoCarregar
				icone="financeiro"
				oQue="as contribuições"
				motivo={tela.erro}
				aoTentar={tela.carregar}
			/>
		{:else if !dados}
			<Esqueleto variante="lista" linhas={5} rotulo="Carregando as contribuições" />
		{:else if !dados.config}
			<Vazio
				aguia="asas"
				titulo="A contribuição mensal está desligada."
				descricao={dados.podeGerenciar
					? 'Ligue nos Ajustes para acompanhar quem contribui a cada mês.'
					: 'Quando a liderança ligar, a situação de cada mês aparece aqui.'}
			>
				{#if dados.podeGerenciar}
					<a class="link-acao" href="/financeiro/ajustes">Ligar nos Ajustes</a>
				{/if}
			</Vazio>
		{:else if vista === 'mes'}
			{#if linhasDoMes.length === 0}
				<Vazio
					aguia="asas"
					titulo={`Ninguém na lista em ${rotuloMes(mes).replace('/', ' de ')}`}
					descricao="A lista vale a partir do mês em que cada pessoa começa."
				/>
			{:else}
				<ul class="lista-contribuintes">
					{#each linhasDoMes as l (l.contribuinteId)}
						<li class="contribuinte">
							{#if dados.podeLancar}
								<button
									type="button"
									class="linha-contribuinte tocavel"
									onclick={() => registrar(l)}
								>
									{@render situacaoDaLinha(l)}
								</button>
							{:else}
								<div class="linha-contribuinte">{@render situacaoDaLinha(l)}</div>
							{/if}
							{#if dados.podeGerenciar}
								<div class="acoes-linha">
									<Botao
										variante="texto"
										tamanho="compacto"
										aria-label={`Mudar início de ${l.nome}`}
										onclick={() => abrirAcao({ tipo: 'inicio', linha: l })}
									>
										Mudar início
									</Botao>
									<Botao
										variante="texto"
										tamanho="compacto"
										aria-label={`Tirar ${l.nome} da lista`}
										onclick={() => abrirAcao({ tipo: 'tirar', linha: l })}
									>
										Tirar da lista
									</Botao>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{:else if dados.linhas.length === 0}
			<Vazio
				aguia="asas"
				titulo={`Ninguém na lista em ${ano}`}
				descricao="A lista vale a partir do mês em que cada pessoa começa."
			/>
		{:else}
			<div class="grade-rolagem" bind:this={grade}>
				<table class="grade-ano">
					<caption class="visualmente-oculto">Contribuições de {ano}, por pessoa e mês</caption>
					<thead>
						<tr>
							<th scope="col" class="col-nome">Pessoa</th>
							{#each mesesAno as m (m)}
								<th scope="col" data-mes={m} class:atual={m === mesAtual}
									>{rotuloMesCurto(m).slice(0, 3)}</th
								>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each dados.linhas as l (l.contribuinteId)}
							<tr>
								<th scope="row" class="col-nome">{l.nome}</th>
								{#each mesesAno as m (m)}
									{@const celula = l.meses[m]}
									{@const situacao = celula?.situacao ?? 'fora'}
									<td
										class="celula {situacao}"
										class:atrasada={situacao !== 'pago' && situacao !== 'fora' && m < mesAtual}
										aria-label={`${rotuloMes(m)}: ${rotuloCelula(celula)}`}
									>
										<span aria-hidden="true">{SIMBOLO[situacao]}</span>
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<p class="legenda" aria-hidden="true">
				✓ pago · ◐ parcial · vermelho: mês que acabou sem fechar
			</p>
		{/if}

		{#if dados?.config && dados.podeGerenciar && dados.foraDaLista.length > 0}
			<section class="fora-da-lista" aria-labelledby="titulo-fora">
				<h2 id="titulo-fora">Fora da lista</h2>
				<p class="sub">Líderes e conselheiros que ainda não estão na contribuição mensal.</p>
				<ul>
					{#each dados.foraDaLista as p (p.personId)}
						<li>
							<span class="nome">{p.nome}</span>
							<Botao
								variante="secundario"
								tamanho="compacto"
								carregando={incluindoId === p.personId}
								aria-label={`Incluir ${p.nome}`}
								onclick={() => incluirSugerido(p)}
							>
								Incluir
							</Botao>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</main>

<Gaveta bind:aberta={gavetaAberta} titulo={tituloGaveta}>
	<form
		class="form-acao"
		onsubmit={(e) => {
			e.preventDefault();
			void confirmarAcao();
		}}
	>
		{#if acao?.tipo === 'incluir'}
			<div class="campo-select">
				<label for="incluir-pessoa">Pessoa</label>
				<select id="incluir-pessoa" bind:value={pessoaEscolhida}>
					<option value="" disabled>Escolha</option>
					{#each pessoasParaIncluir as p (p.id)}
						<option value={p.id}>{p.nome}</option>
					{/each}
				</select>
			</div>
			<Campo id="acao-mes" rotulo="Começa em" tipo="month" bind:valor={mesEscolhido} />
		{:else if acao?.tipo === 'inicio'}
			<Campo
				id="acao-mes"
				rotulo="Começa em"
				tipo="month"
				ajuda={dados?.config
					? `Meses antes do início geral (${rotuloMes(dados.config.inicio)}) não contam.`
					: undefined}
				bind:valor={mesEscolhido}
			/>
		{:else if acao?.tipo === 'tirar'}
			<Campo
				id="acao-mes"
				rotulo="Sai a partir de"
				tipo="month"
				ajuda="Os meses antes continuam contando; o que já foi pago fica no livro-caixa."
				bind:valor={mesEscolhido}
			/>
		{/if}
		{#if erroAcao}<p class="erro" role="alert">{erroAcao}</p>{/if}
		<Botao
			tipo="submit"
			largura="cheia"
			variante={acao?.tipo === 'tirar' ? 'destrutivo' : 'primario'}
			carregando={salvando}
		>
			{acao?.tipo === 'incluir'
				? 'Incluir na lista'
				: acao?.tipo === 'inicio'
					? 'Salvar início'
					: 'Tirar da lista'}
		</Botao>
	</form>
</Gaveta>

<LancarFlutuante bind:this={lancador} aoSalvar={tela.carregar} />

<style>
	/* Espaço para o [+] não cobrir a última pessoa. */
	.tela-contribuicoes {
		padding-bottom: 88px;
	}

	.topo {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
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

	.lista-contribuintes {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.contribuinte + .contribuinte {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.linha-contribuinte {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-1) var(--esp-3);
		width: 100%;
		min-height: var(--toque-min);
		padding: var(--esp-3) var(--esp-4);
		text-align: left;
		font: inherit;
		color: inherit;
		background: none;
		border: none;
	}

	.linha-contribuinte.tocavel {
		cursor: pointer;
		transition: background-color var(--transicao);
	}

	.linha-contribuinte.tocavel:active {
		background: var(--cor-superficie-2);
	}

	@media (hover: hover) and (pointer: fine) {
		.linha-contribuinte.tocavel:hover {
			background: var(--cor-superficie-2);
		}
	}

	.nome {
		font-weight: 600;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.situacao {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.atrasados {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-perigo);
	}

	.acoes-linha {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
		padding: 0 var(--esp-4) var(--esp-2);
		margin-top: calc(-1 * var(--esp-2));
	}

	.grade-rolagem {
		overflow-x: auto;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
	}

	.grade-ano {
		border-collapse: collapse;
		width: 100%;
		font-size: var(--texto-sm);
	}

	.grade-ano th,
	.grade-ano td {
		padding: var(--esp-2);
		text-align: center;
		border-bottom: 1px solid var(--cor-linha-sutil);
	}

	.grade-ano thead th {
		font-weight: 600;
		color: var(--cor-texto-2);
	}

	.grade-ano thead th.atual {
		color: var(--cor-texto);
	}

	.grade-ano .col-nome {
		position: sticky;
		left: 0;
		z-index: 1;
		min-width: 9rem;
		max-width: 12rem;
		text-align: left;
		font-weight: 600;
		background: var(--cor-superficie);
		overflow-wrap: anywhere;
	}

	.celula {
		min-width: 2.25rem;
		font-weight: 700;
	}

	.celula.pago {
		color: var(--cor-sucesso);
		background: var(--cor-sucesso-suave);
	}

	.celula.parcial {
		color: var(--cor-aviso);
		background: var(--cor-aviso-suave);
	}

	.celula.falta {
		color: var(--cor-texto-3);
	}

	.celula.atrasada {
		color: var(--cor-perigo);
		background: var(--cor-perigo-suave);
	}

	.celula.fora {
		background: transparent;
	}

	.legenda {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.fora-da-lista {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding: var(--esp-4);
		border: 1px dashed var(--cor-linha-forte);
		border-radius: var(--raio-lg);
	}

	.fora-da-lista h2 {
		font-size: var(--texto-base);
	}

	.fora-da-lista ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.fora-da-lista li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.form-acao {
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

	.erro {
		color: var(--cor-perigo);
		font-size: var(--texto-sm);
		margin: 0;
	}

	.link-acao {
		display: inline-flex;
		align-items: center;
		min-height: var(--toque-min);
		font-weight: 600;
		color: var(--cor-marca);
	}
</style>
