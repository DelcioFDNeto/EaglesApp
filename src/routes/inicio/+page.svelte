<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Atualizando from '$ui/Atualizando.svelte';
	import Aviso from '$ui/Aviso.svelte';
	import AvisoDaCopia from '$ui/AvisoDaCopia.svelte';
	import BadgeStatus from '$ui/BadgeStatus.svelte';
	import BarraProgresso from '$ui/BarraProgresso.svelte';
	import BlocoData from '$ui/BlocoData.svelte';
	import Botao from '$ui/Botao.svelte';
	import CardKpi from '$ui/CardKpi.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import FalhaAoCarregar from '$ui/FalhaAoCarregar.svelte';
	import { holofote } from '$ui/holofote';
	import Icone, { type NomeIcone } from '$ui/Icone.svelte';
	import Saudacao from '$ui/nav/Saudacao.svelte';
	import { apiCache, type Inicio } from '$lib/api';
	import { resumoDeCadastros } from '$lib/cadastro/resumo';
	import type { Preparo } from '$lib/chegada/preparo';
	import { emblemas } from '$lib/emblemas/estado.svelte';
	import ChipDaEscala from '$lib/eventos/ChipDaEscala.svelte';
	import RespostaNoInicio from '$lib/eventos/RespostaNoInicio.svelte';
	import { contagemDoEncontro, jaTerminou } from '$lib/inicio/contagem';
	import { aoMudar } from '$lib/mudancas';
	import { ordemDosPedidos } from '$lib/ordem-dos-pedidos';
	import { sessao } from '$lib/sessao.svelte';
	import { tour } from '$lib/tour/estado.svelte';
	import { NOME_DO_ASSISTENTE } from '$shared/assistente';
	import type { MinhaFuncao, Servico } from '$shared/escala';
	import type { MomentosNovos } from '$shared/midias';
	import { opcaoConfirma, type MinhaResposta } from '$shared/rsvp';

	const boasVindas = $derived(page.url.searchParams.get('boas-vindas') === '1');

	let inicio = $state<Inicio | null>(null);
	let primeiroNome = $derived(inicio?.nome?.split(' ')[0] ?? '');
	let erro = $state<string | undefined>(undefined);

	const podeCriarEvento = $derived((inicio?.permissoes ?? []).includes('event.manage'));
	const podeVerDraft = $derived((inicio?.permissoes ?? []).includes('person.view'));
	const podeVerHall = $derived((inicio?.permissoes ?? []).includes('hall.view'));
	const dashboard = $derived(inicio?.dashboard ?? null);
	const ehPainelLideranca = $derived(
		dashboard?.perfil === 'lider' || dashboard?.perfil === 'conselheiro'
	);
	const rotuloPapel = $derived.by(() => {
		if (!dashboard) return null;
		if (dashboard.perfil === 'lider') return 'Líder';
		if (dashboard.perfil === 'conselheiro') return 'Conselheiro';
		if (dashboard.perfil === 'membro') return 'Membro';
		return null;
	});

	function formatarCentavos(cents: number): string {
		const inteiro = Math.trunc(cents);
		const negativo = inteiro < 0;
		const abs = Math.abs(inteiro);
		const reais = Math.floor(abs / 100);
		const resto = abs % 100;
		return `${negativo ? '-' : ''}R$ ${reais.toLocaleString('pt-BR')},${String(resto).padStart(2, '0')}`;
	}

	function formatarMedia(valor: number | null): string {
		return valor === null ? '—' : valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
	}

	type TomKpi = 'padrao' | 'marca' | 'sucesso' | 'aviso' | 'perigo' | 'negativo';

	type KpiCard = {
		href: string;
		rotulo: string;
		valor: string;
		detalhe: string;
		icone?: NomeIcone;
		tom?: TomKpi;
	};

	const kpisLideranca = $derived.by((): KpiCard[] => {
		if (!dashboard || (dashboard.perfil !== 'lider' && dashboard.perfil !== 'conselheiro')) {
			return [];
		}
		const lista: KpiCard[] = [];
		if (dashboard.frequenciaPg30d) {
			const f = dashboard.frequenciaPg30d;
			lista.push({
				href: '/frequencia',
				rotulo: 'Frequência PG (30d)',
				valor: f.taxaPresenca !== null ? `${f.taxaPresenca}%` : '—',
				detalhe:
					f.chamadas > 0
						? `${f.chamadas} ${f.chamadas === 1 ? 'chamada' : 'chamadas'}${f.mediaPresentes !== null ? ` · média ${formatarMedia(f.mediaPresentes)}` : ''}`
						: 'Sem chamadas no período',
				icone: 'frequencia',
				tom: f.taxaPresenca !== null && f.taxaPresenca >= 75 ? 'sucesso' : 'padrao'
			});
		}
		if (dashboard.pessoasNovas30d !== undefined) {
			lista.push({
				href: '/pessoas',
				rotulo: 'Pessoas novas (30d)',
				valor: String(dashboard.pessoasNovas30d),
				detalhe: 'Visitantes e recorrentes',
				icone: 'pessoas'
			});
		}
		if (dashboard.subgrupos) {
			const s = dashboard.subgrupos;
			const aloc = `${s.pessoasAlocadas} ${s.pessoasAlocadas === 1 ? 'alocada' : 'alocadas'}`;
			const sem = s.membrosSemSubgrupo > 0 ? ` · ${s.membrosSemSubgrupo} sem subgrupo` : '';
			lista.push({
				href: '/grupos',
				rotulo: 'Subgrupos ativos',
				valor: String(s.ativos),
				detalhe: `${aloc}${sem}`,
				icone: 'grupos'
			});
		}
		if (dashboard.financeiro) {
			const fin = dashboard.financeiro;
			lista.push({
				href: '/financeiro',
				rotulo: 'Saldo em caixa',
				valor: formatarCentavos(fin.saldoCents),
				detalhe: `Entradas ${formatarCentavos(fin.arrecadadoCents)}`,
				icone: 'financeiro',
				tom: fin.saldoCents < 0 ? 'negativo' : fin.saldoCents > 0 ? 'sucesso' : 'padrao'
			});
		}
		return lista;
	});

	/** Só o que já tem o que mostrar: quem acabou de chegar não começa por cartões vazios. */
	const kpisMembro = $derived.by((): KpiCard[] => {
		if (dashboard?.perfil !== 'membro') return [];
		const {
			meuSubgrupo: grupo,
			minhaFrequencia90d: freq,
			minhasContribuicoes: contrib
		} = dashboard;
		const lista: KpiCard[] = [];
		if (grupo) {
			lista.push({
				href: `/grupos/${grupo.id}`,
				rotulo: 'Meu subgrupo',
				valor: grupo.nome,
				detalhe: 'Ver integrantes e encontros',
				icone: 'grupos'
			});
		}
		if (freq?.taxa != null) {
			lista.push({
				href: '/perfil',
				rotulo: 'Minha frequência (90d)',
				valor: `${freq.taxa}%`,
				detalhe: `${freq.presencas} de ${freq.esperados} ${freq.esperados === 1 ? 'encontro' : 'encontros'}`,
				icone: 'frequencia',
				tom: freq.taxa >= 75 ? 'sucesso' : 'padrao'
			});
		}
		if (contrib?.quantidade) {
			lista.push({
				href: '/financeiro',
				rotulo: 'Minhas contribuições',
				valor: formatarCentavos(contrib.totalCents),
				detalhe:
					contrib.quantidade === 1
						? '1 registro confirmado'
						: `${contrib.quantidade} registros confirmados`,
				icone: 'financeiro'
			});
		}
		return lista;
	});

	type ItemPendencia = {
		href: string;
		titulo: string;
		subtitulo: string;
		total: number;
	};

	const pendenciasLista = $derived.by((): ItemPendencia[] => {
		const p = dashboard?.pendencias;
		if (!p) return [];
		const itens: ItemPendencia[] = [];
		if (p.pedidosDeSenha) {
			itens.push({
				href: '/admin?aba=contas&filtro=pediu_senha',
				titulo: 'Pedidos de senha',
				subtitulo: 'Quem não consegue entrar no app',
				total: p.pedidosDeSenha
			});
		}
		const pedidos = p.pedidosDeAcesso ?? 0;
		const fichas = p.fichasParaRevisar ?? 0;
		if (pedidos + fichas > 0) {
			itens.push({
				href: '/pessoas/cadastros',
				titulo: 'Cadastros para revisar',
				subtitulo: resumoDeCadastros(pedidos, fichas),
				total: pedidos + fichas
			});
		}
		if (p.convitesAbertos && p.convitesAbertos > 0) {
			itens.push({
				href: '/pessoas',
				titulo: 'Convites abertos',
				subtitulo: 'Aguardando aceite de acesso',
				total: p.convitesAbertos
			});
		}
		if (p.escalasParaTrocar) {
			itens.push({
				href: `/responsabilidades?eventoId=${p.escalasParaTrocar.eventoId}`,
				titulo: 'Escalas para trocar',
				subtitulo: 'Quem estava na função não pode',
				total: p.escalasParaTrocar.total
			});
		}
		if (p.escalasPropostas && p.escalasPropostas > 0) {
			itens.push({
				href: '/responsabilidades',
				titulo: 'Escalas propostas',
				subtitulo: 'Próximos encontros para confirmar',
				total: p.escalasPropostas
			});
		}
		if (p.despesasPendentes && p.despesasPendentes > 0) {
			itens.push({
				href: '/financeiro',
				titulo: 'Despesas para aprovar',
				subtitulo: 'Lançamentos aguardando revisão',
				total: p.despesasPendentes
			});
		}
		if (p.sugestoesIaPendentes && p.sugestoesIaPendentes > 0) {
			itens.push({
				href: '/assistente',
				titulo: `Sugestões do ${NOME_DO_ASSISTENTE}`,
				subtitulo: 'Propostas aguardando revisão',
				total: p.sugestoesIaPendentes
			});
		}
		return itens;
	});

	const formatadorData = new Intl.DateTimeFormat('pt-BR', {
		weekday: 'short',
		day: '2-digit',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit'
	});

	const passos = $derived.by(() => {
		const p = inicio?.primeirosPassos;
		if (!p) return [];
		const subgrupo = p.subgrupo ?? p.pg ?? null;
		return [
			{
				feito: p.pessoas,
				titulo: 'Cadastrar pessoas e enviar convites',
				texto: 'O convite vai pelo WhatsApp; a pessoa só define a senha.',
				href: '/pessoas'
			},
			{
				feito: p.evento,
				titulo: 'Marcar o primeiro PG ou encontro',
				texto: 'O tipo PG (Pequeno Grupo) já vem pronto. Depois, cada um confirma em um toque.',
				href: '/eventos/novo'
			},
			{
				feito: p.tipoEvento,
				titulo: 'Conferir os tipos de evento',
				texto: 'PG (Pequeno Grupo), Outside, viagem e outros compromissos.',
				href: '/eventos/tipos'
			},
			{
				feito: subgrupo,
				titulo: 'Criar o primeiro subgrupo',
				texto: 'Opcional para organizar e acompanhar a equipe em subgrupos.',
				href: '/grupos'
			}
		].filter((x): x is typeof x & { feito: boolean } => x.feito !== null);
	});
	const passosConcluidos = $derived(passos.filter((p) => p.feito).length);
	const faltaAlgumPasso = $derived(passos.some((p) => !p.feito));

	const equipePronta = $derived(passos.length > 0 && !faltaAlgumPasso);
	$effect(() => {
		if (equipePronta) emblemas.fez('primeiros-passos');
	});

	const temLateral = $derived(
		(inicio?.proximasResponsabilidades?.length ?? 0) > 0 ||
			Boolean(inicio?.ultimoAviso) ||
			pendenciasLista.length > 0 ||
			(ehPainelLideranca && podeVerDraft)
	);
	const usarLarguraAmpla = $derived(temLateral || kpisLideranca.length > 0);
	const proximoPasso = $derived(passos.find((p) => !p.feito));

	/** Só quem está na escala do próximo encontro baixa: fica fora do peso inicial. */
	let RespostaDaEscala =
		$state.raw<typeof import('$lib/eventos/RespostaDaEscala.svelte').default>();

	/** Só quem criou o acesso há pouco baixa. O cartão de quem organiza vem antes, e nunca os dois. */
	let chegando = $state.raw<{
		Cartao: typeof import('$lib/chegada/PrimeirosPassos.svelte').default;
		preparo: Preparo;
	}>();
	const comPrimeirosPassos = $derived(chegando !== undefined && !faltaAlgumPasso);
	let encontro = $state<HTMLElement>();

	/** Depois do "Vou" ou do "Posso", a hora em que um lembrete faz sentido. Também fica de fora. */
	let OfertaDoApp = $state.raw<typeof import('$lib/alertas/OfertaDoApp.svelte').default>();

	async function oferecer() {
		// Os primeiros passos já oferecem o mesmo.
		if (comPrimeirosPassos) return;
		OfertaDoApp ??= await import('$lib/alertas/OfertaDoApp.svelte').then(
			(m) => m.default,
			() => undefined
		);
	}

	/** Se não baixar, a página do encontro continua recebendo a resposta. */
	async function baixarResposta(dados: Inicio) {
		if (!dados.proximoEvento?.funcoes?.length) return;
		RespostaDaEscala ??= await import('$lib/eventos/RespostaDaEscala.svelte').then(
			(m) => m.default,
			() => undefined
		);
	}

	async function prepararPrimeirosPassos({ chegada, pessoaId }: Inicio): Promise<typeof chegando> {
		if (!chegada || !pessoaId) return;
		try {
			const modulo = await import('$lib/chegada/PrimeirosPassos.svelte');
			const preparo = await modulo.prepararChegada(chegada, pessoaId);
			return preparo ? { Cartao: modulo.default, preparo } : undefined;
		} catch {
			// Sem o cartão, o Início fica como o de todo mundo.
		}
	}

	/** Só quem serviu ou tem fotos novas para ver baixa. */
	let depois = $state.raw<{
		Cartao: typeof import('$lib/inicio/DepoisDoEncontro.svelte').default;
		obrigado?: Servico;
		momentos?: MomentosNovos;
	}>();

	async function prepararDepoisDoEncontro({
		pessoaId,
		obrigado,
		momentosNovos = []
	}: Inicio): Promise<typeof depois> {
		if (!pessoaId || (!obrigado && momentosNovos.length === 0)) return;
		try {
			const modulo = await import('$lib/inicio/DepoisDoEncontro.svelte');
			return {
				Cartao: modulo.default,
				obrigado: modulo.porAgradecer(localStorage, pessoaId, obrigado),
				momentos: modulo.porVer(localStorage, pessoaId, momentosNovos)
			};
		} catch {
			// Sem os cartões, as fotos continuam na página do encontro, e o que a pessoa fez, no perfil.
		}
	}

	/** O que está na tela é a cópia do aparelho. Sem isto, os dados são de agora. */
	let copia = $state<{ de: number; esperando: boolean }>();
	const pedir = ordemDosPedidos();

	async function mostrar(dados: Inicio, vale: () => boolean, daCopia?: typeof copia) {
		// Antes de mostrar a tela, para nada crescer na frente da pessoa.
		const [passos, cartoes] = await Promise.all([
			// Este pergunta dos alertas ao servidor, e a cópia não espera por ele.
			daCopia?.esperando ? undefined : prepararPrimeirosPassos(dados),
			prepararDepoisDoEncontro(dados),
			baixarResposta(dados)
		]);
		if (!vale()) return;
		chegando = passos;
		depois = cartoes;
		inicio = dados;
		copia = daCopia;
		if (!daCopia) sessao.definir(dados);
	}

	async function carregarInicio() {
		erro = undefined;
		const [valeCopia, valeResposta] = [pedir(), pedir()];
		try {
			const { dados, copiaDe } = await apiCache.abrirInicio((c) => {
				void mostrar(c.dados, valeCopia, { de: c.copiaDe, esperando: true });
			});
			await mostrar(dados, valeResposta, copiaDe ? { de: copiaDe, esperando: false } : undefined);
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Sem conexão. Tente de novo quando a internet voltar.'
					: 'O servidor não conseguiu responder. Tente de novo em alguns instantes.';
			if (copia) copia.esperando = false;
		}
	}

	onMount(() => {
		carregarInicio();
		return aoMudar(() => renovar(true));
	});

	/** O próximo encontro da cópia já acabou. O de agora vem com a resposta. */
	const buscandoEncontro = $derived.by(() => {
		const daCopia = copia?.esperando ? inicio?.proximoEvento : null;
		return Boolean(daCopia && jaTerminou(daCopia.startsAt, daCopia.terminaEm));
	});

	/** A resposta já está no servidor: mostra na tela, com as funções como ficaram. */
	function guardarResposta(minha: MinhaResposta, funcoes: MinhaFuncao[] = []) {
		// O que já vinha saiu do servidor antes disso.
		pedir()();
		const resposta = inicio?.proximoEvento?.resposta;
		if (resposta) resposta.minha = minha;
		funcoes.forEach(trocarFuncao);
		void renovar();
		const vai = resposta?.opcoes.some((o) => o.key === minha.option && opcaoConfirma(o));
		if (vai) void oferecer();
		else OfertaDoApp = undefined;
	}

	function guardarFuncao(funcao: MinhaFuncao) {
		pedir()();
		trocarFuncao(funcao);
		void renovar();
		if (funcao.situacao === 'pode') void oferecer();
	}

	function trocarFuncao(funcao: MinhaFuncao) {
		const proximo = inicio?.proximoEvento;
		if (proximo?.funcoes) {
			proximo.funcoes = proximo.funcoes.map((f) => (f.escalaId === funcao.escalaId ? funcao : f));
		}
		const naLista = inicio?.proximasResponsabilidades?.find((r) => r.id === funcao.escalaId);
		if (naLista) naLista.situacao = funcao.situacao;
	}

	/**
	 * Renova a cópia que abre sem internet e, para quem cuida da escala, o que falta fazer. Sem rede,
	 * o que volta é a cópia antiga, e a tela fica como está. `tudo`: a mudança não foi feita nesta
	 * tela, então ela inteira vem de novo.
	 */
	async function renovar(tudo = false) {
		const vale = pedir();
		try {
			const novo = await apiCache.inicio();
			if (novo.copiaDe) {
				if (copia) copia.esperando = false;
				return;
			}
			if (tudo || copia) return await mostrar(novo.dados, vale);
			if (!vale()) return;
			if (inicio) inicio.dashboard = novo.dados.dashboard;
			sessao.definir(novo.dados);
		} catch {
			// Sem conexão e sem cópia: também fica o que já estava na tela.
		}
	}
