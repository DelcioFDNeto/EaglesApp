<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import Aviso from '$ui/Aviso.svelte';
	import BadgeStatus, { type TomBadge } from '$ui/BadgeStatus.svelte';
	import BlocoData from '$ui/BlocoData.svelte';
	import Botao from '$ui/Botao.svelte';
	import Esqueleto from '$ui/Esqueleto.svelte';
	import Icone from '$ui/Icone.svelte';
	import Segmentos from '$ui/Segmentos.svelte';
	import Vazio from '$ui/Vazio.svelte';
	import { api } from '$lib/api';
	import FeriadosDoAno from '$lib/eventos/FeriadosDoAno.svelte';
	import LinhaFeriado from '$lib/eventos/LinhaFeriado.svelte';
	import MarcaFeriado from '$lib/eventos/MarcaFeriado.svelte';
	import { aoMudar } from '$lib/mudancas';
	import { sessao } from '$lib/sessao.svelte';
	import { descreverFeriado, feriadosDoAno, feriadosDoDia } from '$shared/feriados';

	type Visao = 'lista' | 'mes' | 'semana';

	const OPCOES_VISAO = [
		{ valor: 'lista', rotulo: 'Lista' },
		{ valor: 'mes', rotulo: 'Mês' },
		{ valor: 'semana', rotulo: 'Semana' }
	] as const;

	const dois = (n: number) => String(n).padStart(2, '0');

	function chaveDia(data: Date): string {
		return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
	}

	function inicioDoMes(data: Date): Date {
		return new Date(data.getFullYear(), data.getMonth(), 1, 12);
	}

	function inicioDaSemana(data: Date): Date {
		const dia = new Date(data.getFullYear(), data.getMonth(), data.getDate(), 12);
		dia.setDate(dia.getDate() - dia.getDay());
		return dia;
	}

	function diaDoEvento(evento: any): Date | null {
		const data = new Date(evento.startsAt);
		return Number.isNaN(data.getTime()) ? null : data;
	}

	type Aniversariante = {
		id: string;
		nome: string;
		apelido: string | null;
		idade: number | null;
		dia: number;
		mes: number;
		podeAbrirPerfil?: boolean;
	};

	let eventos: any[] = $state([]);
	let aniversariantesPorMes = $state<Record<string, Aniversariante[]>>({});
	const mesesBuscados = new Set<string>();
	let tipos: Array<{ id: string; name: string; slug: string; color: string | null }> = $state([]);
	let tipoFiltro = $state('');
	let visao = $state<Visao>('lista');
	let referencia = $state(inicioDoMes(new Date()));
	const hojeChave = chaveDia(new Date());
	let diaSelecionado = $state(hojeChave);
	let podeCriar = $state(false);
	let carregando = $state(true);
	let erro = $state<string | undefined>(undefined);

	const eventosFiltrados = $derived(
		tipoFiltro ? eventos.filter((e) => e.eventType?.id === tipoFiltro) : eventos
	);

	const porInicio = (a: any, b: any) => (a.startsAt < b.startsAt ? -1 : 1);

	/** Terminou antes de hoje. O de hoje continua à mão: é quando se faz a chamada. */
	function ficouParaTras(evento: any): boolean {
		const data = diaDoEvento(evento);
		return evento.encerrado && data !== null && chaveDia(data) < hojeChave;
	}

	const proximos = $derived(eventosFiltrados.filter((e) => !ficouParaTras(e)).sort(porInicio));
	const anteriores = $derived(eventosFiltrados.filter(ficouParaTras));
	let verAnteriores = $state(false);

	const STATUS_EVENTO: Record<string, string> = {
		scheduled: 'Agendado',
		ongoing: 'Em andamento',
		completed: 'Concluído',
		cancelled: 'Cancelado'
	};

	const TOM_STATUS_EVENTO: Record<string, TomBadge> = {
		scheduled: 'marca',
		ongoing: 'sucesso',
		completed: 'neutro',
		cancelled: 'erro'
	};

	const DIAS_SEMANA = [
		{ chave: 'dom', rotulo: 'D' },
		{ chave: 'seg', rotulo: 'S' },
		{ chave: 'ter', rotulo: 'T' },
		{ chave: 'qua', rotulo: 'Q' },
		{ chave: 'qui', rotulo: 'Q' },
		{ chave: 'sex', rotulo: 'S' },
		{ chave: 'sab', rotulo: 'S' }
	];

	const eventosPorDia = $derived.by(() => {
		const mapa = new Map<string, any[]>();
		for (const evento of [...eventosFiltrados].sort(porInicio)) {
			const data = diaDoEvento(evento);
			if (!data) continue;
			const chave = chaveDia(data);
			const lista = mapa.get(chave) ?? [];
			lista.push(evento);
			mapa.set(chave, lista);
		}
		return mapa;
	});

	const aniversariantesPorChave = $derived.by(() => {
		const mapa = new Map<string, Aniversariante[]>();
		for (const [chaveMes, itens] of Object.entries(aniversariantesPorMes)) {
			const [anoStr] = chaveMes.split('-');
			for (const a of itens) {
				const chave = `${anoStr}-${dois(a.mes)}-${dois(a.dia)}`;
				const lista = mapa.get(chave) ?? [];
				lista.push(a);
				mapa.set(chave, lista);
			}
		}
		return mapa;
	});

	const diasDoMes = $derived.by(() => {
		const primeiro = inicioDoMes(referencia);
		const inicioGrade = new Date(primeiro);
		inicioGrade.setDate(1 - primeiro.getDay());

		return Array.from({ length: 42 }, (_, indice) => {
			const data = new Date(inicioGrade);
			data.setDate(inicioGrade.getDate() + indice);
			const chave = chaveDia(data);
			return {
				data,
				chave,
				noMes: data.getMonth() === primeiro.getMonth(),
				hoje: chave === hojeChave,
				feriados: feriadosDoDia(chave),
				eventos: eventosPorDia.get(chave) ?? [],
				aniversariantes: aniversariantesPorChave.get(chave) ?? []
			};
		});
	});

	const diasDaSemana = $derived.by(() => {
		const inicio = inicioDaSemana(referencia);
		return Array.from({ length: 7 }, (_, indice) => {
			const data = new Date(inicio);
			data.setDate(inicio.getDate() + indice);
			const chave = chaveDia(data);
			return {
				data,
				chave,
				feriados: feriadosDoDia(chave),
				eventos: eventosPorDia.get(chave) ?? [],
				aniversariantes: aniversariantesPorChave.get(chave) ?? []
			};
		});
	});

	const feriadosDoMes = $derived(
		feriadosDoAno(referencia.getFullYear()).filter((f) =>
			f.dia.startsWith(chaveDia(referencia).slice(0, 7))
		)
	);
	let verAno = $state(false);
	let anoDosFeriados = $state(new Date().getFullYear());

	const eventosDoDiaSelecionado = $derived(eventosPorDia.get(diaSelecionado) ?? []);
	const feriadosDoDiaSelecionado = $derived(feriadosDoDia(diaSelecionado));
	const aniversariantesDoDiaSelecionado = $derived(
		aniversariantesPorChave.get(diaSelecionado) ?? []
	);

	async function garantirAniversariantes(datas: Date[]) {
		const pendentes: Array<{ ano: number; mes: number; chave: string }> = [];
		const vistos = new Set<string>();
		for (const d of datas) {
			const ano = d.getFullYear();
			const mes = d.getMonth() + 1;
			const chave = `${ano}-${dois(mes)}`;
			if (vistos.has(chave) || mesesBuscados.has(chave)) continue;
			vistos.add(chave);
			mesesBuscados.add(chave);
			pendentes.push({ ano, mes, chave });
		}
		if (pendentes.length === 0) return;

		await Promise.all(
			pendentes.map(async ({ ano, mes, chave }) => {
				try {
					const res = await api.get(`/api/calendario/aniversariantes?mes=${mes}&ano=${ano}`);
					if (res.ok) {
						const data = await res.json();
						aniversariantesPorMes = {
							...aniversariantesPorMes,
							[chave]: data.aniversariantes ?? []
						};
					} else if (res.status >= 500) {
						mesesBuscados.delete(chave);
					}
				} catch {
					mesesBuscados.delete(chave);
				}
			})
		);
	}

	$effect(() => {
		if (visao === 'semana') {
			const inicio = inicioDaSemana(referencia);
			const fim = new Date(inicio);
			fim.setDate(inicio.getDate() + 6);
			void garantirAniversariantes([inicio, fim]);
		} else if (visao === 'mes') {
			const primeiro = inicioDoMes(referencia);
			const inicioGrade = new Date(primeiro);
			inicioGrade.setDate(1 - primeiro.getDay());
			const fimGrade = new Date(inicioGrade);
			fimGrade.setDate(inicioGrade.getDate() + 41);
			void garantirAniversariantes([inicioGrade, primeiro, fimGrade]);
		}
	});

	const tituloPeriodo = $derived.by(() => {
		if (visao === 'semana') {
			const inicio = inicioDaSemana(referencia);
			const fim = new Date(inicio);
			fim.setDate(inicio.getDate() + 6);
			const formatar = (d: Date) =>
				d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
			return `${formatar(inicio)} – ${formatar(fim)}`;
		}
		return referencia.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
	});

	const rotuloDiaSelecionado = $derived(
		new Date(`${diaSelecionado}T12:00:00`).toLocaleDateString('pt-BR', {
			weekday: 'long',
			day: '2-digit',
			month: 'long'
		})
	);

	/** `noLugar`: a lista que está na tela só troca quando a nova chega. */
	async function carregar(noLugar = false) {
		carregando = !noLugar;
		erro = undefined;
		try {
			const resEventos = await api.get('/api/eventos');

			if (resEventos.ok) {
				const data = await resEventos.json();
				eventos = data.eventos ?? [];
				tipos = data.tipos ?? [];
				podeCriar = Boolean(data.podeCriar);
			} else {
				const data = await resEventos.json().catch(() => ({}));
				erro = data.erro ?? 'Não foi possível carregar os eventos.';
			}

			void garantirAniversariantes([referencia]);
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Você está offline. Os eventos podem estar desatualizados.'
					: 'Não foi possível carregar os eventos.';
		} finally {
			carregando = false;
		}
	}

	let carregamento = Promise.resolve();
	onMount(() => {
		carregamento = carregar();
		return aoMudar(() => {
			void sessao.atualizar();
			void carregar(true);
		});
	});

	/** `?dia=AAAA-MM-DD`: quem vem do Asa cai no dia. */
	afterNavigate(({ to }) => {
		const dia = to?.url.searchParams.get('dia') ?? '';
		if (/^\d{4}-\d{2}-\d{2}$/.test(dia) && !Number.isNaN(Date.parse(dia))) void irParaODia(dia);
	});

	function formatarData(data: string | null) {
		if (!data) return 'Data não definida';
		return new Date(data).toLocaleDateString('pt-BR', {
			weekday: 'short',
			day: '2-digit',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	/** Passou e ninguém mudou o status: já aconteceu, não está mais "Agendado". */
	function statusDe(evento: any): string {
		return evento.status === 'scheduled' && evento.encerrado ? 'completed' : evento.status;
	}

	/** O mês e a semana abrem no dia escolhido; sem escolha, no de hoje. */
	function mudarVisao(nova: Visao) {
		visao = nova;
		const dia = new Date(`${diaSelecionado}T12:00:00`);
		if (nova === 'semana') referencia = inicioDaSemana(dia);
		else if (nova === 'mes') referencia = inicioDoMes(dia);
	}

	function navegar(direcao: -1 | 1) {
		if (visao === 'semana') {
			const nova = new Date(referencia);
			nova.setDate(nova.getDate() + 7 * direcao);
			referencia = nova;
			diaSelecionado = chaveDia(nova);
			return;
		}

		const nova = new Date(referencia.getFullYear(), referencia.getMonth() + direcao, 1, 12);
		referencia = nova;
		diaSelecionado = chaveDia(nova);
	}

	function irHoje() {
		const agora = new Date();
		referencia = visao === 'semana' ? inicioDaSemana(agora) : inicioDoMes(agora);
		diaSelecionado = chaveDia(agora);
	}

	function abrirAno() {
		anoDosFeriados = referencia.getFullYear();
		verAno = true;
	}

	/** O dia no calendário, na semana ou no mês em que a pessoa estava. */
	async function irParaODia(chave: string) {
		diaSelecionado = chave;
		mudarVisao(visao === 'lista' ? 'mes' : visao);
		verAno = false;
		await carregamento;
		await tick();
		const alvo = document.getElementById(`dia-${chave}`);
		alvo?.focus({ preventScroll: true });
		alvo?.scrollIntoView({ block: 'center' });
	}

	function rotuloDiaLongo(data: Date) {
		return data.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
	}
</script>

{#snippet botaoDoAno()}
	<button type="button" class="ver-ano" onclick={abrirAno}>
		Feriados de {referencia.getFullYear()}
	</button>
{/snippet}

<!-- `naLista`: sem o dia por perto, é o cartão que diz se é feriado. -->
{#snippet cartaoEvento(e: any, { compacto = false, naLista = false } = {})}
	{@const dia = naLista ? diaDoEvento(e) : null}
	<li>
		<a class="evento-item ingresso" href={`/eventos/${e.id}`}>
			<span class="canhoto">
				<BlocoData iso={e.startsAt} cor={e.eventType?.color ?? undefined} {compacto} />
			</span>
			<div class="evento-info">
				<div class="topo-evento">
					{#if e.eventType}
						<BadgeStatus
							texto={e.eventType.name}
							cor={e.eventType.color ?? '#A91825'}
							ponto
							tamanho="compacto"
						/>
					{/if}
					{#if e.groupName}
						<BadgeStatus texto={e.groupName} tom="neutro" icone="grupos" tamanho="compacto" />
					{/if}
					<BadgeStatus
						texto={STATUS_EVENTO[statusDe(e)] ?? e.status}
						tom={TOM_STATUS_EVENTO[statusDe(e)] ?? 'neutro'}
						tamanho="compacto"
					/>
				</div>

				<strong>{e.title}</strong>

				{#if e.status === 'cancelled' && e.cancelReason}
					<p class="descricao">Cancelado: {e.cancelReason}</p>
				{:else if e.description}
					<p class="descricao">{e.description}</p>
				{/if}

				<div class="detalhes">
					<span class="meta">
						<Icone nome="calendario" tamanho={14} />
						{formatarData(e.startsAt)}
					</span>
					{#if e.location}
						<span class="meta">
							<Icone nome="pin" tamanho={14} />
							{e.location}
						</span>
					{/if}
					{#each dia ? feriadosDoDia(chaveDia(dia)) : [] as f (f.nome)}
						<LinhaFeriado feriado={f} />
					{/each}
				</div>
			</div>
			<Icone nome="chevron_direita" tamanho={16} class="seta-icone" />
		</a>
	</li>
{/snippet}

<svelte:head>
	<title>Eventos · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header class="cabecalho-tela">
			<h1>Eventos</h1>
			<p class="sub">
				PGs, encontros e compromissos dos Eagles. Toque para ver detalhes e confirmar presença.
			</p>
			{#if podeCriar}
				<div class="acoes">
					<Botao href="/eventos/novo">Novo evento</Botao>
					<a href="/eventos/tipos" class="link-secundario">Tipos de evento</a>
				</div>
			{/if}
		</header>

		{#if erro}
			<Aviso tom="erro">
				{erro}
				<button type="button" class="link-acao" onclick={() => carregar()}>Tentar novamente</button>
			</Aviso>
		{/if}

		{#if !carregando}
			<div class="controles-agenda">
				<Segmentos
					opcoes={OPCOES_VISAO}
					valor={visao}
					rotuloGrupo="Modo de visualização da agenda"
					aoTrocar={mudarVisao}
				/>

				{#if tipos.length > 0}
					<div class="filtros-tipo" role="group" aria-label="Filtrar por tipo de evento">
						<button
							type="button"
							class="pill"
							class:ativa={tipoFiltro === ''}
							aria-pressed={tipoFiltro === ''}
							onclick={() => (tipoFiltro = '')}
						>
							{#if tipoFiltro === ''}
								<span class="marca-pill" aria-hidden="true">✓</span>
							{/if}
							Todos
						</button>
						{#each tipos as t (t.id)}
							<button
								type="button"
								class="pill"
								class:ativa={tipoFiltro === t.id}
								aria-pressed={tipoFiltro === t.id}
								onclick={() => (tipoFiltro = t.id)}
							>
								<span class="ponto" style="--cor: {t.color ?? '#A91825'}" aria-hidden="true"></span>
								{#if tipoFiltro === t.id}
									<span class="marca-pill" aria-hidden="true">✓</span>
								{/if}
								{t.name}
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/if}

		{#if carregando}
			<Esqueleto variante="lista" linhas={4} rotulo="Carregando eventos" />
		{:else if visao === 'lista' && eventos.length === 0}
			<Vazio
				aguia="mergulho"
				icone="eventos"
				titulo="Nenhum evento por aqui"
				texto={podeCriar
					? 'Crie o primeiro PG ou encontro para as pessoas confirmarem presença.'
					: 'Não há encontros marcados no momento.'}
			>
				{#if podeCriar}
					<Botao href="/eventos/novo">Criar evento</Botao>
				{/if}
			</Vazio>
		{:else if visao === 'lista' && eventosFiltrados.length === 0}
			<Vazio
				icone="busca"
				titulo="Nenhum evento deste tipo"
				texto="Ainda não há encontros com o filtro escolhido."
			>
				<Botao variante="secundario" onclick={() => (tipoFiltro = '')}>Ver todos</Botao>
			</Vazio>
		{:else if visao === 'lista'}
			{#if proximos.length > 0}
				<ul class="lista-eventos">
					{#each proximos as e (e.id)}
						{@render cartaoEvento(e, { naLista: true })}
					{/each}
				</ul>
			{:else}
				<p class="sem-eventos">Nenhum encontro marcado daqui para a frente.</p>
			{/if}

			{#if anteriores.length > 0}
				<details class="anteriores" bind:open={verAnteriores}>
					<summary>
						<span>Encontros anteriores</span>
						<span class="total">{anteriores.length}</span>
						<Icone nome="chevron_direita" tamanho={16} class="seta-detalhe" />
					</summary>
					{#if verAnteriores}
						<ul class="lista-eventos">
							{#each anteriores as e (e.id)}
								{@render cartaoEvento(e, { naLista: true })}
							{/each}
						</ul>
					{/if}
				</details>
			{/if}
		{:else}
			<section class="calendario" aria-labelledby="calendario-titulo">
				<div class="calendario-topo">
					<div class="navegacao">
						<button
							type="button"
							class="nav-botao"
							aria-label={visao === 'mes' ? 'Mês anterior' : 'Semana anterior'}
							onclick={() => navegar(-1)}
						>
							<Icone nome="chevron_esquerda" tamanho={18} />
						</button>
						<h2 id="calendario-titulo">{tituloPeriodo}</h2>
						<button
							type="button"
							class="nav-botao"
							aria-label={visao === 'mes' ? 'Próximo mês' : 'Próxima semana'}
							onclick={() => navegar(1)}
						>
							<Icone nome="chevron_direita" tamanho={18} />
						</button>
					</div>
					<button type="button" class="ir-hoje" onclick={irHoje}>Hoje</button>
				</div>

				{#if tipoFiltro && eventosFiltrados.length === 0}
					<p class="sem-eventos">
						Nenhum encontro com o filtro escolhido.
						<button type="button" class="link-acao" onclick={() => (tipoFiltro = '')}>
							Ver todos
						</button>
					</p>
				{/if}

				{#if visao === 'mes'}
					<div class="dias-semana" aria-hidden="true">
						{#each DIAS_SEMANA as dia (dia.chave)}
							<span>{dia.rotulo}</span>
						{/each}
					</div>

					<div class="grade-mes" role="group" aria-label="Dias de {tituloPeriodo}">
						{#each diasDoMes as dia (dia.chave)}
							{@const nacional = dia.feriados.find((f) => f.tipo === 'nacional')}
							<button
								type="button"
								id="dia-{dia.chave}"
								class="dia"
								class:fora={!dia.noMes}
								class:feriado-nacional={nacional}
								class:hoje={dia.hoje}
								class:selecionado={dia.chave === diaSelecionado}
								class:aniversario={dia.aniversariantes.length > 0}
								aria-pressed={dia.chave === diaSelecionado}
								aria-label={[
									rotuloDiaLongo(dia.data),
									...dia.feriados.map(descreverFeriado),
									`${dia.eventos.length} ${dia.eventos.length === 1 ? 'evento' : 'eventos'}`,
									...(dia.aniversariantes.length > 0
										? [`aniversário de ${dia.aniversariantes.map((a) => a.nome).join(', ')}`]
										: [])
								].join(', ')}
								onclick={() => (diaSelecionado = dia.chave)}
							>
								<span class="numero tabular">{dia.data.getDate()}</span>
								{#if dia.feriados.length > 0}
									<MarcaFeriado feriado={nacional ?? dia.feriados[0]!} />
								{/if}
								{#if dia.eventos.length > 0}
									<span class="pontos" aria-hidden="true">
										{#each dia.eventos.slice(0, 3) as evento (evento.id)}
											<span class="ponto-dia" style="--cor: {evento.eventType?.color ?? '#A91825'}"
											></span>
										{/each}
									</span>
									{#if dia.eventos.length > 3}
										<span class="contagem tabular" aria-hidden="true">{dia.eventos.length}</span>
									{/if}
								{/if}
								{#if dia.aniversariantes.length > 0}
									<span class="pontos-aniversario" aria-hidden="true">
										{#each dia.aniversariantes.slice(0, 3) as aniversariante (aniversariante.id)}
											<span class="ponto-aniversario" title={aniversariante.nome}>🎂</span>
										{/each}
										{#if dia.aniversariantes.length > 3}
											<span class="contagem tabular" aria-hidden="true"
												>+{dia.aniversariantes.length - 3}</span
											>
										{/if}
									</span>
								{/if}
							</button>
						{/each}
					</div>

					<div class="folhinha">
						{#if feriadosDoMes.length > 0}
							<ul aria-label="Feriados de {tituloPeriodo}">
								{#each feriadosDoMes as f (f.dia + f.nome)}
									<li>
										<strong class="tabular">{Number(f.dia.slice(8))}</strong>
										<LinhaFeriado feriado={f} />
									</li>
								{/each}
							</ul>
						{/if}
						{@render botaoDoAno()}
					</div>

					<div class="agenda-dia">
						<h3>{rotuloDiaSelecionado}</h3>
						<p class="visualmente-oculto" role="status" aria-live="polite" aria-atomic="true">
							{rotuloDiaSelecionado}: {feriadosDoDiaSelecionado
								.map((f) => `${descreverFeriado(f)}, `)
								.join('')}{eventosDoDiaSelecionado.length === 0
								? 'nenhum evento'
								: eventosDoDiaSelecionado.length === 1
									? '1 evento'
									: `${eventosDoDiaSelecionado.length} eventos`}{#if aniversariantesDoDiaSelecionado.length > 0},
								{aniversariantesDoDiaSelecionado.length}
								{aniversariantesDoDiaSelecionado.length === 1
									? 'aniversariante'
									: 'aniversariantes'}{/if}.
						</p>
						{#each feriadosDoDiaSelecionado as f (f.nome)}
							<LinhaFeriado feriado={f} />
						{/each}
						{#if aniversariantesDoDiaSelecionado.length > 0}
							<div class="bloco-aniversariantes">
								<h4 class="titulo-aniversariantes">
									🎂 {diaSelecionado === hojeChave
										? 'Aniversariantes de hoje'
										: 'Aniversariantes do dia'}
								</h4>
								<ul class="lista-aniversariantes">
									{#each aniversariantesDoDiaSelecionado as a (a.id)}
										<li class="aniversariante-item">
											{#if a.podeAbrirPerfil}
												<a href={`/pessoas/${a.id}`} class="nome-aniversariante">
													{a.nome}
													{#if a.idade != null && a.idade > 0}<span class="idade-aniversariante"
															>({a.idade} {a.idade === 1 ? 'ano' : 'anos'})</span
														>{/if}
												</a>
											{:else}
												<span class="nome-aniversariante">
													{a.nome}
													{#if a.idade != null && a.idade > 0}<span class="idade-aniversariante"
															>({a.idade} {a.idade === 1 ? 'ano' : 'anos'})</span
														>{/if}
												</span>
											{/if}
											{#if a.apelido}
												<span class="apelido-aniversariante">“{a.apelido}”</span>
											{/if}
										</li>
									{/each}
								</ul>
							</div>
						{/if}
						{#if eventosDoDiaSelecionado.length === 0 && aniversariantesDoDiaSelecionado.length === 0}
							<p class="sem-eventos">Nenhum evento neste dia.</p>
						{:else if eventosDoDiaSelecionado.length > 0}
							<ul class="lista-eventos">
								{#each eventosDoDiaSelecionado as e (e.id)}
									{@render cartaoEvento(e)}
								{/each}
							</ul>
						{/if}
					</div>
				{:else}
					<div class="semana">
						{#each diasDaSemana as dia (dia.chave)}
							<section class="dia-semana" aria-labelledby={`dia-${dia.chave}`}>
								<h3 id="dia-{dia.chave}" tabindex="-1">{rotuloDiaLongo(dia.data)}</h3>
								{#each dia.feriados as f (f.nome)}
									<LinhaFeriado feriado={f} />
								{/each}
								{#if dia.aniversariantes.length > 0}
									<div class="bloco-aniversariantes">
										<h4 class="titulo-aniversariantes">🎂 Aniversariantes</h4>
										<ul class="lista-aniversariantes">
											{#each dia.aniversariantes as a (a.id)}
												<li class="aniversariante-item">
													{#if a.podeAbrirPerfil}
														<a href={`/pessoas/${a.id}`} class="nome-aniversariante">
															{a.nome}
															{#if a.idade != null && a.idade > 0}<span class="idade-aniversariante"
																	>({a.idade} {a.idade === 1 ? 'ano' : 'anos'})</span
																>{/if}
														</a>
													{:else}
														<span class="nome-aniversariante">
															{a.nome}
															{#if a.idade != null && a.idade > 0}<span class="idade-aniversariante"
																	>({a.idade} {a.idade === 1 ? 'ano' : 'anos'})</span
																>{/if}
														</span>
													{/if}
													{#if a.apelido}
														<span class="apelido-aniversariante">“{a.apelido}”</span>
													{/if}
												</li>
											{/each}
										</ul>
									</div>
								{/if}
								{#if dia.eventos.length === 0 && dia.aniversariantes.length === 0}
									<p class="sem-eventos">Sem eventos.</p>
								{:else if dia.eventos.length > 0}
									<ul class="lista-eventos">
										{#each dia.eventos as e (e.id)}
											{@render cartaoEvento(e, { compacto: true })}
										{/each}
									</ul>
								{/if}
							</section>
						{/each}
					</div>
					{@render botaoDoAno()}
				{/if}
			</section>
		{/if}
	</div>
</main>

<FeriadosDoAno bind:aberta={verAno} bind:ano={anoDosFeriados} aoEscolher={irParaODia} />

<style>
	.link-secundario {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}

	.link-acao {
		margin-left: var(--esp-2);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 700;
		text-decoration: underline;
		cursor: pointer;
	}

	.controles-agenda {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.filtros-tipo {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.pill {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: var(--toque-min);
		padding: 0 var(--esp-3);
		border-radius: var(--raio-cheio);
		border: 1px solid var(--cor-linha-forte);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.pill::before {
		content: '';
		position: absolute;
		inset: -4px 0;
	}

	.pill:active {
		transform: scale(0.96);
	}

	@media (hover: hover) and (pointer: fine) {
		.pill:hover:not(.ativa) {
			border-color: var(--cor-texto-3);
			color: var(--cor-texto);
			background: var(--cor-superficie-2);
		}
	}

	.pill.ativa {
		background: var(--cor-marca-suave);
		border-color: var(--cor-marca);
		color: var(--cor-marca);
		font-weight: 700;
	}

	.marca-pill {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		margin-right: 6px;
		font-size: 12px;
		font-weight: 700;
		color: var(--cor-marca);
	}

	.ponto {
		width: 8px;
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor);
		flex: none;
	}

	.calendario {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-lg);
	}

	.calendario-topo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.navegacao {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-width: 0;
	}

	.navegacao h2 {
		margin: 0;
		font-size: var(--texto-base);
		white-space: nowrap;
	}

	.navegacao h2::first-letter,
	.agenda-dia h3::first-letter,
	.dia-semana h3::first-letter {
		text-transform: uppercase;
	}

	.nav-botao,
	.ir-hoje {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--toque-min);
		min-height: var(--toque-min);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.ir-hoje {
		padding: 0 var(--esp-3);
	}

	.nav-botao:active,
	.ir-hoje:active {
		transform: scale(0.95);
	}

	@media (hover: hover) and (pointer: fine) {
		.nav-botao:hover,
		.ir-hoje:hover {
			background: var(--cor-superficie-2);
			border-color: var(--cor-texto-3);
			color: var(--cor-texto);
		}
	}

	.dias-semana,
	.grade-mes {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 3px;
	}

	.dias-semana {
		text-align: center;
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto-3);
	}

	.dia {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
		gap: 3px;
		min-height: 46px;
		padding: 6px 2px;
		border: 1px solid transparent;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto);
		font: inherit;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.dia:active {
		transform: scale(0.95);
	}

	@media (hover: hover) and (pointer: fine) {
		.dia:hover {
			background: var(--cor-superficie-2);
			border-color: var(--cor-linha);
		}
	}

	.dia.fora {
		color: var(--cor-texto-3);
		background: color-mix(in srgb, var(--cor-superficie-2) 55%, transparent);
	}

	.dia.hoje {
		border-color: var(--cor-linha-forte);
	}

	.dia.hoje .numero {
		color: var(--cor-marca);
		font-weight: 800;
	}

	.dia.selecionado {
		background: var(--cor-marca-suave);
		border-color: var(--cor-marca);
	}

	.numero {
		font-size: var(--texto-sm);
		font-weight: 600;
		line-height: 1.1;
	}

	.pontos {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-height: 6px;
	}

	.ponto-dia {
		width: 5px;
		height: 5px;
		border-radius: var(--raio-cheio);
		background: var(--cor);
		flex: none;
	}

	.contagem {
		position: absolute;
		top: 2px;
		right: 4px;
		font-size: 9px;
		font-weight: 700;
		color: var(--cor-texto-2);
	}

	.agenda-dia {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.agenda-dia h3,
	.dia-semana h3 {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
	}

	.semana {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
	}

	.dia-semana {
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.dia-semana + .dia-semana {
		padding-top: var(--esp-3);
		border-top: 1px solid var(--cor-linha);
	}

	.sem-eventos {
		margin: 0;
		font-size: var(--texto-sm);
		color: var(--cor-texto-3);
	}

	.lista-eventos {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-2);
	}

	.anteriores summary {
		display: flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 52px;
		padding: 0 var(--esp-4);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-texto-2);
		cursor: pointer;
		list-style: none;
	}

	.anteriores summary::-webkit-details-marker {
		display: none;
	}

	.anteriores summary > span:first-of-type {
		flex: 1;
	}

	.anteriores .total {
		min-width: 24px;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	.anteriores summary :global(.seta-detalhe) {
		color: var(--cor-texto-3);
		transition: transform var(--dur-entrada) var(--ease-saida);
	}

	.anteriores[open] summary {
		margin-bottom: var(--esp-2);
	}

	.anteriores[open] summary :global(.seta-detalhe) {
		transform: rotate(90deg);
	}

	.evento-item {
		--borda-ingresso: var(--cor-linha);
		--pad-y: var(--esp-3);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--pad-y) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--borda-ingresso);
		border-radius: var(--raio);
		text-decoration: none;
		color: var(--cor-texto);
		transition:
			border-color var(--transicao),
			background-color var(--transicao),
			transform var(--dur-toque) var(--ease-saida);
	}

	.evento-item:active {
		transform: scale(0.985);
	}

	@media (hover: hover) and (pointer: fine) {
		.evento-item:hover {
			--borda-ingresso: var(--cor-marca-borda);
			background: var(--cor-superficie-2);
			opacity: 1;
		}
	}

	/* Ingresso: o canhoto com a data, o picote tracejado e dois recortes no
	   papel, em cima e embaixo do picote. */
	.ingresso {
		border-radius: var(--raio-lg);
		box-shadow: var(--realce-cartao);
	}

	.canhoto {
		position: relative;
		flex: none;
		align-self: stretch;
		display: flex;
		align-items: center;
		margin-block: calc(-1 * var(--pad-y));
		padding-block: var(--pad-y);
		padding-right: var(--esp-3);
		border-right: 1.5px dashed var(--borda-ingresso);
	}

	.canhoto::before,
	.canhoto::after {
		content: '';
		position: absolute;
		right: -6.75px;
		width: 12px;
		height: 7px;
		background: var(--cor-fundo);
		border: 1px solid var(--borda-ingresso);
	}

	.canhoto::before {
		top: -1px;
		border-top: 0;
		border-radius: 0 0 6px 6px;
	}

	.canhoto::after {
		bottom: -1px;
		border-bottom: 0;
		border-radius: 6px 6px 0 0;
	}

	.evento-info {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
		min-width: 0;
	}

	.topo-evento {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-1);
	}

	.evento-info strong {
		font-size: var(--texto-base);
		font-weight: 700;
	}

	.descricao {
		font-size: var(--texto-sm);
		color: var(--cor-texto-2);
		margin: 0;
	}

	.detalhes {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-3);
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		margin-top: var(--esp-1);
	}

	.meta {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-1);
	}

	@media (min-width: 720px) {
		.dias-semana,
		.grade-mes {
			max-width: 620px;
		}

		.dia {
			min-height: 54px;
		}

		.semana {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
		}

		.dia-semana {
			padding: var(--esp-3);
			border: 1px solid var(--cor-linha);
			border-radius: var(--raio);
		}

		.dia-semana + .dia-semana {
			padding-top: var(--esp-3);
			border-top: 1px solid var(--cor-linha);
		}

		.dia-semana .evento-item {
			--pad-y: var(--esp-2);
			padding: var(--pad-y) var(--esp-3);
		}
	}

	/* --- Feriados no calendário --- */

	.dia.feriado-nacional:not(.hoje, .fora) .numero {
		color: var(--cor-aviso);
		font-weight: 800;
	}

	.folhinha ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.folhinha li {
		display: flex;
		align-items: baseline;
		gap: var(--esp-2);
		font-size: var(--texto-sm);
	}

	.folhinha li strong {
		min-width: 2ch;
		text-align: right;
	}

	.ver-ano {
		align-self: flex-start;
		min-height: var(--toque-min);
		padding: 0;
		border: 0;
		background: none;
		color: var(--cor-marca);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}

	/* --- Aniversariantes no calendário --- */

	.dia.aniversario {
		border-color: var(--cor-marca);
		background: color-mix(in srgb, var(--cor-marca) 8%, transparent);
	}

	.pontos-aniversario {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-height: 6px;
		margin-top: 2px;
	}

	.ponto-aniversario {
		width: 14px;
		height: 14px;
		border-radius: var(--raio-cheio);
		background: var(--cor-marca);
		color: #fff;
		font-size: 10px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}

	.bloco-aniversariantes {
		margin-top: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		background: color-mix(in srgb, var(--cor-marca) 10%, transparent);
		border: 1px solid color-mix(in srgb, var(--cor-marca) 40%, transparent);
		border-radius: var(--raio-lg);
	}

	.titulo-aniversariantes {
		margin: 0 0 var(--esp-2) 0;
		font-size: var(--texto-sm);
		font-weight: 700;
		color: var(--cor-marca);
		display: flex;
		align-items: center;
		gap: var(--esp-1);
	}

	.lista-aniversariantes {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.aniversariante-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-2);
		padding: var(--esp-1) var(--esp-2);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		font-size: var(--texto-sm);
	}

	.nome-aniversariante {
		color: var(--cor-texto);
		font-weight: 600;
		text-decoration: none;
		display: flex;
		align-items: baseline;
		gap: var(--esp-1);
	}

	@media (hover: hover) and (pointer: fine) {
		a.nome-aniversariante:hover {
			color: var(--cor-marca);
		}
	}

	.idade-aniversariante {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		font-weight: 500;
	}

	.apelido-aniversariante {
		font-size: var(--texto-xs);
		color: var(--cor-texto-2);
		font-style: italic;
	}

	@media (prefers-reduced-motion: reduce) {
		.pill:active,
		.nav-botao:active,
		.ir-hoje:active,
		.dia:active,
		.evento-item:active {
			transform: none;
		}
	}
</style>
