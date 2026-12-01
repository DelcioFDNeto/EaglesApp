<script lang="ts">
	import { onMount } from 'svelte';
	import Aviso from '$ui/Aviso.svelte';
	import Botao from '$ui/Botao.svelte';
	import Marca from '$ui/Marca.svelte';
	import { api } from '$lib/api';

	type Visao = 'lista' | 'mes' | 'semana';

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

	let eventos: any[] = $state([]);
	let tipos: Array<{ id: string; name: string; slug: string; color: string | null }> = $state([]);
	let tipoFiltro = $state('');
	let visao = $state<Visao>('lista');
	let referencia = $state(inicioDoMes(new Date()));
	let diaSelecionado = $state(chaveDia(new Date()));
	let podeCriar = $state(false);
	let carregando = $state(true);
	let erro = $state<string | undefined>(undefined);

	const eventosFiltrados = $derived(
		tipoFiltro ? eventos.filter((e) => e.eventType?.id === tipoFiltro) : eventos
	);

	const STATUS_EVENTO: Record<string, string> = {
		scheduled: 'Agendado',
		ongoing: 'Em andamento',
		completed: 'Concluído',
		cancelled: 'Cancelado'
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

	/** Eventos agrupados pelo dia local em que começam. */
	const eventosPorDia = $derived.by(() => {
		const mapa = new Map<string, any[]>();
		for (const evento of eventosFiltrados) {
			const data = diaDoEvento(evento);
			if (!data) continue;
			const chave = chaveDia(data);
			const lista = mapa.get(chave) ?? [];
			lista.push(evento);
			mapa.set(chave, lista);
		}
		return mapa;
	});

	const diasDoMes = $derived.by(() => {
		const primeiro = inicioDoMes(referencia);
		const inicioGrade = new Date(primeiro);
		inicioGrade.setDate(1 - primeiro.getDay());
		const hoje = chaveDia(new Date());

		return Array.from({ length: 42 }, (_, indice) => {
			const data = new Date(inicioGrade);
			data.setDate(inicioGrade.getDate() + indice);
			const chave = chaveDia(data);
			return {
				data,
				chave,
				noMes: data.getMonth() === primeiro.getMonth(),
				hoje: chave === hoje,
				eventos: eventosPorDia.get(chave) ?? []
			};
		});
	});

	const diasDaSemana = $derived.by(() => {
		const inicio = inicioDaSemana(referencia);
		return Array.from({ length: 7 }, (_, indice) => {
			const data = new Date(inicio);
			data.setDate(inicio.getDate() + indice);
			const chave = chaveDia(data);
			return { data, chave, eventos: eventosPorDia.get(chave) ?? [] };
		});
	});

	const eventosDoDiaSelecionado = $derived(eventosPorDia.get(diaSelecionado) ?? []);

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

	onMount(async () => {
		carregando = true;
		erro = undefined;
		try {
			const res = await api.get('/api/eventos');
			if (res.ok) {
				const data = await res.json();
				eventos = data.eventos ?? [];
				tipos = data.tipos ?? [];
				podeCriar = Boolean(data.podeCriar);
			} else {
				const data = await res.json().catch(() => ({}));
				erro = data.erro ?? 'Não foi possível carregar os eventos.';
			}
		} catch (e: any) {
			erro =
				e.message === 'sem_conexao'
					? 'Você está offline. Os eventos podem estar desatualizados.'
					: 'Erro ao carregar eventos.';
		} finally {
			carregando = false;
		}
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

	function rotuloStatus(status: string) {
		return STATUS_EVENTO[status] ?? status;
	}

	function mudarVisao(nova: Visao) {
		visao = nova;
		if (nova === 'semana') {
			referencia = inicioDaSemana(referencia);
		} else if (nova === 'mes') {
			referencia = inicioDoMes(referencia);
		}
	}

	function navegar(direcao: -1 | 1) {
		if (visao === 'semana') {
			const nova = new Date(referencia);
			nova.setDate(nova.getDate() + 7 * direcao);
			referencia = nova;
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

	function rotuloDiaLongo(data: Date) {
		return data.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
	}
</script>

{#snippet cartaoEvento(e: any)}
	<li>
		<a class="evento-item" href={`/eventos/${e.id}`}>
			<div class="evento-info">
				<div class="topo-evento">
					{#if e.eventType}
						<span class="tipo" style="--cor: {e.eventType.color ?? '#A91825'}">
							{e.eventType.name}
						</span>
					{/if}
					{#if e.groupName}
						<span class="subgrupo-tag">{e.groupName}</span>
					{/if}
					<span class="status status-{e.status}">{rotuloStatus(e.status)}</span>
				</div>

				<strong>{e.title}</strong>

				{#if e.status === 'cancelled' && e.cancelReason}
					<p class="descricao">Cancelado: {e.cancelReason}</p>
				{:else if e.description}
					<p class="descricao">{e.description}</p>
				{/if}

				<div class="detalhes">
					<span class="meta">
						<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
							<rect
								x="2"
								y="3"
								width="12"
								height="11"
								rx="1.5"
								fill="none"
								stroke="currentColor"
								stroke-width="1.3"
							/>
							<path
								d="M5 1.5v3M11 1.5v3M2 6.5h12"
								fill="none"
								stroke="currentColor"
								stroke-width="1.3"
								stroke-linecap="round"
							/>
						</svg>
						{formatarData(e.startsAt)}
					</span>
					{#if e.location}
						<span class="meta">
							<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
								<path
									d="M8 14s4.5-4.1 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 9.9 8 14 8 14z"
									fill="none"
									stroke="currentColor"
									stroke-width="1.3"
								/>
								<circle
									cx="8"
									cy="6.5"
									r="1.4"
									fill="none"
									stroke="currentColor"
									stroke-width="1.3"
								/>
							</svg>
							{e.location}
						</span>
					{/if}
				</div>
			</div>
			<span class="seta" aria-hidden="true">›</span>
		</a>
	</li>
{/snippet}

<svelte:head>
	<title>Eventos · Eagles</title>
</svelte:head>

<main class="conteudo">
	<div class="pilha">
		<header>
			<h1>Eventos</h1>
			<p class="sub">
				PGs, encontros e compromissos dos Eagles. Toque para ver detalhes e confirmar presença.
			</p>
			{#if podeCriar}
				<div class="acoes-cabecalho">
					<Botao href="/eventos/novo">Novo evento</Botao>
					<a href="/eventos/tipos" class="link-secundario">Tipos de evento</a>
				</div>
			{/if}
		</header>

		{#if erro}
			<Aviso tom="erro">{erro}</Aviso>
		{/if}

		{#if !carregando && eventos.length > 0}
			<div class="visoes" role="group" aria-label="Modo de visualização da agenda">
				<button
					type="button"
					class="aba"
					class:ativa={visao === 'lista'}
					aria-pressed={visao === 'lista'}
					onclick={() => mudarVisao('lista')}
				>
					Lista
				</button>
				<button
					type="button"
					class="aba"
					class:ativa={visao === 'mes'}
					aria-pressed={visao === 'mes'}
					onclick={() => mudarVisao('mes')}
				>
					Mês
				</button>
				<button
					type="button"
					class="aba"
					class:ativa={visao === 'semana'}
					aria-pressed={visao === 'semana'}
					onclick={() => mudarVisao('semana')}
				>
					Semana
				</button>
			</div>
		{/if}

		{#if !carregando && tipos.length > 0}
			<div class="filtros-tipo" role="group" aria-label="Filtrar por tipo de evento">
				<button
					type="button"
					class="pill"
					class:ativa={tipoFiltro === ''}
					aria-pressed={tipoFiltro === ''}
					onclick={() => (tipoFiltro = '')}
				>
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
						{t.name}
					</button>
				{/each}
			</div>
		{/if}

		{#if carregando}
			<div class="carregando">
				<Marca tamanho={44} />
				<p>Carregando eventos…</p>
			</div>
		{:else if eventos.length === 0}
			<div class="vazio">
				<Marca tamanho={44} />
				<h2>Ainda não há eventos</h2>
				<p>
					{podeCriar
						? 'Crie o primeiro PG ou encontro para as pessoas poderem confirmar presença.'
						: 'Não há encontros cadastrados no momento.'}
				</p>
			</div>
		{:else if eventosFiltrados.length === 0}
			<div class="vazio">
				<Marca tamanho={44} />
				<h2>Nenhum evento deste tipo</h2>
				<p>Ainda não há encontros cadastrados com o filtro selecionado.</p>
				<Botao variante="secundario" onclick={() => (tipoFiltro = '')}>Ver todos</Botao>
			</div>
		{:else if visao === 'lista'}
			<ul class="lista-eventos">
				{#each eventosFiltrados as e (e.id)}
					{@render cartaoEvento(e)}
				{/each}
			</ul>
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
							‹
						</button>
						<h2 id="calendario-titulo">{tituloPeriodo}</h2>
						<button
							type="button"
							class="nav-botao"
							aria-label={visao === 'mes' ? 'Próximo mês' : 'Próxima semana'}
							onclick={() => navegar(1)}
						>
							›
						</button>
					</div>
					<button type="button" class="hoje" onclick={irHoje}>Hoje</button>
				</div>

				{#if visao === 'mes'}
					<div class="dias-semana" aria-hidden="true">
						{#each DIAS_SEMANA as dia (dia.chave)}
							<span>{dia.rotulo}</span>
						{/each}
					</div>

					<div class="grade-mes" role="group" aria-label="Dias de {tituloPeriodo}">
						{#each diasDoMes as dia (dia.chave)}
							<button
								type="button"
								class="dia"
								class:fora={!dia.noMes}
								class:hoje={dia.hoje}
								class:selecionado={dia.chave === diaSelecionado}
								aria-pressed={dia.chave === diaSelecionado}
								aria-label={`${rotuloDiaLongo(dia.data)}, ${dia.eventos.length} ${
									dia.eventos.length === 1 ? 'evento' : 'eventos'
								}`}
								onclick={() => (diaSelecionado = dia.chave)}
							>
								<span class="numero">{dia.data.getDate()}</span>
								{#if dia.eventos.length > 0}
									<span class="pontos" aria-hidden="true">
										{#each dia.eventos.slice(0, 3) as evento (evento.id)}
											<span class="ponto-dia" style="--cor: {evento.eventType?.color ?? '#A91825'}"
											></span>
										{/each}
									</span>
									{#if dia.eventos.length > 3}
										<span class="contagem" aria-hidden="true">{dia.eventos.length}</span>
									{/if}
								{/if}
							</button>
						{/each}
					</div>

					<div class="agenda-dia">
						<h3>{rotuloDiaSelecionado}</h3>
						{#if eventosDoDiaSelecionado.length === 0}
							<p class="sem-eventos">Nenhum evento neste dia.</p>
						{:else}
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
								<h3 id={`dia-${dia.chave}`}>{rotuloDiaLongo(dia.data)}</h3>
								{#if dia.eventos.length === 0}
									<p class="sem-eventos">Sem eventos.</p>
								{:else}
									<ul class="lista-eventos">
										{#each dia.eventos as e (e.id)}
											{@render cartaoEvento(e)}
										{/each}
									</ul>
								{/if}
							</section>
						{/each}
					</div>
				{/if}
			</section>
		{/if}
	</div>
</main>

<style>
	header {
		display: flex;
		flex-direction: column;
		gap: var(--esp-1);
	}

	.sub {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		margin: 0;
	}

	.acoes-cabecalho {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--esp-3);
		margin-top: var(--esp-2);
	}

	.link-secundario {
		font-size: var(--texto-sm);
		font-weight: 600;
		min-height: var(--toque-min);
		display: inline-flex;
		align-items: center;
	}

	.visoes {
		display: flex;
		align-self: flex-start;
		gap: 2px;
		padding: 3px;
		background: var(--cor-superficie-2);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio-cheio);
	}

	.aba {
		min-height: 36px;
		padding: 0 var(--esp-3);
		border: 0;
		border-radius: var(--raio-cheio);
		background: transparent;
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-sm);
		font-weight: 600;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			color var(--transicao);
	}

	.aba.ativa {
		background: var(--cor-superficie);
		color: var(--cor-marca);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);
	}

	.filtros-tipo {
		display: flex;
		flex-wrap: wrap;
		gap: var(--esp-2);
	}

	.pill {
		display: inline-flex;
		align-items: center;
		gap: var(--esp-2);
		min-height: 36px;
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
			color var(--transicao);
	}

	.pill.ativa {
		background: var(--cor-marca-suave);
		border-color: var(--cor-marca);
		color: var(--cor-marca);
	}

	.ponto {
		width: 8px;
		height: 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor);
		flex: none;
	}

	.subgrupo-tag {
		font-size: var(--texto-xs);
		font-weight: 600;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
		border: 1px solid var(--cor-linha);
	}

	.calendario {
		display: flex;
		flex-direction: column;
		gap: var(--esp-3);
		padding: var(--esp-3);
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
		gap: var(--esp-1);
		min-width: 0;
	}

	.navegacao h2 {
		margin: 0;
		font-size: var(--texto-base);
		text-transform: capitalize;
		white-space: nowrap;
	}

	.nav-botao,
	.hoje {
		min-width: var(--toque-min);
		min-height: var(--toque-min);
		border: 1px solid var(--cor-linha-forte);
		border-radius: var(--raio);
		background: var(--cor-superficie);
		color: var(--cor-texto-2);
		font: inherit;
		font-size: var(--texto-base);
		font-weight: 600;
		cursor: pointer;
	}

	.nav-botao {
		font-size: var(--texto-lg);
		line-height: 1;
	}

	.hoje {
		padding: 0 var(--esp-3);
		font-size: var(--texto-sm);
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
		padding: 5px 2px;
		border: 1px solid transparent;
		border-radius: var(--raio);
		background: transparent;
		color: var(--cor-texto);
		font: inherit;
		cursor: pointer;
		transition:
			background-color var(--transicao),
			border-color var(--transicao);
	}

	@media (hover: hover) {
		.dia:hover {
			background: var(--cor-superficie-2);
			border-color: var(--cor-linha);
		}
	}

	.dia.fora {
		color: var(--cor-texto-3);
		opacity: 0.55;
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
		text-transform: capitalize;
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

	.evento-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--esp-3);
		padding: var(--esp-3) var(--esp-4);
		background: var(--cor-superficie);
		border: 1px solid var(--cor-linha);
		border-radius: var(--raio);
		text-decoration: none;
		color: var(--cor-texto);
		transition:
			border-color var(--transicao),
			background-color var(--transicao);
	}

	@media (hover: hover) {
		.evento-item:hover {
			border-color: var(--cor-marca);
			background: var(--cor-superficie-2);
		}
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
		gap: var(--esp-2);
	}

	.tipo {
		font-size: var(--texto-xs);
		font-weight: 700;
		color: var(--cor-texto);
		background: color-mix(in srgb, var(--cor) 18%, transparent);
		border: 1px solid color-mix(in srgb, var(--cor) 45%, transparent);
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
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

	.status {
		font-size: var(--texto-xs);
		font-weight: 700;
		padding: 1px 8px;
		border-radius: var(--raio-cheio);
	}

	.status-scheduled {
		background: var(--cor-marca-suave);
		color: var(--cor-marca);
	}

	.status-ongoing {
		background: var(--cor-sucesso-suave);
		color: var(--cor-sucesso);
	}

	.status-completed {
		background: var(--cor-superficie-2);
		color: var(--cor-texto-2);
	}

	.status-cancelled {
		background: var(--cor-erro-suave);
		color: var(--cor-erro);
	}

	.seta {
		font-size: var(--texto-lg);
		color: var(--cor-texto-3);
		flex: none;
	}

	.carregando,
	.vazio {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: var(--esp-3);
		padding: var(--esp-6) var(--esp-4);
	}

	.carregando p,
	.vazio p {
		color: var(--cor-texto-2);
		font-size: var(--texto-sm);
		max-width: 36ch;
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
			padding: var(--esp-2) var(--esp-3);
		}
	}
</style>