</script>

<svelte:head>
	<title>Início · Eagles</title>
</svelte:head>

<main class="conteudo" class:largo={usarLarguraAmpla}>
	{#if !inicio && erro}
		<FalhaAoCarregar icone="inicio" oQue="o Início" motivo={erro} aoTentar={carregarInicio} />
	{:else if !inicio}
		<Esqueleto variante="inicio" rotulo="Carregando início" />
	{:else}
		{#if copia?.esperando}
			<Atualizando de={copia.de} />
		{/if}
		<div class="pilha entrada-inicio">
			{#if copia && !copia.esperando}
				<AvisoDaCopia de={copia.de} aoTentar={() => renovar(true)} />
			{/if}
			{#if boasVindas && !comPrimeirosPassos && !copia}
				<Aviso tom="sucesso">
					Acesso criado, {primeiroNome}. Você já pode ver os encontros e confirmar presença.
				</Aviso>
			{/if}

			<Saudacao nome={inicio?.nome ?? ''} comoTitulo papel={rotuloPapel}>
				{#snippet acoes()}
					{#if podeCriarEvento}
						<a href="/eventos/novo" class="atalho-hero principal">
							<Icone nome="plus" tamanho={15} />
							<span>Novo encontro</span>
						</a>
					{/if}
					{#if podeVerHall}
						<a href="/hall-da-fama" class="atalho-hero ouro">
							<Icone nome="trofeu" tamanho={15} />
							<span>Hall da Fama</span>
						</a>
					{:else if !podeCriarEvento}
						<a href="/eventos" class="atalho-hero">
							<Icone nome="calendario" tamanho={15} />
							<span>Ver agenda</span>
						</a>
					{/if}
					{@const textoTour = tour.jaConcluiu(inicio?.pessoaId) ? 'Tour' : 'Fazer tour'}
					<button
						type="button"
						class="atalho-hero"
						onclick={() => tour.iniciar()}
						aria-label={`${textoTour} guiado pelo sistema`}
					>
						<Icone nome="bussola" tamanho={15} />
						<span>{textoTour}</span>
					</button>
				{/snippet}
			</Saudacao>

			{#if inicio?.avisoLideranca}
				<Aviso tom="aviso" titulo="Liderança">
					{inicio.avisoLideranca} <a href="/lideranca">Abrir liderança</a>
				</Aviso>
			{/if}

			{#if kpisLideranca.length > 0}
				<section class="indicadores" aria-label="Indicadores da equipe">
					{#each kpisLideranca as kpi (kpi.href)}
						<CardKpi {...kpi} />
					{/each}
				</section>
			{/if}

			<div class="painel" class:duas-colunas={temLateral}>
				<div class="coluna">
					{#if buscandoEncontro}
						<Esqueleto variante="blocos" linhas={1} rotulo="Buscando o próximo encontro" />
					{:else if inicio.proximoEvento}
						{@const contagem = contagemDoEncontro(
							inicio.proximoEvento.startsAt,
							inicio.proximoEvento.terminaEm
						)}
						<section
							class="destaque ingresso"
							aria-labelledby="titulo-proximo-evento"
							bind:this={encontro}
							use:holofote={{ ativo: true }}
						>
							<span class="camada-holofote" aria-hidden="true">
								<span class="holofote-ingresso" data-holofote></span>
							</span>
							<div class="ingresso-topo">
								<BlocoData iso={inicio.proximoEvento.startsAt} />
								<div class="ingresso-info">
									<div class="ingresso-etiquetas">
										<BadgeStatus
											texto={inicio.proximoEvento.tipoNome ?? 'Próximo encontro'}
											tom="marca"
											icone="calendario"
											class="etiqueta-evento"
										/>
										{#if contagem}
											<span class="selo-contagem">
												<Icone nome="relogio" tamanho={12} />
												<span>{contagem}</span>
											</span>
										{/if}
									</div>
									<h2 id="titulo-proximo-evento">{inicio.proximoEvento.title}</h2>
									<p class="meta">
										{formatadorData.format(new Date(inicio.proximoEvento.startsAt))}
										{#if inicio.proximoEvento.location}
											· {inicio.proximoEvento.location}
										{/if}
									</p>
								</div>
							</div>
							<div class="picote" aria-hidden="true"></div>
							{#snippet funcoes()}
								{#if RespostaDaEscala}
									{#each inicio?.proximoEvento?.funcoes ?? [] as funcao (funcao.escalaId)}
										<div class="funcao-no-encontro">
											<RespostaDaEscala {funcao} aoResponder={guardarFuncao} />
										</div>
									{/each}
								{/if}
							{/snippet}
							{#if inicio.proximoEvento.resposta}
								{#key inicio.proximoEvento.id}
									<RespostaNoInicio
										eventoId={inicio.proximoEvento.id}
										opcoes={inicio.proximoEvento.resposta.opcoes}
										minha={inicio.proximoEvento.resposta.minha}
										aoResponder={guardarResposta}
									>
										{@render funcoes()}
									</RespostaNoInicio>
								{/key}
							{:else}
								{@render funcoes()}
								<!-- Quem só vê o encontro; sem o campo, a API publicada ainda é a antiga. -->
								<div class="ingresso-rodape">
									<a href="/eventos" class="link-agenda">Ver agenda completa</a>
									<Botao
										href={`/eventos/${inicio.proximoEvento.id}`}
										largura="cheia"
										class="cta-ingresso"
									>
										{inicio.proximoEvento.resposta === null ? 'Ver encontro' : 'Confirmar presença'}
									</Botao>
								</div>
							{/if}
						</section>
					{:else}
						<section class="destaque sem-evento" aria-labelledby="titulo-sem-evento">
							<div class="sem-evento-topo">
								<span class="icone-bloco" aria-hidden="true">
									<Icone nome="calendario" tamanho={18} />
								</span>
								<div class="sem-evento-texto">
									<h2 id="titulo-sem-evento">Nenhum encontro marcado</h2>
									<p class="meta">
										{podeCriarEvento
											? 'Marque o próximo encontro para as pessoas confirmarem presença.'
											: 'Quando o próximo encontro for marcado, ele aparece aqui para você confirmar presença em um toque.'}
									</p>
								</div>
							</div>
							{#if podeCriarEvento && !faltaAlgumPasso}
								<Botao href="/eventos/novo">Marcar encontro</Botao>
							{/if}
						</section>
					{/if}

					{#if OfertaDoApp}
						<OfertaDoApp />
					{/if}

					{#if faltaAlgumPasso}
						<section class="passos" aria-labelledby="titulo-passos">
							<div class="cabecalho-bloco">
								<h2 id="titulo-passos">Primeiros passos</h2>
								<span class="progresso tabular">
									{passosConcluidos} de {passos.length}
								</span>
							</div>
							<BarraProgresso
								valor={passosConcluidos}
								maximo={passos.length}
								rotulo="Progresso dos primeiros passos"
								textoValor={`${passosConcluidos} de ${passos.length}`}
								altura="fina"
							/>
							<ol>
								{#each passos as passo (passo.href)}
									<li class:feito={passo.feito} class:atual={passo === proximoPasso}>
										{#if passo.feito}
											<div class="passo-linha">
												<span class="marcador" aria-hidden="true">
													<Icone nome="check" tamanho={13} />
												</span>
												<div class="passo-texto">
													<strong>{passo.titulo}</strong>
													<span>Feito</span>
												</div>
											</div>
										{:else}
											<a href={passo.href} class="passo-linha passo-link">
												<span class="marcador" aria-hidden="true"></span>
												<div class="passo-texto">
													<strong class="passo-titulo">{passo.titulo}</strong>
													<span>{passo.texto}</span>
												</div>
												<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
											</a>
										{/if}
									</li>
								{/each}
							</ol>
						</section>
					{:else if chegando && inicio?.chegada && inicio.pessoaId}
						<chegando.Cartao
							chegada={{
								...inicio.chegada,
								// Respondeu agora, no cartão acima.
								resposta: inicio.proximoEvento?.resposta?.minha ? true : inicio.chegada.resposta
							}}
							preparo={chegando.preparo}
							pessoaId={inicio.pessoaId}
							nome={primeiroNome}
							acessoCriado={boasVindas}
							{encontro}
							aoColocarFoto={renovar}
						/>
					{/if}

					{#if depois}
						<depois.Cartao
							nome={primeiroNome}
							obrigado={depois.obrigado}
							momentos={depois.momentos}
							esperando={copia?.esperando}
						/>
					{/if}

					{#if kpisMembro.length > 0}
						<section class="bloco" aria-labelledby="titulo-seu-resumo">
							<div class="cabecalho-bloco">
								<h2 id="titulo-seu-resumo">Seu resumo</h2>
							</div>
							<div class="resumo-membro">
								{#each kpisMembro as kpi (kpi.href)}
									<CardKpi {...kpi} />
								{/each}
							</div>

							{#if podeVerDraft}
								<a href="/draft" class="linha-link">
									<div class="linha-texto">
										<strong>Draft de equipes</strong>
										<span>Consulte os perfis e times salvos</span>
									</div>
									<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
								</a>
							{/if}
						</section>
					{/if}
				</div>

				<div class="coluna">
					{#if pendenciasLista.length > 0}
						<section class="bloco" aria-labelledby="titulo-pendencias">
							<div class="cabecalho-bloco">
								<h2 id="titulo-pendencias">Pendências</h2>
							</div>
							<ul class="lista-simples">
								{#each pendenciasLista as item (item.href)}
									<li>
										<a href={item.href} class="linha-link">
											<div class="linha-texto">
												<strong>{item.titulo}</strong>
												<span>{item.subtitulo}</span>
											</div>
											<BadgeStatus
												texto={`${item.total} ${item.total === 1 ? 'pendente' : 'pendentes'}`}
												tom="aviso"
												ponto
												class="tabular"
											/>
										</a>
									</li>
								{/each}
							</ul>
						</section>
					{/if}

					{#if inicio?.proximasResponsabilidades && inicio.proximasResponsabilidades.length > 0}
						<section class="bloco" aria-labelledby="titulo-minhas-escalas">
							<div class="cabecalho-bloco">
								<h2 id="titulo-minhas-escalas">Suas responsabilidades</h2>
								<a href="/responsabilidades" class="ver-tudo">Ver todas</a>
							</div>
							<ul class="lista-simples">
								{#each inicio.proximasResponsabilidades as r (r.id)}
									<li>
										<a href={`/eventos/${r.eventId}`} class="linha-link">
											<div class="linha-texto">
												<strong>{r.responsabilidadeNome}</strong>
												<span>
													{r.eventoTitulo} · {formatadorData.format(new Date(r.eventoInicio))}
												</span>
											</div>
											<ChipDaEscala status={r.status} situacao={r.situacao} minha />
										</a>
									</li>
								{/each}
							</ul>
						</section>
					{/if}

					{#if inicio?.ultimoAviso}
						<section class="bloco" aria-labelledby="titulo-ultimo-aviso">
							<div class="cabecalho-bloco">
								<h2 id="titulo-ultimo-aviso">Último aviso</h2>
								<a href="/comunicacao" class="ver-tudo">Ver todos</a>
							</div>
							<a href="/comunicacao" class="linha-link">
								<div class="linha-texto">
									<strong>{inicio.ultimoAviso.title}</strong>
									<span class="trecho">{inicio.ultimoAviso.body}</span>
								</div>
								<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
							</a>
						</section>
					{/if}

					{#if ehPainelLideranca && podeVerDraft}
						<section class="bloco" aria-labelledby="titulo-atalho-draft">
							<div class="cabecalho-bloco">
								<h2 id="titulo-atalho-draft">Organização</h2>
							</div>
							<a href="/draft" class="linha-link">
								<div class="linha-texto">
									<strong>Draft de equipes</strong>
									<span>Monte times equilibrados para provas e atividades</span>
								</div>
								<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
							</a>
						</section>
					{/if}
				</div>
			</div>
		</div>
	{/if}
</main>

<style>
	/* --- Entrada cadenciada curta da tela inicial (uma vez, sem bloquear toque) --- */

	.entrada-inicio > * {
		animation: inicio-subir 280ms var(--ease-saida) both;
	}
	.entrada-inicio > :nth-child(2) {
		animation-delay: 40ms;
	}
	.entrada-inicio > :nth-child(3) {
		animation-delay: 80ms;
	}
	.entrada-inicio > :nth-child(4) {
		animation-delay: 120ms;
	}
	.entrada-inicio > :nth-child(n + 5) {
		animation-delay: 160ms;
	}

	@keyframes inicio-subir {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}

	/* --- Atalhos rápidos dentro do banner de saudação --- */

	.atalho-hero {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border-radius: var(--raio);
		border: 1px solid rgb(255 255 255 / 0.24);
		background: rgb(255 255 255 / 0.14);
		color: #ffffff;
		font-family: inherit;
		font-size: var(--texto-sm);
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.atalho-hero.principal {
		background: #ffffff;
		border-color: #ffffff;
		color: #741221;
	}

	.atalho-hero.ouro {
		border-color: rgb(242 193 78 / 0.45);
		background: rgb(242 193 78 / 0.16);
		color: #fff4c8;
	}

	.atalho-hero:active {
		transform: scale(0.97);
	}

	.atalho-hero:focus-visible {
		outline: 2px solid #ffffff;
		outline-offset: 2px;
	}

	@media (hover: hover) and (pointer: fine) {
		.atalho-hero:hover {
			background: rgb(255 255 255 / 0.24);
			transform: translateY(-1px);
			opacity: 1;
		}

		.atalho-hero.principal:hover {
			background: #fbf3f3;
		}

		.atalho-hero.ouro:hover {
			background: rgb(242 193 78 / 0.26);
			border-color: rgb(242 193 78 / 0.72);
		}
	}

	/* --- Indicadores (Líder / Conselheiro) e Resumo (Membro) --- */

	.indicadores {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--esp-2);
	}

	@media (min-width: 720px) {
		.indicadores {
			gap: var(--esp-3);
		}
	}

	@media (min-width: 1180px) {
		.indicadores {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	.resumo-membro {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--esp-2);
	}

	@media (min-width: 560px) {
		.resumo-membro {
			grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
		}
	}

	.linha-link:active,
	.passo-link:active {
		transform: scale(0.985);
	}

	.painel,
	.coluna {
		display: flex;
		flex-direction: column;
		gap: var(--esp-5);
	}

	@media (min-width: 1180px) {
		.painel.duas-colunas {
			display: grid;
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
			align-items: start;
			gap: var(--esp-6);
		}
	}

	.destaque {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-5);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-marca-borda);
		border-radius: var(--raio-lg);
		box-shadow: var(--realce-cartao), var(--sombra-1);
		transition:
			border-color var(--transicao),
			box-shadow 220ms var(--ease-saida),
			transform 220ms var(--ease-saida);
	}

	.camada-holofote {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		overflow: hidden;
		pointer-events: none;
	}

	.destaque.ingresso {
		background:
			radial-gradient(
				ellipse 65% 80% at 100% 0%,
				color-mix(in srgb, var(--cor-marca) 8%, transparent),
				transparent 70%
			),
			var(--cor-superficie);
	}

	.holofote-ingresso {
		position: absolute;
		left: 0;
		top: 0;
		width: 280px;
		height: 280px;
		margin: -140px 0 0 -140px;
		border-radius: 50%;
		opacity: 0;
		pointer-events: none;
		background: radial-gradient(
			circle,
			color-mix(in srgb, var(--cor-marca) 14%, transparent) 0%,
			transparent 70%
		);
		transition: opacity 220ms var(--ease-saida);
	}

	@media (hover: hover) and (pointer: fine) {
		.destaque.ingresso:hover {
			border-color: color-mix(in srgb, var(--cor-marca) 42%, var(--cor-linha));
			box-shadow: var(--realce-cartao), var(--sombra-2);
		}
	}

	/* Ingresso do próximo encontro: a data em bloco, e o picote com dois recortes
	   separando o "Confirmar presença", como o canhoto de um ingresso. */
	.ingresso-topo {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-4);
	}

	.ingresso-info {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		min-width: 0;
	}

	.ingresso-etiquetas {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--esp-2);
	}

	.selo-contagem {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 9px;
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		font-size: var(--texto-xs);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		line-height: 1.4;
	}

	.funcao-no-encontro {
		margin-top: var(--esp-1);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.ingresso-rodape {
		display: flex;
		flex-direction: column-reverse;
		align-items: stretch;
		gap: var(--esp-2);
	}

	.link-agenda {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--toque-min);
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		text-decoration: none;
	}

	@media (hover: hover) and (pointer: fine) {
		.link-agenda:hover {
			color: var(--cor-marca);
			opacity: 1;
		}
	}

	@media (min-width: 720px) {
		.ingresso-rodape {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: var(--esp-4);
		}

		.ingresso-rodape :global(.cta-ingresso) {
			width: auto;
			min-width: 210px;
		}
	}

	.picote {
		position: relative;
		margin-inline: calc(-1 * var(--esp-5));
		border-top: 1.5px dashed var(--cor-linha);
	}

	.picote::before,
	.picote::after {
		content: '';
		position: absolute;
		top: -6.75px;
		width: 7px;
		height: 12px;
		background: var(--cor-fundo);
		border: 1px solid var(--cor-marca-borda);
	}

	.picote::before {
		left: -1px;
		border-left: 0;
		border-radius: 0 6px 6px 0;
	}

	.picote::after {
		right: -1px;
		border-right: 0;
		border-radius: 6px 0 0 6px;
	}

	.sem-evento {
		border-color: var(--cor-linha);
		box-shadow: none;
	}

	.sem-evento-topo {
		display: flex;
		align-items: flex-start;
		gap: var(--esp-3);
	}

	.icone-bloco {
		flex: none;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: var(--raio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.sem-evento-texto {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.sem-evento :global(.botao) {
		align-self: flex-start;
	}

	.destaque :global(.etiqueta-evento) {
		align-self: flex-start;
	}

	.destaque h2 {
		font-size: var(--texto-lg);
		margin: 0;
	}

	.meta {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		margin: 0;
	}

	/* --- Primeiros passos --- */

	.passos {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.progresso {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto-2);
	}

	.passos ol {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
		background: var(--cor-superficie);
		overflow: hidden;
	}

	.passos li + li {
		border-top: 1px solid var(--cor-linha-sutil);
	}

	.passo-linha {
		display: flex;
		align-items: center;
		gap: var(--esp-3);
		min-height: 54px;
		padding: var(--esp-3) var(--esp-4);
		color: var(--cor-texto);
		text-decoration: none;
		transition:
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	@media (hover: hover) and (pointer: fine) {
		.passo-link:hover {
			background: var(--cor-superficie-2);
			opacity: 1;
		}
	}

	.marcador {
		flex: none;
		display: grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: var(--raio-cheio);
		border: 2px solid var(--cor-linha-forte);
	}

	.feito .marcador {
		border-color: var(--cor-sucesso);
		background: var(--cor-sucesso);
		color: var(--cor-superficie);
	}

	.atual .marcador {
		border-color: var(--cor-marca);
	}

	.passo-texto {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.passo-titulo {
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto);
	}

	.atual .passo-titulo {
		color: var(--cor-marca);
	}

	.passo-texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.feito strong {
		font-size: var(--texto-sm);
		font-weight: 600;
		color: var(--cor-texto-2);
		text-decoration: line-through;
		text-decoration-color: var(--cor-linha-forte);
	}

	/* --- Blocos da direita --- */

	.bloco {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.cabecalho-bloco {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--esp-2);
	}

	.cabecalho-bloco h2 {
		font-size: var(--texto-base);
	}

	.ver-tudo {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}

	.lista-simples {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.linha-link {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		min-height: var(--toque-min);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		text-decoration: none;
		color: var(--cor-texto);
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			box-shadow var(--transicao),
			transform 160ms var(--ease-saida);
	}

	@media (hover: hover) and (pointer: fine) {
		.linha-link:hover {
			background: var(--cor-superficie-elevada);
			border-color: var(--cor-marca-borda);
			box-shadow: var(--sombra-1);
			transform: translateY(-1px);
			opacity: 1;
		}
	}

	.linha-texto {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.linha-texto strong {
		font-size: var(--texto-sm);
		font-weight: 700;
	}

	.linha-texto span {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
	}

	.trecho {
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	@media (prefers-reduced-motion: reduce) {
		.entrada-inicio > * {
			animation: none;
		}

		.holofote-ingresso {
			display: none;
		}

		.atalho-hero:hover,
		.atalho-hero:active,
		.linha-link:hover,
		.linha-link:active,
		.passo-link:active {
			transform: none;
		}
	}
</style>
